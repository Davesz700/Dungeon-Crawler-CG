import type { InventoryModule } from "../contracts/equipment";
import { ConeGeometry, Mesh, MeshBasicMaterial, type Camera, type Object3D, type Vector3 } from "three";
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
import { OVERVIEW_LAYER } from "../contracts/presentation.ts";
import { PlayerAvatar } from "./PlayerAvatar.ts";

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
  inventory?: InventoryModule;
}

/** Jogador em primeira pessoa. Orquestra controle, atributos, ataque e arma visível. */
export class Player implements PlayerModule {
  readonly id: string;
  readonly faction = "player" as const;
  readonly collider: Collider = { radius: PLAYER_BODY.radius, height: PLAYER_BODY.height };

  private readonly inventory?: InventoryModule;
  private playerClass: PlayerClass = "warrior";
  private readonly camera: Camera;
  private readonly scene: Object3D;
  private readonly events: EventBus;
  private readonly controller: PlayerController;
  private readonly pointer: PointerInput;
  private readonly attack: PlayerAttack;
  private readonly vitals = new PlayerVitals();
  private readonly viewModel = new PlayerViewModel();
  private readonly avatar = new PlayerAvatar();
  private readonly subscriptions: (() => void)[] = [];
  private readonly marker = new Mesh(
    new ConeGeometry(0.18, 0.55, 12),
    new MeshBasicMaterial({ color: "#d1554a", depthTest: false })
  );

  private stats: ClassStats = CLASS_STATS.warrior;
  private blocking = false;
  private inspecting = false;
  private gameState: GameState = "menu";
  private disposed = false;

  constructor(options: PlayerOptions) {
    this.id = options.id ?? "player";
    this.inventory = options.inventory;
    this.camera = options.camera;
    this.scene = options.scene;
    this.events = options.events;
    this.controller = new PlayerController(options.input, options.collision);
    this.pointer = new PointerInput(options.pointerElement);
    this.attack = new PlayerAttack(options.combat);
    this.vitals.refill(this.stats);
    this.viewModel.build("warrior");
    this.avatar.build("warrior");

    // marker
    this.marker.name = "player-overview-marker";
    this.marker.layers.set(OVERVIEW_LAYER);
    this.marker.renderOrder = 999;

  }

  get hp(): number { return this.vitals.hp; }
  get maxHp(): number { return this.vitals.maxHp; }
  get isAlive(): boolean { return this.vitals.isAlive; }

  initialize(): void {
    this.pointer.initialize();
    this.scene.add(this.viewModel.root);
    this.scene.add(this.avatar.root);
    this.scene.add(this.marker);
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
    this.playerClass = playerClass;
    this.stats = CLASS_STATS[playerClass];
    this.viewModel.build(playerClass);
    this.avatar.build(playerClass);
    this.refreshEquipment();
    this.vitals.refill(this.stats);
    this.emitHealth();
  }

  /** Usado no spawn de cada andar; preserva HP, recurso e classe. */
  setPosition(position: Vector3): void {
    this.controller.setPosition(position);
    this.controller.applyToCamera(this.camera);
    this.viewModel.sync(this.camera);
    this.syncMarker();

  }

  getPosition(): Vector3 {
    return this.controller.getPosition();
  }

  update(deltaTime: number): void {
    this.refreshEquipment();
    this.attack.update(deltaTime);
    this.updateResource(deltaTime);
    if (this.inspecting) {
      this.syncMarker();
      return;
    }
    // Esc com Pointer Lock é consumido pelo navegador; repassamos como pausa.
    if (this.pointer.consumeLockLost()) {
      this.events.emit("ui:pause", undefined);
      return;
    }
    const look = this.pointer.consumeLook();
    this.controller.look(look.x, look.y);
    const moving = this.controller.move(deltaTime, this.inventory?.bonuses().movement ?? 1);
    this.controller.applyToCamera(this.camera);

    if (this.pointer.consumeAttack()) this.tryAttack();
    this.viewModel.update(deltaTime, this.camera, { moving, blocking: this.blocking });
  }

  takeDamage(amount: number): DamageResult {
    this.refreshEquipment();
    const block = this.blocking && this.stats.block ? this.stats.block.damageReduction : 0;
    const passive = this.inventory?.bonuses().protection ?? 0;
    const reduction = 1 - (1 - passive) * (1 - block);
    const result = this.vitals.takeDamage(amount, reduction);
    if (block > 0) result.blocked = true;
    if (result.applied > 0) { this.inventory?.wearProtection(block > 0); this.emitHealth(); }
    if (result.killed) this.events.emit("entity:died", { entityId: this.id });
    return result;
  }

