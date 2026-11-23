import type { EventBus } from "../contracts/event-bus";
import type { PlayerClass } from "../contracts/game";
import { createRunSeed as defaultCreateRunSeed, deriveFloorSeed } from "./seeds.ts";
import type { GameModules } from "./GameModules";

export interface GameSessionOptions {
  /** Injetável para testes reproduzíveis; sem ele, usa crypto/Math.random. */
  createRunSeed?: () => number;
  /** Encerra a partida quando a progressão alcança o andar final. */
  finishRun?: (outcome: "game-over" | "victory") => void;
  /** Pausa para o resumo, depois de publicar um andar intermediário completo. */
  pauseForFloor?: () => void;
  finalFloor?: number;
}

/** Coordena recursos da partida e dos andares, sem conhecer implementações de gameplay. */
export class GameSession {
  private readonly modules: GameModules;
  private readonly events: EventBus;
  private readonly createRunSeed: () => number;
  private readonly finishRun?: GameSessionOptions["finishRun"];
  private readonly pauseForFloor?: GameSessionOptions["pauseForFloor"];
  private readonly finalFloor: number;
  private readonly unsubscribeScore: () => void;
  private score = 0;
  private pendingFloor = false;
  private disposed = false;
  private initialized = false;
  private runSeed: number | null = null;
  private floorSeed: number | null = null;

  constructor(modules: GameModules, events: EventBus, options: GameSessionOptions = {}) {
    this.modules = modules;
    this.events = events;
    this.createRunSeed = options.createRunSeed ?? defaultCreateRunSeed;
    this.finishRun = options.finishRun;
    this.pauseForFloor = options.pauseForFloor;
    this.finalFloor = options.finalFloor ?? 5;
    this.unsubscribeScore = events.on("enemy:defeated", ({ points, killerId }) => {
      if (killerId !== this.modules.player?.id || !Number.isFinite(points) || points <= 0) return;
      this.score += points;
      this.events.emit("game:score-changed", { score: this.score });
    });
  }

  initialize(): void {
    if (this.initialized || this.disposed) return;
    this.initialized = true;
    const { world, player, enemies, items, ui } = this.modules;
    if ((player || enemies || items || this.modules.combat) && !world) {
      throw new Error("Módulos de gameplay precisam de World para integração.");
    }
    world?.initialize();
    player?.initialize();
    enemies?.initialize();
    items?.initialize();
    ui?.initialize();
  }

  start(playerClass: PlayerClass): void {
    this.runSeed = this.createRunSeed() >>> 0;
    this.floorSeed = null;
    this.modules.inventory?.start(playerClass, this.runSeed);
    this.score = 0;
    this.events.emit("game:score-changed", { score: this.score });
    this.clearFloor();
    this.modules.lighting?.resetLighting();
    this.modules.progression?.reset();
    this.modules.player?.reset();
    this.modules.player?.setPlayerClass(playerClass);
    this.buildFloor();
  }

  /** Semente da partida atual; null antes de start(). */
  getRunSeed(): number | null {
    return this.runSeed;
  }

  /** Semente do andar atual; null antes de start() ou sem World. */
  getFloorSeed(): number | null {
    return this.floorSeed;
  }

  requestNextFloor(): void {
    if (this.modules.world && this.modules.progression) this.pendingFloor = true;
  }

  /** isPlaying é reavaliado: morte/pausa síncrona interrompe as etapas restantes. */
  update(deltaTime: number, isPlaying: () => boolean): void {
    const { player, enemies, combat, items } = this.modules;
    if (isPlaying()) this.modules.inventory?.update(deltaTime);
    if (isPlaying()) player?.update(deltaTime);
    if (isPlaying() && player) this.modules.world?.updateExploration?.(player.getPosition(), deltaTime);
    if (isPlaying()) enemies?.update(deltaTime);
    if (isPlaying()) combat?.update(deltaTime);
    if (isPlaying()) items?.update(deltaTime);
    // A saída é solicitada depois das coletas; a transição ocorre no mesmo frame.
    if (isPlaying() && !this.pendingFloor && this.isPlayerAtExit()) this.requestNextFloor();
    if (isPlaying() && this.pendingFloor) {
      this.clearFloor();
      this.modules.progression?.advanceFloor();
      this.buildFloor();
      if ((this.modules.progression?.getCurrentFloor() ?? 1) >= this.finalFloor) {
        this.finishRun?.("victory");
      } else if (isPlaying()) {
        this.pauseForFloor?.();
      }
    }
  }

  /** UI continua sendo atualizada em menu, pausa e estados finais. */
  updatePresentation(deltaTime: number): void {
    const { player, ui } = this.modules;
    if (player) ui?.updateHUD(player.getHUDData());
    ui?.update(deltaTime);
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.pendingFloor = false;
    this.unsubscribeScore();
    const { ui, items, combat, enemies, player, world } = this.modules;
    ui?.dispose();
    items?.dispose();
    combat?.dispose();
    enemies?.dispose();
    player?.dispose();
    world?.dispose();
    this.modules.inventory?.dispose();
    this.modules.dispose?.();
  }

  private clearFloor(): void {
    this.pendingFloor = false;
    // Drena projéteis e registros antes de remover seus alvos e o cenário.
    this.modules.combat?.reset();
    this.modules.enemies?.reset();
    this.modules.items?.reset();
    this.modules.world?.reset();
  }

  private buildFloor(): void {
    const { world, player, enemies, items, progression, combat } = this.modules;
    const floor = progression?.getCurrentFloor() ?? 1;
    if (world) {
      const seed = deriveFloorSeed(this.runSeed ?? 0, floor);
      this.floorSeed = seed;
      world.generate(seed);
      const map = world.getMap();
      player?.setPosition(map.getSpawnPoint());
      if (player) world.updateExploration?.(player.getPosition());
      enemies?.spawn(map, floor);
      if (player) combat?.registerTarget(player);
      for (const target of enemies?.getTargets() ?? []) combat?.registerTarget(target);
      items?.populate(map, floor);
      this.events.emit("game:floor-changed", { floor, seed });
      return;
    }
    this.floorSeed = null;
    this.events.emit("game:floor-changed", { floor, seed: null });
  }

  /** Chegada horizontal à saída, considerando o raio do corpo do Player. */
  private isPlayerAtExit(): boolean {
    const { world, player } = this.modules;
    if (!world || !player || !player.isAlive) return false;
    const map = world.getMap();
    const position = player.getPosition();
    const exit = map.getExitPoint();
    const reach = map.exitRadius + player.collider.radius;
    const dx = position.x - exit.x;
    const dz = position.z - exit.z;
    return dx * dx + dz * dz <= reach * reach;
  }
}
