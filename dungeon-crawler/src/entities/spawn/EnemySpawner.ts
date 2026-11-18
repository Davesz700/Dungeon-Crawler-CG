import { Vector3 } from "three";
import type { WorldCollision } from "../../contracts/world";
import { CellKind, type SpawnGrid } from "./SpawnGrid.ts";

import type { EnemyKind } from "../../contracts/entities";

export type { EnemyKind };

/**
 * Regras de posicionamento. Valores provisórios (ARCHITECTURE §14/§18.2), ajustáveis
 * sem tocar na lógica. Distâncias em células, salvo quando indicado.
 */
export interface SpawnRules {
  /** Teto de inimigos iniciais por andar, para desempenho e dificuldade. */
  readonly maxEnemies: number;
  /** Raio de Chebyshev em volta do spawn do Player sempre livre. */
  readonly safeCells: number;
  /** Distância mínima por caminho (passos de BFS) desde o spawn do Player. */
  readonly minPathCells: number;
  /** Raio de Chebyshev em volta da saída sem inimigos. */
  readonly exitClearance: number;
  /** Distância mínima entre dois inimigos, em unidades de mundo. */
  readonly minSeparation: number;
  /** Máximo de inimigos por sala no spawn inicial (grupos pequenos, salas variadas). */
  readonly maxPerRoom: number;
}

export const DEFAULT_SPAWN_RULES: SpawnRules = {
  maxEnemies: 24,
  safeCells: 2,
  minPathCells: 4,
  exitClearance: 1,
  minSeparation: 2.5,
  maxPerRoom: 5,
};

export interface FloorComposition {
  readonly zombies: number;
  readonly slimes: number;
}

/**
 * Composição base por andar: `zombies + andar·perFloor` zumbis e `slimes + andar·perFloor` slimes.
 * Andar 1 = 12 inimigos, andar 2 = 16, andar 3 = 20, andar 4+ = 24 (teto padrão). Ajuste aqui a dificuldade.
 */
export const FLOOR_COMPOSITION = { zombies: 3, slimes: 5, perFloor: 2 } as const;

/** Composição do andar, reduzida proporcionalmente ao teto `maxEnemies`. */
export function floorComposition(floor: number, maxEnemies: number): FloorComposition {
  const safeFloor = Number.isSafeInteger(floor) && floor > 0 ? floor : 1;
  let zombies = FLOOR_COMPOSITION.zombies + FLOOR_COMPOSITION.perFloor * safeFloor;
  let slimes = FLOOR_COMPOSITION.slimes + FLOOR_COMPOSITION.perFloor * safeFloor;
  const total = zombies + slimes;
  if (total > maxEnemies) {
    zombies = Math.max(1, Math.round((zombies / total) * maxEnemies));
    slimes = Math.max(0, maxEnemies - zombies);
  }
  return { zombies, slimes };
}

