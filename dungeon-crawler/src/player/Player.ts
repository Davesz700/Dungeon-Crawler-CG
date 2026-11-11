import type { Camera, Object3D, Vector3 } from "three";
import type { CombatSystem } from "../contracts/combat";
import type { Collider, DamageResult } from "../contracts/entity";
import type { EventBus } from "../contracts/event-bus";
import type { GameState, PlayerClass } from "../contracts/game";
import type { InputSource } from "../contracts/input";
import type { PlayerModule } from "../contracts/player";
import type { HUDData } from "../contracts/ui";
import type { WorldCollision } from "../contracts/world";
import { buildAttackRequest, PlayerAttack } from "./PlayerAttack.ts";
import { CLASS_STATS, PLAYER_BODY, type ClassStats } from "./PlayerClass.ts";
import { PlayerController } from "./PlayerController.ts";
import { PlayerViewModel } from "./PlayerViewModel.ts";
import { PointerInput } from "./PointerInput.ts";
import { PlayerVitals } from "./PlayerVitals.ts";

/** Dependências injetadas pela função de composição (Core). */
export interface PlayerOptions {
  camera: Camera;
  /** Onde a arma em primeira pessoa é adicionada (normalmente a Scene). */
  scene: Object3D;
  input: InputSource;
  collision: WorldCollision;
  events: EventBus;
  /** Elemento que recebe o Pointer Lock (canvas do renderer). */
  pointerElement: HTMLElement;
  /** Opcional enquanto o módulo Combat não existe: sem ele o ataque é só visual. */
  combat?: CombatSystem;
  id?: string;
}

/** Jogador em primeira pessoa. Orquestra controle, atributos, ataque e arma visível. */
export class Player implements PlayerModule {
  readonly id: string;
  readonly faction = "player" as const;
  readonly collider: Collider = { radius: PLAYER_BODY.radius, height: PLAYER_BODY.height };

  private readonly camera: Camera;
  private readonly scene: Object3D;
  private readonly events: EventBus;
  private readonly controller: PlayerController;
  private readonly pointer: PointerInput;
  private readonly attack: PlayerAttack;
  private readonly vitals = new PlayerVitals();
  private readonly viewModel = new PlayerViewModel();
  private readonly subscriptions: (() => void)[] = [];
  private stats: ClassStats = CLASS_STATS.warrior;
  private blocking = false;
  private inspecting = false;
  private gameState: GameState = "menu";

  constructor(options: PlayerOptions) {
    this.id = options.id ?? "player";
    this.camera = options.camera;
    this.scene = options.scene;
    this.events = options.events;
    this.controller = new PlayerController(options.input, options.collision);
    this.pointer = new PointerInput(options.pointerElement);
    this.attack = new PlayerAttack(options.combat);
    this.vitals.refill(this.stats);
    this.viewModel.build("warrior");
  }

  get hp(): number { return this.vitals.hp; }
  get maxHp(): number { return this.vitals.maxHp; }
  get isAlive(): boolean { return this.vitals.isAlive; }

  initialize(): void {
    this.pointer.initialize();
    this.scene.add(this.viewModel.root);
    this.viewModel.root.visible = false;
    this.subscriptions.push(this.events.on("game:state-changed", ({ state }) => {
      this.gameState = state;
      this.syncControls();
    }));
    this.subscriptions.push(this.events.on("view:camera-changed", ({ mode }) => {
      this.inspecting = mode === "overview";
      this.syncControls();
    }));
  }

  setPlayerClass(playerClass: PlayerClass): void {
    this.stats = CLASS_STATS[playerClass];
    this.vitals.refill(this.stats);
    this.viewModel.build(playerClass);
    this.emitHealth();
  }

  /** Usado no spawn de cada andar; preserva HP, recurso e classe. */
  setPosition(position: Vector3): void {
    this.controller.setPosition(position);
    this.controller.applyToCamera(this.camera);
    this.viewModel.sync(this.camera);
  }

  getPosition(): Vector3 {
    return this.controller.getPosition();
  }

  update(deltaTime: number): void {
    // A inspeção mantém as entidades animadas, mas não move/ataca com o Player.
    if (this.inspecting) return;
    // Esc com Pointer Lock é consumido pelo navegador; repassamos como pausa.
    if (this.pointer.consumeLockLost()) {
      this.events.emit("ui:pause", undefined);
      return;
    }
    const look = this.pointer.consumeLook();
    this.controller.look(look.x, look.y);
    const moving = this.controller.move(deltaTime);
    this.controller.applyToCamera(this.camera);
    this.updateResource(deltaTime);
    this.attack.update(deltaTime);
    if (this.pointer.consumeAttack()) this.tryAttack();
    this.viewModel.update(deltaTime, this.camera, { moving, blocking: this.blocking });
  }

  takeDamage(amount: number): DamageResult {
    const reduction = this.blocking && this.stats.block ? this.stats.block.damageReduction : 0;
    const result = this.vitals.takeDamage(amount, reduction);
    if (result.applied > 0) this.emitHealth();
    if (result.killed) this.events.emit("entity:died", { entityId: this.id });
    return result;
  }

  heal(amount: number): number {
    const applied = this.vitals.heal(amount);
    if (applied > 0) this.emitHealth();
    return applied;
  }

  getHUDData(): HUDData {
    return {
      hp: Math.ceil(this.vitals.hp),
      maxHp: this.vitals.maxHp,
      resource: Math.floor(this.vitals.resource),
      maxResource: this.vitals.maxResource,
      equippedItem: this.stats.equippedItem,
    };
  }

  /** Nova partida: atributos cheios e olhar zerado. A classe é mantida. */
  reset(): void {
    this.vitals.refill(this.stats);
    this.attack.reset();
    this.controller.resetView();
    this.blocking = false;
    this.emitHealth();
  }

  dispose(): void {
    for (const off of this.subscriptions) off();
    this.subscriptions.length = 0;
    this.pointer.dispose();
    this.viewModel.dispose();
  }

  /** Escudo (só Guerreiro): segurar botão direito consome stamina e pausa a regeneração. */
  private updateResource(deltaTime: number): void {
    const block = this.stats.block;
    this.blocking = block !== null && this.pointer.isBlockHeld && this.vitals.resource > 0;
    if (block && this.blocking) this.vitals.drain(block.costPerSecond * deltaTime);
    else this.vitals.regenerate(this.stats.resourceRegen * deltaTime);
  }

  private tryAttack(): void {
    const profile = this.stats.attack;
    if (this.blocking || !this.attack.ready || this.vitals.resource < profile.cost) return;
    // Espada: sai da base do corpo, na direção horizontal (acerta alvos baixos como slimes).
    // Magia: sai dos olhos e segue a mira da câmera, inclusive para cima/baixo.
    const request = profile.kind === "melee"
      ? buildAttackRequest(this.id, profile, this.controller.getPosition(), this.controller.getHorizontalForward())
      : buildAttackRequest(this.id, profile, this.controller.getEyePosition(), this.controller.getForward());
    if (!this.attack.perform(request, profile.cooldown)) return;
    this.vitals.spend(profile.cost);
    this.viewModel.playAttack();
  }

  private emitHealth(): void {
    this.events.emit("player:health-changed", { hp: this.vitals.hp, maxHp: this.vitals.maxHp });
  }

  private syncControls(): void {
    const active = this.gameState === "playing" && !this.inspecting;
    this.pointer.setEnabled(active);
    this.viewModel.root.visible = !this.inspecting && (this.gameState === "playing" || this.gameState === "paused");
    if (!active) this.blocking = false;
  }
}
