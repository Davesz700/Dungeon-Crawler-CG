import { Group, type Object3D, Vector3 } from "three";
import type { EntitiesModule } from "../contracts/entities";
import type { Damageable } from "../contracts/entity";
import type { EventBus } from "../contracts/event-bus";
import type { InputSource } from "../contracts/input";
import type { WorldMap } from "../contracts/world";
import type { Enemy } from "./Enemy.ts";
import { Slime } from "./Slime.ts";
import { Zombie } from "./Zombie.ts";

export interface EntitiesManagerOptions {
  /** Quantidades fixas opcionais; sem configuração, escalam com o andar. */
  counts?: Readonly<{ zombies: number; slimes: number }>;
  /**
   * Somente para testes manuais da Fase 1, enquanto não há CombatSystem:
   * a tecla `KeyK` aplica dano a todos os inimigos vivos.
   */
  debugInput?: InputSource;
}

const DEBUG_DAMAGE = 20;
const SPAWN_SAFE_CELLS = 2; // distância mínima, em células, do spawn do jogador

/** Gerador pseudoaleatório determinístico (mulberry32): mesmo andar → mesmo layout. */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Cria, atualiza e remove os inimigos de um andar. Não conhece Player nem renderer. */
export class EntitiesManager implements EntitiesModule {
  private readonly scene: Object3D;
  private readonly events: EventBus;
  private readonly debugInput?: InputSource;
  private readonly counts?: Readonly<{ zombies: number; slimes: number }>;
  /** Grupo próprio do módulo: limpar o andar = esvaziar este grupo. */
  private readonly root = new Group();
  private enemies: Enemy[] = [];
  private readonly reportedDeaths = new Set<string>();
  private nextId = 1;

  constructor(scene: Object3D, events: EventBus, options: EntitiesManagerOptions = {}) {
    this.scene = scene;
    this.events = events;
    this.debugInput = options.debugInput;
    if (options.counts) {
      const { zombies, slimes } = options.counts;
      if (![zombies, slimes].every((count) => Number.isSafeInteger(count) && count >= 0)) {
        throw new RangeError("As quantidades de inimigos devem ser inteiros não negativos.");
      }
      this.counts = { zombies, slimes };
    }
    this.root.name = "entities";
  }

  initialize(): void {
    this.scene.add(this.root);
  }

  spawn(map: WorldMap, floor: number): void {
    this.reset();
    const random = seededRandom(floor * 7919 + 5);
    const slimes = this.counts?.slimes ?? 2 + floor;
    const zombies = this.counts?.zombies ?? 1 + floor;
    const cells = this.freeCells(map);
    // Fisher–Yates: embaralha as células e usa as primeiras.
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    const playerSpawn = map.getSpawnPoint();
    for (let i = 0; i < Math.min(slimes + zombies, cells.length); i++) {
      const enemy = i < zombies ? new Zombie(`zombie-${this.nextId++}`) : new Slime(`slime-${this.nextId++}`);
      if (!map.canOccupy(cells[i], enemy.collider.radius)) {
        enemy.dispose();
        continue;
      }
      enemy.setPosition(cells[i]);
      enemy.faceTowards(playerSpawn);
      this.enemies.push(enemy);
      this.root.add(enemy.object3D);
    }
  }

  getTargets(): readonly Damageable[] {
    return this.enemies.filter((enemy) => enemy.isAlive);
  }

  update(deltaTime: number): void {
    if (this.debugInput?.wasKeyPressed("KeyK")) {
      for (const enemy of this.enemies) enemy.takeDamage(DEBUG_DAMAGE);
    }
    for (const enemy of this.enemies) {
      enemy.update(deltaTime);
      // entity:died é emitido uma única vez por inimigo.
      if (!enemy.isAlive && !this.reportedDeaths.has(enemy.id)) {
        this.reportedDeaths.add(enemy.id);
        this.events.emit("entity:died", { entityId: enemy.id });
      }
    }
    const removable = this.enemies.filter((enemy) => enemy.isRemovable);
    if (removable.length > 0) {
      for (const enemy of removable) enemy.dispose();
      this.enemies = this.enemies.filter((enemy) => !enemy.isRemovable);
    }
  }

  reset(): void {
    for (const enemy of this.enemies) enemy.dispose();
    this.enemies = [];
    this.reportedDeaths.clear();
    this.root.clear();
  }

  dispose(): void {
    this.reset();
    this.root.removeFromParent();
  }

  /** Centros de células caminháveis, longe do spawn do jogador e da saída. */
  private freeCells(map: WorldMap): Vector3[] {
    const s = map.cellSize;
    const toCell = (p: Vector3) => ({ x: Math.floor(p.x / s), z: Math.floor(p.z / s) });
    const spawn = toCell(map.getSpawnPoint());
    const exit = toCell(map.getExitPoint());
    const cells: Vector3[] = [];
    for (let x = 0; x < map.width; x++) {
      for (let z = 0; z < map.height; z++) {
        if (!map.isWalkable(x, z)) continue;
        const nearSpawn = Math.max(Math.abs(x - spawn.x), Math.abs(z - spawn.z)) <= SPAWN_SAFE_CELLS;
        const atExit = Math.max(Math.abs(x - exit.x), Math.abs(z - exit.z)) <= 1;
        if (!nearSpawn && !atExit) cells.push(new Vector3((x + 0.5) * s, 0, (z + 0.5) * s));
      }
    }
    return cells;
  }
}