  heal(amount: number): number {
    this.refreshEquipment();
    const applied = this.vitals.heal(amount);
    if (applied > 0) this.emitHealth();
    return applied;
  }

  restoreResource(amount: number): number { this.refreshEquipment(); return this.vitals.restoreResource(amount); }

  getInteractionRay() { return { origin: this.controller.getEyePosition(), direction: this.controller.getForward() }; }

  getHUDData(): HUDData {
    this.refreshEquipment();
    return {
      hp: Math.ceil(this.vitals.hp),
      maxHp: this.vitals.maxHp,
      resource: Math.floor(this.vitals.resource),
      maxResource: this.vitals.maxResource,
      equippedItem: this.inventory?.snapshot().equipment.weapon?.definition.name ?? this.stats.equippedItem,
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
    if (this.disposed) return;
    this.disposed = true;
    for (const off of this.subscriptions) off();
    this.subscriptions.length = 0;
    this.pointer.dispose();
    this.viewModel.dispose();
    this.avatar.dispose();
    this.marker.removeFromParent();
    this.marker.geometry.dispose();
    this.marker.material.dispose();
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
    if (this.blocking || !this.attack.ready || (this.inventory?.snapshot().equipment.weapon?.cooldown ?? 0) > 0 || this.vitals.resource < profile.cost) return;
    // Espada: sai da base do corpo, na direção horizontal (acerta alvos baixos como slimes).
    // Magia: sai dos olhos e segue a mira da câmera, inclusive para cima/baixo.
    const request = profile.kind === "melee"
      ? buildAttackRequest(this.id, profile, this.controller.getPosition(), this.controller.getHorizontalForward())
      : buildAttackRequest(this.id, profile, this.controller.getEyePosition(), this.controller.getForward());
    const equipment = this.inventory?.bonuses();
    if (equipment && this.inventory?.critical(equipment.precision)) { request.damage *= 2; request.critical = true; }
    if (!this.attack.perform(request, profile.cooldown, result => {
      if (equipment && result.accepted) {
        this.inventory?.markAttack(equipment.weaponId, profile.cooldown);
        if (result.kind === 'projectile' || result.hits.length > 0) this.inventory?.wearWeapon(equipment.weaponId);
      }
    })) return;
    this.events.emit("player:attack", { kind: profile.kind });
    this.vitals.spend(profile.cost);
    this.viewModel.playAttack();
  }

  private refreshEquipment(): void {
    if (!this.inventory) return;
    const b = this.inventory.bonuses(), base = CLASS_STATS[this.playerClass], w = b.weapon;
    this.stats = {
      ...base, maxHp: base.maxHp * b.health, maxResource: base.maxResource * b.resource,
      attack: w.kind === 'melee' ? { kind: 'melee', damage: w.damage * b.damage, range: w.range, arcRadians: Math.PI / 2, cost: w.cost, cooldown: Math.max(.25, w.interval / b.attackSpeed) } :
        { kind: 'projectile', damage: w.damage * b.damage, speed: w.speed ?? 15, radius: .25, maxDistance: w.range, cost: w.cost, cooldown: Math.max(.25, w.interval / b.attackSpeed) },
      block: b.block > 0 ? { damageReduction: b.block, costPerSecond: 15 } : null
    };
    const oldHp = this.vitals.hp, oldMax = this.vitals.maxHp;
    this.vitals.setLimits(this.stats.maxHp, this.stats.maxResource);
    if (oldHp !== this.vitals.hp || oldMax !== this.vitals.maxHp) this.emitHealth();
    this.avatar.equip(this.inventory.snapshot());
    this.viewModel.equip(this.inventory.snapshot());
  }

  private emitHealth(): void {
    this.events.emit("player:health-changed", { hp: this.vitals.hp, maxHp: this.vitals.maxHp });
  }

  private syncMarker(): void {
    const position = this.controller.getPosition();
    this.avatar.sync(position, this.controller.getDirection());
    const bounce = Math.sin(performance.now() / 1000 * 4) * 0.1;
    this.marker.position.set(position.x, position.y + 2.65 + bounce, position.z);
    this.marker.rotation.set(-Math.PI / 2, this.controller.getDirection(), 0, "YXZ");
  }

  private syncControls(): void {
    const active = this.gameState === "playing" && !this.inspecting;
    this.pointer.setEnabled(active);
    this.viewModel.root.visible = !this.inspecting && (this.gameState === "playing" || this.gameState === "paused");
    this.marker.visible = this.gameState === "playing" || this.gameState === "paused";
    this.avatar.root.visible = this.inspecting && this.marker.visible;
    this.avatar.sync(this.controller.getPosition(), this.controller.getDirection());
    if (!active) this.blocking = false;
  }
}