/** Gerador pseudoaleatório determinístico (mulberry32). */
export function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Semente do spawn: depende do andar e do mapa, então mapas diferentes geram distribuições diferentes. */
export function spawnSeed(grid: SpawnGrid, floor: number): number {
  let h = Math.imul(floor | 0, 0x9e3779b1) ^ grid.width ^ (grid.height << 8);
  h = Math.imul(h ^ grid.spawnCell, 0x85ebca6b);
  h = Math.imul(h ^ grid.exitCell, 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

function shuffle<T>(items: T[], random: () => number): T[] {
  for (let i = items.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [items[i], items[j]] = [items[j], items[i]];
  }
  return items;
}

/** Centro da célula em coordenadas de mundo (ARCHITECTURE §4). */
export function cellCenter(grid: SpawnGrid, index: number): Vector3 {
  const x = index % grid.width;
  const z = (index - x) / grid.width;
  return new Vector3((x + 0.5) * grid.cellSize, 0, (z + 0.5) * grid.cellSize);
}

/**
 * Células que podem receber inimigos: alcançáveis, longe do Player (raio e caminho),
 * fora da área da saída e fora da sala inicial (quando existem outras salas;
 * numa sala única, como a FixedWorld, valem só as distâncias).
 */
export function eligibleCells(grid: SpawnGrid, rules: SpawnRules): number[] {
  const excludeStartRoom = grid.startRoom >= 0 && grid.rooms.length > 1;
  const cells: number[] = [];
  for (let index = 0; index < grid.kinds.length; index++) {
    if (grid.kinds[index] === CellKind.Blocked) continue;
    const steps = grid.pathDistance[index];
    if (steps < 0 || steps < rules.minPathCells) continue;
    if (grid.spawnCell >= 0 && grid.chebyshev(index, grid.spawnCell) <= rules.safeCells) continue;
    if (grid.exitCell >= 0 && grid.chebyshev(index, grid.exitCell) <= rules.exitClearance) continue;
    if (excludeStartRoom && grid.roomOf[index] === grid.startRoom) continue;
    cells.push(index);
  }
  return cells;
}

/** Inimigo a posicionar: tipo e raio do colisor (para `canOccupy`). */
export interface SpawnRequest {
  readonly kind: EnemyKind;
  readonly radius: number;
}

export interface PlannedSpawn {
  readonly kind: EnemyKind;
  readonly position: Vector3;
  /** Sala escolhida; -1 quando caiu num corredor (só se as salas esgotarem). */
  readonly room: number;
}

/**
 * Distribui os inimigos do andar:
 * 1. Salas elegíveis em ordem embaralhada, um inimigo por sala a cada rodada
 *    (espalha pelo andar e forma grupos de até `maxPerRoom`).
 * 2. Dentro da sala, uma célula aleatória que respeite `minSeparation` e `canOccupy`.
 * 3. Corredores só recebem inimigos se nenhuma sala tiver lugar válido.
 * Pedidos sem lugar válido são descartados (o andar fica com menos inimigos).
 * Determinístico para o mesmo mapa, regras, pedidos e gerador.
 */
export function planSpawns(
  grid: SpawnGrid,
  collision: WorldCollision,
  requests: readonly SpawnRequest[],
  rules: SpawnRules,
  random: () => number,
): PlannedSpawn[] {
  const byRoom = new Map<number, number[]>();
  const corridors: number[] = [];
  for (const index of eligibleCells(grid, rules)) {
    const room = grid.roomOf[index];
    if (room < 0) corridors.push(index);
    else {
      let cells = byRoom.get(room);
      if (!cells) byRoom.set(room, (cells = []));
      cells.push(index);
    }
  }
  const rooms = shuffle([...byRoom.keys()].sort((a, b) => a - b), random);
  for (const room of rooms) shuffle(byRoom.get(room) ?? [], random);
  shuffle(corridors, random);

  const placed: PlannedSpawn[] = [];
  const perRoom = new Map<number, number>();
  let cursor = 0;
  const fits = (index: number, radius: number) => {
    const position = cellCenter(grid, index);
    if (!collision.canOccupy(position, radius)) return null;
    for (const other of placed) {
      if (other.position.distanceTo(position) < rules.minSeparation) return null;
    }
    return position;
  };
  const take = (pool: number[], radius: number): Vector3 | null => {
    for (let i = 0; i < pool.length; i++) {
      const position = fits(pool[i], radius);
      if (position) {
        pool.splice(i, 1);
        return position;
      }
    }
    return null;
  };

  for (const request of requests) {
    let position: Vector3 | null = null;
    let room = -1;
    // 1ª passada respeita maxPerRoom; a 2ª lota salas antes de recorrer a corredores.
    for (const capped of [true, false]) {
      for (let attempt = 0; attempt < rooms.length && !position; attempt++) {
        const candidate = rooms[(cursor + attempt) % rooms.length];
        if (capped && (perRoom.get(candidate) ?? 0) >= rules.maxPerRoom) continue;
        position = take(byRoom.get(candidate) ?? [], request.radius);
        if (position) {
          room = candidate;
          cursor = (cursor + attempt + 1) % Math.max(1, rooms.length);
        }
      }
      if (position) break;
    }
    if (!position) position = take(corridors, request.radius);
    if (!position) continue;
    if (room >= 0) perRoom.set(room, (perRoom.get(room) ?? 0) + 1);
    placed.push({ kind: request.kind, position, room });
  }
  return placed;
}
