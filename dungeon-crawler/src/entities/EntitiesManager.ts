import { Group, type Object3D, type Vector3 } from "three";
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
import { Slime, SLIME_COLLIDER } from "./Slime.ts";
import {
  DEFAULT_SPAWN_RULES, type EnemyKind, floorComposition, planSpawns, seededRandom, type SpawnRequest,
  type SpawnRules, spawnSeed,
} from "./spawn/EnemySpawner.ts";
import {
  DEFAULT_REINFORCEMENT_RULES, pickReinforcementCell, pickReinforcementKind, ReinforcementDirector,
  type ReinforcementRules,
} from "./spawn/Reinforcements.ts";
import { SpawnGrid } from "./spawn/SpawnGrid.ts";
import { Zombie, ZOMBIE_COLLIDER } from "./Zombie.ts";

/** Leitura do alvo da IA. O Player satisfaz esta forma; Entities não importa sua classe. */
export type AITarget = Pick<Damageable, "id" | "isAlive" | "collider" | "getPosition">;

export interface EntitiesManagerOptions {
  /** Quantidades fixas opcionais; sem configuração, escalam com o andar (até `spawnRules.maxEnemies`). */
  counts?: Readonly<{ zombies: number; slimes: number }>;
  /** Ajustes das regras de posicionamento (ver DEFAULT_SPAWN_RULES). */
  spawnRules?: Partial<SpawnRules>;
  /**
   * Reforços durante a partida (ver DEFAULT_REINFORCEMENT_RULES); `false` desliga.
   * Exigem `target`: surgem fora da visão do Player e são registrados no `combat`.
   */
  reinforcements?: Partial<ReinforcementRules> | false;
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
const COLLIDERS: Readonly<Record<EnemyKind, { radius: number }>> = { zombie: ZOMBIE_COLLIDER, slime: SLIME_COLLIDER };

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
  private readonly spawnRules: SpawnRules;
  private readonly reinforcementRules: ReinforcementRules | null;
  private readonly director: ReinforcementDirector | null;
  private reinforcementRandom: () => number = Math.random;
  private floor = 1;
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
  private spawnGrid: SpawnGrid | null = null;

  constructor(scene: Object3D, events: EventBus, options: EntitiesManagerOptions = {}) {
    this.scene = scene;
    this.events = events;
    this.debugInput = options.debugInput;
    this.target = options.target;
    this.combat = options.combat;
    this.spawnRules = { ...DEFAULT_SPAWN_RULES, ...options.spawnRules };
    this.reinforcementRules = options.reinforcements === false
      ? null
      : { ...DEFAULT_REINFORCEMENT_RULES, ...options.reinforcements };
    this.director = this.reinforcementRules ? new ReinforcementDirector(this.reinforcementRules) : null;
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

  /**
   * Posiciona os inimigos do andar com o EnemySpawner: salas fora da sala inicial,
   * longe do Player e da saída, espalhados e sem sobreposição; corredores só como recurso.
   * Determinístico para o mesmo mapa e andar.
   */
  spawn(map: WorldMap, floor: number): void {
    this.reset();
    this.map = map;
    this.pathfinder = new GridPathfinder(map);
    this.spawnGrid = new SpawnGrid(map);
    this.floor = floor;
    const { zombies, slimes } = this.counts ?? floorComposition(floor, this.spawnRules.maxEnemies);
    const requests: SpawnRequest[] = [
      ...Array.from({ length: zombies }, () => ({ kind: "zombie" as const, radius: COLLIDERS.zombie.radius })),
      ...Array.from({ length: slimes }, () => ({ kind: "slime" as const, radius: COLLIDERS.slime.radius })),
    ];
    const seed = spawnSeed(this.spawnGrid, floor);
    const random = seededRandom(seed);
    this.reinforcementRandom = seededRandom(seed ^ 0x5bd1e995);
    const planned = planSpawns(this.spawnGrid, map, requests, this.spawnRules, random);
    const playerSpawn = map.getSpawnPoint();
    planned.forEach(({ kind, position }, i) => {
      const enemy = this.createEnemy(kind);
      enemy.setPosition(position);
      enemy.faceTowards(playerSpawn);
      // Escalona recálculos de caminho entre inimigos para não concentrar A* no mesmo frame.
      this.slots.push({ enemy, brain: new EnemyBrain(enemy, i / Math.max(1, planned.length)) });
      this.root.add(enemy.object3D);
    });
  }

  getTargets(): readonly Damageable[] {
    return this.slots.filter(({ enemy }) => enemy.isAlive).map(({ enemy }) => enemy);
  }

  /** Reforços já surgidos no andar atual (depuração e testes). */
  get reinforcementsThisFloor(): number {
    return this.director?.spawnedThisFloor ?? 0;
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
      // Reforço surgindo do chão ainda não percebe nem ataca.
      if (context && !enemy.isEmerging) brain.update(deltaTime, context);
      enemy.update(deltaTime);
      // entity:died é emitido uma única vez por inimigo; o morto sai do Combat.
      if (!enemy.isAlive && !this.reportedDeaths.has(enemy.id)) {
        this.reportedDeaths.add(enemy.id);
        this.combat?.unregisterTarget(enemy.id);
        this.events.emit("entity:died", { entityId: enemy.id });
      }
    }
    if (context?.target) this.updateReinforcements(deltaTime, context.target.position);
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
    this.spawnGrid = null;
    this.director?.reset();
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

  /** Reforço: só com alvo vivo, dentro das cotas e com célula escondida do Player. */
  private updateReinforcements(deltaTime: number, playerPosition: Vector3): void {
    const director = this.director;
    const rules = this.reinforcementRules;
    if (!director || !rules || !this.map || !this.spawnGrid || !this.target?.isAlive) return;
    const alive = this.slots.filter(({ enemy }) => enemy.isAlive);
    if (!director.tick(deltaTime, alive.length)) return;
    const random = this.reinforcementRandom;
    const kind = pickReinforcementKind(
      this.counts ?? floorComposition(this.floor, this.spawnRules.maxEnemies), random,
    );
    const position = pickReinforcementCell(
      this.spawnGrid, this.map, playerPosition, alive.map(({ enemy }) => enemy.worldPosition),
      COLLIDERS[kind].radius, rules, random,
    );
    if (!position) {
      director.retryLater();
      return;
    }
    director.confirm();
    const enemy = this.createEnemy(kind);
    enemy.setPosition(position);
    enemy.faceTowards(playerPosition);
    enemy.emerge(rules.emergeDuration);
    this.slots.push({ enemy, brain: new EnemyBrain(enemy, random()) });
    this.root.add(enemy.object3D);
    // Spawns posteriores são registrados pelo próprio módulo (ARCHITECTURE §16).
    this.combat?.registerTarget(enemy);
  }

  private createEnemy(kind: EnemyKind): Enemy {
    return kind === "zombie"
      ? new Zombie(`zombie-${this.nextId++}`, this.textures)
      : new Slime(`slime-${this.nextId++}`, this.textures);
  }
}
