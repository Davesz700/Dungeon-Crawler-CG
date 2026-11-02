import type { EventBus } from "../contracts/event-bus";
import type { PlayerClass } from "../contracts/game";
import type { GameModules } from "./GameModules";

/** Coordena recursos da partida e dos andares, sem conhecer implementações de gameplay. */
export class GameSession {
  private readonly modules: GameModules;
  private readonly events: EventBus;
  private pendingFloor = false;
  private disposed = false;
  private initialized = false;

  constructor(modules: GameModules, events: EventBus) {
    this.modules = modules;
    this.events = events;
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
    this.clearFloor();
    this.modules.lighting?.resetLighting();
    this.modules.progression?.reset();
    this.modules.player?.reset();
    this.modules.player?.setPlayerClass(playerClass);
    this.buildFloor();
  }

  requestNextFloor(): void {
    if (this.modules.world && this.modules.progression) this.pendingFloor = true;
  }

  /** isPlaying é reavaliado: morte/pausa síncrona interrompe as etapas restantes. */
  update(deltaTime: number, isPlaying: () => boolean): void {
    const { player, enemies, combat, items } = this.modules;
    if (isPlaying()) player?.update(deltaTime);
    if (isPlaying()) enemies?.update(deltaTime);
    if (isPlaying()) combat?.update(deltaTime);
    if (isPlaying()) items?.update(deltaTime);
    if (isPlaying() && this.pendingFloor) {
      this.clearFloor();
      this.modules.progression?.advanceFloor();
      this.buildFloor();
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
    const { ui, items, combat, enemies, player, world } = this.modules;
    ui?.dispose();
    items?.dispose();
    combat?.dispose();
    enemies?.dispose();
    player?.dispose();
    world?.dispose();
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
      world.generate();
      const map = world.getMap();
      player?.setPosition(map.getSpawnPoint());
      enemies?.spawn(map, floor);
      if (player) combat?.registerTarget(player);
      for (const target of enemies?.getTargets() ?? []) combat?.registerTarget(target);
      items?.populate(map, floor);
    }
    this.events.emit("game:floor-changed", { floor });
  }
}
