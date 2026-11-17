import { Vector3 } from "three";
import type { WorldMap } from "../../contracts/world";
import { cellCenter, type EnemyKind, type FloorComposition } from "./EnemySpawner.ts";
import { CellKind, type SpawnGrid } from "./SpawnGrid.ts";

/**
 * Reforços: inimigos que surgem durante a partida, fora da visão do Player.
 * Valores provisórios, ajustáveis por `EntitiesManagerOptions.reinforcements`.
 */
export interface ReinforcementRules {
  /** Segundos de jogo (só em `playing`) entre tentativas. */
  readonly interval: number;
  /** Máximo de reforços por andar (evita "farmar" pontos e inimigos infinitos). */
  readonly maxPerFloor: number;
  /** Teto de inimigos vivos; acima dele não surgem reforços. */
  readonly maxAlive: number;
  /** Distância mínima em linha reta até o Player, em unidades de mundo. */
  readonly minDistance: number;
  /** Distância mínima por caminho (BFS) até o Player, em células. */
  readonly minPathCells: number;
  /** Distância mínima até outros inimigos, em unidades de mundo. */
  readonly minSeparation: number;
  /** Raio de Chebyshev livre em volta da saída. */
  readonly exitClearance: number;
  /** Duração da animação de surgimento, durante a qual a IA ainda não age. */
  readonly emergeDuration: number;
}

export const DEFAULT_REINFORCEMENT_RULES: ReinforcementRules = {
  interval: 12,
  maxPerFloor: 6,
  maxAlive: 24,
  minDistance: 10,
  minPathCells: 8,
  minSeparation: 3,
  exitClearance: 1,
  emergeDuration: 0.8,
};

const EYE_HEIGHT = 1.6;
const BODY_HEIGHT = 0.8;
const SIGHT_RADIUS = 0.05;
/** Candidatos testados por tentativa: limita o custo (sweep) a um frame a cada intervalo. */
const MAX_CANDIDATES = 80;

/** BFS (4 vizinhos) a partir de uma célula; -1 para inalcançável. */
function pathDistancesFrom(grid: SpawnGrid, start: number): Int32Array {
  const distance = new Int32Array(grid.kinds.length).fill(-1);
  if (start < 0 || grid.kinds[start] === CellKind.Blocked) return distance;
  const queue = new Int32Array(grid.kinds.length);
  let head = 0;
  let tail = 0;
  queue[tail++] = start;
  distance[start] = 0;
  while (head < tail) {
    const current = queue[head++];
    const cx = current % grid.width;
    const cz = (current - cx) / grid.width;
    for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = cx + dx;
      const nz = cz + dz;
      if (nx < 0 || nz < 0 || nx >= grid.width || nz >= grid.height) continue;
      const next = nz * grid.width + nx;
      if (distance[next] !== -1 || grid.kinds[next] === CellKind.Blocked) continue;
      distance[next] = distance[current] + 1;
      queue[tail++] = next;
    }
  }
  return distance;
}

/**
 * Escolhe a célula de um reforço, ou null se nenhuma servir:
 * alcançável pelo Player, longe dele (linha reta e caminho), fora da linha de visão
 * (sweep do World entre os olhos do Player e o corpo do inimigo), longe da saída e
 * dos outros inimigos, em sala de preferência e livre para o colisor.
 */
export function pickReinforcementCell(
  grid: SpawnGrid,
  map: WorldMap,
  player: Vector3,
  occupied: readonly Vector3[],
  radius: number,
  rules: ReinforcementRules,
  random: () => number,
): Vector3 | null {
  const distances = pathDistancesFrom(grid, grid.cellIndex(player.x, player.z));
  const rooms: number[] = [];
  const corridors: number[] = [];
  for (let index = 0; index < grid.kinds.length; index++) {
    if (distances[index] < rules.minPathCells) continue; // inclui inalcançáveis (-1)
    if (grid.exitCell >= 0 && grid.chebyshev(index, grid.exitCell) <= rules.exitClearance) continue;
    (grid.roomOf[index] >= 0 ? rooms : corridors).push(index);
  }
  const eye = new Vector3(player.x, player.y + EYE_HEIGHT, player.z);
  const body = new Vector3();
  let budget = MAX_CANDIDATES;
  for (const pool of [rooms, corridors]) {
    // Amostragem sem reposição: testa candidatos em ordem aleatória até achar um válido.
    for (let remaining = pool.length; remaining > 0 && budget > 0; remaining--, budget--) {
      const pick = Math.floor(random() * remaining);
      const index = pool[pick];
      pool[pick] = pool[remaining - 1];
      const position = cellCenter(grid, index);
      if (position.distanceTo(player) < rules.minDistance) continue;
      if (occupied.some((other) => other.distanceTo(position) < rules.minSeparation)) continue;
      if (!map.canOccupy(position, radius)) continue;
      body.set(position.x, position.y + BODY_HEIGHT, position.z);
      if (map.sweepSphere(eye, body, SIGHT_RADIUS) === null) continue; // visível: não surge aqui
      return position;
    }
  }
  return null;
}

/** Sorteia o tipo do reforço na proporção da composição do andar. */
export function pickReinforcementKind(composition: FloorComposition, random: () => number): EnemyKind {
  const total = composition.zombies + composition.slimes;
  if (total <= 0) return "slime";
  return random() * total < composition.zombies ? "zombie" : "slime";
}

/**
 * Controla quando um reforço deve surgir. Só avança no `update` do gerenciador, que o
 * Core chama apenas em `playing`; por isso a pausa congela o temporizador.
 */
export class ReinforcementDirector {
  private readonly rules: ReinforcementRules;
  private timer = 0;
  private spawned = 0;

  constructor(rules: ReinforcementRules) {
    this.rules = rules;
  }

  get spawnedThisFloor(): number {
    return this.spawned;
  }

  /** true quando é hora de tentar um reforço; chamar `confirm()` se ele surgir. */
  tick(deltaTime: number, alive: number): boolean {
    if (this.spawned >= this.rules.maxPerFloor) return false;
    this.timer += deltaTime;
    if (this.timer < this.rules.interval) return false;
    if (alive >= this.rules.maxAlive) return false; // espera vagar; tenta de novo no próximo frame
    return true;
  }

  confirm(): void {
    this.spawned++;
    this.timer = 0;
  }

  /** Sem lugar válido agora: tenta de novo em 1 s, sem gastar a cota. */
  retryLater(): void {
    this.timer = Math.max(0, this.rules.interval - 1);
  }

  reset(): void {
    this.timer = 0;
    this.spawned = 0;
  }
}
