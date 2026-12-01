import { Group, type Object3D, type Vector3 } from "three";
import type { CombatSystem } from "../contracts/combat";
import type { EntitiesModule } from "../contracts/entities";
import type { Damageable } from "../contracts/entity";
import type { EventBus } from "../contracts/event-bus";
import type { InputSource } from "../contracts/input";
import type { WorldMap } from "../contracts/world";
import {
  type AIContext, type AITargetSnapshot, EnemyBrain, type EnemyAIState, type EnemySignal,
} from "./ai/EnemyBrain.ts";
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
  /** Injetada pela composição para derivar o conteúdo da seed real do andar. */
  seedForFloor?: (floor: number) => number;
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
/** Raio do alerta: quem vê o Player acorda vizinhos a até esta distância (com linha de visão). */
const ALERT_RADIUS = 7;
/** Folga entre colisores de inimigos vizinhos. */
const SEPARATION_GAP = 0.1;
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
  private readonly seedForFloor?: (floor: number) => number;
  private readonly spawnRules: SpawnRules;
  private readonly reinforcementRules: ReinforcementRules | null;
  private readonly director: ReinforcementDirector | null;
  private reinforcementRandom: () => number = Math.random;
  private floor = 1;
  /** Autor do golpe fatal de cada alvo, lido de combat:hit (para enemy:defeated). */
  private readonly killers = new Map<string, string>();
  private unsubscribeHits: (() => void) | null = null;
  private defeatedThisFloor = 0;
  /** Avisos dos cérebros no frame; publicados depois que todos atualizaram. */
  private readonly signals: EnemySignal[] = [];
  private readonly notify = (signal: EnemySignal) => { this.signals.push(signal); };
  private floorCleared = false;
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
    this.seedForFloor = options.seedForFloor;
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
    this.unsubscribeHits ??= this.events.on("combat:hit", ({ attackerId, hit }) => {
      if (hit.killed) this.killers.set(hit.targetId, attackerId);
      if (!hit.critical) return;
      // Crítico: brilho dourado imediato e empurrão cheio (aplicado no próximo update do cérebro).
      const slot = this.slots.find((s) => s.enemy.id === hit.targetId);
      slot?.enemy.markCriticalHit();
      slot?.brain.markCriticalHit();
    });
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
    const seed = this.seedForFloor?.(floor) ?? spawnSeed(this.spawnGrid, floor);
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
    if (context) {
      for (const { enemy, brain } of this.slots) {
        // Reforço surgindo do chão ainda não percebe nem ataca.
        if (!enemy.isEmerging) brain.update(deltaTime, context);
      }
      this.publishSignals();
      this.propagateAlerts(context.map);
      this.separateEnemies(context.map);
    }
    for (const { enemy } of this.slots) {
      enemy.update(deltaTime);
      // entity:died e enemy:defeated saem uma única vez por inimigo; o morto sai do Combat.
      if (!enemy.isAlive && !this.reportedDeaths.has(enemy.id)) {
        this.reportedDeaths.add(enemy.id);
        this.defeatedThisFloor++;
        this.combat?.unregisterTarget(enemy.id);
        this.events.emit("entity:died", { entityId: enemy.id });
        this.events.emit("enemy:defeated", {
          entityId: enemy.id,
          kind: enemy.kind,
          points: enemy.points,
          killerId: this.killers.get(enemy.id) ?? null,
          floor: this.floor,
          position: enemy.getPosition(),
        });
      }
    }
    // Andar limpo: todos os inimigos que surgiram foram derrotados (uma vez por andar).
    if (!this.floorCleared && this.defeatedThisFloor > 0 && this.slots.every(({ enemy }) => !enemy.isAlive)) {
      this.floorCleared = true;
      this.events.emit("enemies:floor-cleared", { floor: this.floor, defeated: this.defeatedThisFloor });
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
    this.killers.clear();
    this.signals.length = 0;
    this.defeatedThisFloor = 0;
    this.floorCleared = false;
  }

  /** Andar atual sem inimigos vivos após derrotar todos (depuração e testes). */
  get isFloorCleared(): boolean {
    return this.floorCleared;
  }

  dispose(): void {
    this.reset();
    this.unsubscribeHits?.();
    this.unsubscribeHits = null;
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
    return { map: this.map, pathfinder: this.pathfinder, combat: this.combat, target, notify: this.notify };
  }

  /** Converte os avisos dos cérebros em eventos (sons/feedback), com tipo e posição copiada. */
  private publishSignals(): void {
    const pending = this.signals.splice(0, this.signals.length);
    for (const signal of pending) {
      const enemy = this.slots.find((slot) => slot.enemy.id === signal.entityId)?.enemy;
      if (!enemy) continue;
      const base = { entityId: enemy.id, kind: enemy.kind, position: enemy.getPosition() };
      if (signal.type === "blocked") this.events.emit("enemy:blocked", { ...base, targetId: signal.targetId });
      else this.events.emit("enemy:attack", { ...base, phase: signal.type });
    }
  }

  /**
   * Alerta em grupo: um inimigo que acordou sozinho acorda os vizinhos parados que
   * consegue ver dentro de ALERT_RADIUS. Os acordados por alerta não repassam (sem cascata pelo andar).
   */
  private propagateAlerts(map: WorldMap): void {
    for (const source of this.slots) {
      if (!source.brain.consumeAlert() || !source.enemy.isAlive) continue;
      const from = source.enemy.worldPosition;
      for (const other of this.slots) {
        if (other === source || !other.enemy.isAlive || other.enemy.isEmerging || other.brain.state !== "idle") continue;
        const to = other.enemy.worldPosition;
        if (Math.hypot(to.x - from.x, to.z - from.z) > ALERT_RADIUS) continue;
        const eye = from.clone().setY(from.y + 0.5);
        if (map.sweepSphere(eye, to.clone().setY(to.y + 0.5), 0.05) !== null) continue;
        other.brain.alert();
      }
    }
  }

  /**
   * Inimigos vivos não se sobrepõem: cada par sobreposto é afastado metade da invasão para
   * cada lado, só onde `canOccupy` permite. O Player continua livre (ARCHITECTURE §4).
   */
  private separateEnemies(map: WorldMap): void {
    const alive = this.slots.filter(({ enemy }) => enemy.isAlive).map(({ enemy }) => enemy);
    for (let i = 0; i < alive.length; i++) {
      for (let j = i + 1; j < alive.length; j++) {
        const a = alive[i].worldPosition;
        const b = alive[j].worldPosition;
        const minimum = alive[i].collider.radius + alive[j].collider.radius + SEPARATION_GAP;
        let dx = b.x - a.x;
        let dz = b.z - a.z;
        let distance = Math.hypot(dx, dz);
        if (distance >= minimum) continue;
        if (distance < 1e-6) {
          // Exatamente sobrepostos: direção fixa por par, determinística.
          const angle = (i * 2.399 + j) % (Math.PI * 2);
          dx = Math.cos(angle);
          dz = Math.sin(angle);
          distance = 1;
        }
        const push = (minimum - Math.hypot(b.x - a.x, b.z - a.z)) / 2;
        const nx = dx / distance;
        const nz = dz / distance;
        this.tryShift(alive[i], -nx * push, -nz * push, map);
        this.tryShift(alive[j], nx * push, nz * push, map);
      }
    }
  }

  private tryShift(enemy: Enemy, dx: number, dz: number, map: WorldMap): void {
    const p = enemy.worldPosition;
    const next = p.clone().set(p.x + dx, p.y, p.z + dz);
    if (map.canOccupy(next, enemy.collider.radius)) p.copy(next);
  }

  /** Reforço: só com alvo vivo, dentro das cotas e com célula escondida do Player. */
  private updateReinforcements(deltaTime: number, playerPosition: Vector3): void {
    const director = this.director;
    const rules = this.reinforcementRules;
    // Andar limpo não recebe reforços: a recompensa por limpar é sossego até a saída.
    if (!director || !rules || !this.map || !this.spawnGrid || !this.target?.isAlive || this.floorCleared) return;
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
    this.events.emit("enemy:reinforcement", { entityId: enemy.id, kind: enemy.kind, position: enemy.getPosition() });
  }

  private createEnemy(kind: EnemyKind): Enemy {
    return kind === "zombie"
      ? new Zombie(`zombie-${this.nextId++}`, this.textures, this.floor)
      : new Slime(`slime-${this.nextId++}`, this.textures, this.floor);
  }
}
