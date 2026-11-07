import { Group, type Object3D, Vector3 } from "three";
import type { CombatSystem } from "../contracts/combat";
import type { EntitiesModule } from "../contracts/entities";
import type { Damageable } from "../contracts/entity";
import type { EventBus } from "../contracts/event-bus";
import type { InputSource } from "../contracts/input";
import type { WorldMap } from "../contracts/world";
import { type AIContext, type AITargetSnapshot, EnemyBrain, type EnemyAIState } from "./ai/EnemyBrain.ts";
import { GridPathfinder } from "./ai/GridPathfinder.ts";
import type { Enemy } from "./Enemy.ts";
import { EnemyTextureLibrary } from "./models/EnemyTextures.ts";
import { Slime } from "./Slime.ts";
import { Zombie } from "./Zombie.ts";

/** Leitura do alvo da IA. O Player satisfaz esta forma; Entities não importa sua classe. */
export type AITarget = Pick<Damageable, "id" | "isAlive" | "collider" | "getPosition">;

export interface EntitiesManagerOptions {
  /** Quantidades fixas opcionais; sem configuração, escalam com o andar. */
  counts?: Readonly<{ zombies: number; slimes: number }>;
  /** Alvo perseguido pela IA (o Player). Sem alvo, os inimigos ficam parados. */
  target?: AITarget;
  /** Usado pelos ataques dos inimigos e para desregistrar mortos. */
  combat?: CombatSystem;
  /**
   * Inspeção de UV: substitui as texturas dos inimigos pelo padrão xadrez.
   * Ignorado se `textures` for informado.
   */
  uvChecker?: boolean;
  /** Biblioteca injetada (testes); sem ela o gerenciador cria e descarta a sua. */
  textures?: EnemyTextureLibrary;
  /**
   * Somente para testes manuais: a tecla `KeyK` aplica dano a todos os inimigos vivos.
   * Não é habilitado na composição oficial.
   */
  debugInput?: InputSource;
}

interface Slot {
  readonly enemy: Enemy;
  readonly brain: EnemyBrain;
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

/**
 * Cria, atualiza e remove os inimigos de um andar. Cada inimigo tem um EnemyBrain;
 * o gerenciador lê o alvo uma vez por frame e compartilha mapa, pathfinder e Combat.
 * Não conhece a classe do Player nem o renderer.
 */
export class EntitiesManager implements EntitiesModule {
  private readonly scene: Object3D;
  private readonly events: EventBus;
  private readonly debugInput?: InputSource;
  private readonly counts?: Readonly<{ zombies: number; slimes: number }>;
  private readonly target?: AITarget;
  private readonly combat?: CombatSystem;
  private readonly textures: EnemyTextureLibrary;
  private readonly ownsTextures: boolean;
  /** Grupo próprio do módulo: limpar o andar = esvaziar este grupo. */
  private readonly root = new Group();
  private slots: Slot[] = [];
  private readonly reportedDeaths = new Set<string>();
  private nextId = 1;
  /** Serviços do andar atual; nulos fora de um andar para não reter o mapa antigo. */
  private map: WorldMap | null = null;
  private pathfinder: GridPathfinder | null = null;

  constructor(scene: Object3D, events: EventBus, options: EntitiesManagerOptions = {}) {
    this.scene = scene;
    this.events = events;
    this.debugInput = options.debugInput;
    this.target = options.target;
    this.combat = options.combat;
    this.ownsTextures = !options.textures;
    // Carregamento sob demanda no primeiro spawn; reaproveitada entre andares.
    this.textures = options.textures ?? new EnemyTextureLibrary({ uvChecker: options.uvChecker });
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
    this.map = map;
    this.pathfinder = new GridPathfinder(map);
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
    const total = Math.min(slimes + zombies, cells.length);
    for (let i = 0; i < total; i++) {
      const enemy = i < zombies ? new Zombie(`zombie-${this.nextId++}`, this.textures)
        : new Slime(`slime-${this.nextId++}`, this.textures);
      if (!map.canOccupy(cells[i], enemy.collider.radius)) {
        enemy.dispose();
        continue;
      }
      enemy.setPosition(cells[i]);
      enemy.faceTowards(playerSpawn);
      // Escalona recálculos de caminho entre inimigos para não concentrar A* no mesmo frame.
      this.slots.push({ enemy, brain: new EnemyBrain(enemy, total > 0 ? i / total : 0) });
      this.root.add(enemy.object3D);
    }
  }

  getTargets(): readonly Damageable[] {
    return this.slots.filter(({ enemy }) => enemy.isAlive).map(({ enemy }) => enemy);
  }

  /** Estado atual da IA de um inimigo (depuração e testes). */
  getAIState(id: string): EnemyAIState | undefined {
    return this.slots.find(({ enemy }) => enemy.id === id)?.brain.state;
  }

  update(deltaTime: number): void {
    if (this.debugInput?.wasKeyPressed("KeyK")) {
      for (const { enemy } of this.slots) enemy.takeDamage(DEBUG_DAMAGE);
    }
    const context = this.createContext();
    for (const { enemy, brain } of this.slots) {
      if (context) brain.update(deltaTime, context);
      enemy.update(deltaTime);
      // entity:died é emitido uma única vez por inimigo; o morto sai do Combat.
      if (!enemy.isAlive && !this.reportedDeaths.has(enemy.id)) {
        this.reportedDeaths.add(enemy.id);
        this.combat?.unregisterTarget(enemy.id);
        this.events.emit("entity:died", { entityId: enemy.id });
      }
    }
    if (this.slots.some(({ enemy }) => enemy.isRemovable)) {
      for (const { enemy } of this.slots) if (enemy.isRemovable) enemy.dispose();
      this.slots = this.slots.filter(({ enemy }) => !enemy.isRemovable);
    }
  }

  reset(): void {
    for (const { enemy } of this.slots) enemy.dispose();
    this.slots = [];
    this.reportedDeaths.clear();
    this.root.clear();
    this.map = null;
    this.pathfinder = null;
  }

  dispose(): void {
    this.reset();
    if (this.ownsTextures) this.textures.dispose();
    this.root.removeFromParent();
  }

  /** Lê o alvo uma única vez por frame (uma cópia de posição para todos os inimigos). */
  private createContext(): AIContext | null {
    if (!this.map || !this.pathfinder) return null;
    let target: AITargetSnapshot | null = null;
    if (this.target) {
      const position = this.target.getPosition();
      const s = this.map.cellSize;
      target = {
        id: this.target.id,
        alive: this.target.isAlive,
        position,
        radius: this.target.collider.radius,
        cell: { x: Math.floor(position.x / s), z: Math.floor(position.z / s) },
      };
    }
    return { map: this.map, pathfinder: this.pathfinder, combat: this.combat, target };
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
