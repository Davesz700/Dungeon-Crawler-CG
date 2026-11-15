import type { WorldConfig } from "./config.ts";
import type { DungeonGenome, EdgeGene, GridCell, RoomGene } from "./genome.ts";
import { roomCenter, roomsOverlap } from "./genome.ts";

export interface LayoutMetrics {
  readonly walkable: number;
  readonly reachable: number;
  readonly connectivity: number;
  readonly coverage: number;
  readonly roomCount: number;
  readonly spawnExitDistance: number;
  readonly maxDistance: number;
  readonly distanceRatio: number;
  readonly extraEdges: number;
  readonly compactness: number;
  readonly roomSizeDeviation: number;
}

export interface DungeonLayout {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  readonly cells: Uint8Array;
  readonly rooms: readonly RoomGene[];
  readonly edges: readonly EdgeGene[];
  readonly spawn: GridCell;
  readonly exit: GridCell;
  readonly valid: boolean;
  readonly violations: readonly string[];
  readonly metrics: LayoutMetrics;
}

interface BfsResult {
  readonly distances: Int32Array;
  readonly reachable: number;
  readonly maxDistance: number;
}

function bfs(cells: Uint8Array, width: number, height: number, start: GridCell): BfsResult {
  const total = width * height;
  const distances = new Int32Array(total);
  distances.fill(-1);
  if (start.x < 0 || start.y < 0 || start.x >= width || start.y >= height) {
    return { distances, reachable: 0, maxDistance: 0 };
  }
  const startIndex = start.y * width + start.x;
  if (cells[startIndex] !== 1) return { distances, reachable: 0, maxDistance: 0 };

  const queue = new Int32Array(total);
  let head = 0;
  let tail = 0;
  queue[tail++] = startIndex;
  distances[startIndex] = 0;
  let reachable = 1;
  let maxDistance = 0;

  while (head < tail) {
    const index = queue[head++];
    const x = index % width;
    const y = Math.floor(index / width);
    const nextDistance = distances[index] + 1;
    if (x > 0) {
      const neighbor = index - 1;
      if (cells[neighbor] === 1 && distances[neighbor] < 0) {
        distances[neighbor] = nextDistance;
        queue[tail++] = neighbor;
        reachable++;
        if (nextDistance > maxDistance) maxDistance = nextDistance;
      }
    }
    if (x + 1 < width) {
      const neighbor = index + 1;
      if (cells[neighbor] === 1 && distances[neighbor] < 0) {
        distances[neighbor] = nextDistance;
        queue[tail++] = neighbor;
        reachable++;
        if (nextDistance > maxDistance) maxDistance = nextDistance;
      }
    }
    if (y > 0) {
      const neighbor = index - width;
      if (cells[neighbor] === 1 && distances[neighbor] < 0) {
        distances[neighbor] = nextDistance;
        queue[tail++] = neighbor;
        reachable++;
        if (nextDistance > maxDistance) maxDistance = nextDistance;
      }
    }
    if (y + 1 < height) {
      const neighbor = index + width;
      if (cells[neighbor] === 1 && distances[neighbor] < 0) {
        distances[neighbor] = nextDistance;
        queue[tail++] = neighbor;
        reachable++;
        if (nextDistance > maxDistance) maxDistance = nextDistance;
      }
    }
  }

  return { distances, reachable, maxDistance };
}

function carveRoom(cells: Uint8Array, width: number, height: number, room: RoomGene): void {
  const minX = Math.max(0, room.x);
  const maxX = Math.min(width - 1, room.x + room.w - 1);
  const minY = Math.max(0, room.y);
  const maxY = Math.min(height - 1, room.y + room.h - 1);
  for (let y = minY; y <= maxY; y++) {
    const offset = y * width;
    for (let x = minX; x <= maxX; x++) cells[offset + x] = 1;
  }
}

function carveHorizontal(cells: Uint8Array, width: number, y: number, fromX: number, toX: number): void {
  const min = Math.min(fromX, toX);
  const max = Math.max(fromX, toX);
  const offset = y * width;
  for (let x = min; x <= max; x++) cells[offset + x] = 1;
}

function carveVertical(cells: Uint8Array, width: number, x: number, fromY: number, toY: number): void {
  const min = Math.min(fromY, toY);
  const max = Math.max(fromY, toY);
  for (let y = min; y <= max; y++) cells[y * width + x] = 1;
}

function carveCorridor(
  cells: Uint8Array,
  width: number,
  from: GridCell,
  to: GridCell,
  horizontalFirst: boolean,
): void {
  if (horizontalFirst) {
    carveHorizontal(cells, width, from.y, from.x, to.x);
    carveVertical(cells, width, to.x, from.y, to.y);
  } else {
    carveVertical(cells, width, from.x, from.y, to.y);
    carveHorizontal(cells, width, to.y, from.x, to.x);
  }
}

function roomArea(room: RoomGene): number {
  return room.w * room.h;
}

function computeRoomSizeDeviation(rooms: readonly RoomGene[]): number {
  if (rooms.length === 0) return 0;
  const mean = rooms.reduce((sum, room) => sum + roomArea(room), 0) / rooms.length;
  if (mean <= 0) return 0;
  const variance = rooms.reduce((sum, room) => {
    const difference = roomArea(room) - mean;
    return sum + difference * difference;
  }, 0) / rooms.length;
  return Math.sqrt(variance) / mean;
}

/** Decodifica o genoma em grade, spawn/saída e métricas de aptidão. */
export function decodeGenome(genome: DungeonGenome, config: WorldConfig): DungeonLayout {
  const { width, height, cellSize } = config;
  const cells = new Uint8Array(width * height);
  const rooms = [...genome.rooms].sort((a, b) => a.y - b.y || a.x - b.x || a.id - b.id);
  const roomMap = new Map(rooms.map((room) => [room.id, room]));

  for (const room of rooms) carveRoom(cells, width, height, room);

  for (const edge of genome.edges) {
    const a = roomMap.get(edge.a);
    const b = roomMap.get(edge.b);
    if (!a || !b || a.id === b.id) continue;
    carveCorridor(cells, width, roomCenter(a), roomCenter(b), edge.horizontalFirst);
  }

  let walkable = 0;
  for (let index = 0; index < cells.length; index++) {
    if (cells[index] === 1) walkable++;
  }

  const spawn: GridCell = rooms.length > 0
    ? roomCenter(rooms[0])
    : { x: Math.floor(width / 2), y: Math.floor(height / 2) };
  const reach = bfs(cells, width, height, spawn);

  let exit: GridCell = roomMap.has(rooms[0]?.id) ? roomCenter(rooms[0]) : spawn;
  let exitDistance = reach.distances[exit.y * width + exit.x];
  for (let index = 1; index < rooms.length; index++) {
    const center = roomCenter(rooms[index]);
    const distance = reach.distances[center.y * width + center.x];
    if (distance > exitDistance) {
      exit = center;
      exitDistance = distance;
    }
  }
  if (exitDistance < 0) exitDistance = 0;

  let overlapPairs = 0;
  for (let first = 0; first < rooms.length; first++) {
    for (let second = first + 1; second < rooms.length; second++) {
      if (roomsOverlap(rooms[first], rooms[second])) overlapPairs++;
    }
  }

  let unreachableRooms = 0;
  for (const room of rooms) {
    const center = roomCenter(room);
    if (reach.distances[center.y * width + center.x] < 0) unreachableRooms++;
  }

  let minX = width;
  let minY = height;
  let maxX = -1;
  let maxY = -1;
  for (let index = 0; index < cells.length; index++) {
    if (cells[index] !== 1) continue;
    const x = index % width;
    const y = Math.floor(index / width);
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }

  const boundingArea = maxX >= minX && maxY >= minY ? (maxX - minX + 1) * (maxY - minY + 1) : 0;
  const coverage = walkable / (width * height);
  const connectivity = walkable > 0 ? reach.reachable / walkable : 0;
  const compactness = boundingArea > 0 ? walkable / boundingArea : 0;
  const distanceRatio = reach.maxDistance > 0 ? exitDistance / reach.maxDistance : 0;
  const extraEdges = Math.max(0, genome.edges.length - Math.max(0, rooms.length - 1));

  const violations: string[] = [];
  if (rooms.length < config.minRooms) violations.push("poucas-salas");
  if (overlapPairs > 0) violations.push("salas-sobrepostas");
  if (unreachableRooms > 0) violations.push("salas-inacessiveis");
  if (coverage < config.minCoverage) violations.push("cobertura-baixa");
  if (connectivity < 0.999) violations.push("piso-desconectado");
  if (exitDistance <= 0) violations.push("saida-invalida");

  return {
    width,
    height,
    cellSize,
    cells,
    rooms,
    edges: genome.edges.map((edge) => ({ ...edge })),
    spawn,
    exit,
    valid: violations.length === 0,
    violations,
    metrics: {
      walkable,
      reachable: reach.reachable,
      connectivity,
      coverage,
      roomCount: rooms.length,
      spawnExitDistance: exitDistance,
      maxDistance: reach.maxDistance,
      distanceRatio,
      extraEdges,
      compactness,
      roomSizeDeviation: computeRoomSizeDeviation(rooms),
    },
  };
}
