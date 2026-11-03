import type { WorldConfig } from "./config.ts";
import type { SeededRandom } from "./SeededRandom.ts";

export interface GridCell {
  readonly x: number;
  readonly y: number;
}

export interface RoomGene {
  id: number;
  x: number;
  y: number;
  w: number;
  h: number;
}

export interface EdgeGene {
  readonly a: number;
  readonly b: number;
  horizontalFirst: boolean;
}

export interface DungeonGenome {
  rooms: RoomGene[];
  edges: EdgeGene[];
  nextId: number;
}

const ROOM_BORDER = 1;
const ROOM_PADDING = 1;

function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value));
}

export function roomCenter(room: RoomGene): GridCell {
  return {
    x: room.x + Math.floor((room.w - 1) / 2),
    y: room.y + Math.floor((room.h - 1) / 2),
  };
}

export function roomsOverlap(a: RoomGene, b: RoomGene, padding = ROOM_PADDING): boolean {
  return a.x < b.x + b.w + padding
    && b.x < a.x + a.w + padding
    && a.y < b.y + b.h + padding
    && b.y < a.y + a.h + padding;
}

function intersectsAny(rooms: readonly RoomGene[], candidate: RoomGene): boolean {
  return rooms.some((room) => roomsOverlap(room, candidate));
}

function randomRoom(rng: SeededRandom, config: WorldConfig): RoomGene {
  const maxWidth = Math.min(config.maxRoomSize, config.width - ROOM_BORDER * 2);
  const maxHeight = Math.min(config.maxRoomSize, config.height - ROOM_BORDER * 2);
  const w = rng.int(Math.min(config.minRoomSize, maxWidth), maxWidth);
  const h = rng.int(Math.min(config.minRoomSize, maxHeight), maxHeight);
  return {
    id: 0,
    x: rng.int(ROOM_BORDER, Math.max(ROOM_BORDER, config.width - w - ROOM_BORDER)),
    y: rng.int(ROOM_BORDER, Math.max(ROOM_BORDER, config.height - h - ROOM_BORDER)),
    w,
    h,
  };
}

export function cloneGenome(genome: DungeonGenome): DungeonGenome {
  return {
    rooms: genome.rooms.map((room) => ({ ...room })),
    edges: genome.edges.map((edge) => ({ ...edge })),
    nextId: genome.nextId,
  };
}

/** Corrige limites, tamanhos, IDs e arestas inválidas sem remover sobreposições. */
export function sanitizeGenome(genome: DungeonGenome, config: WorldConfig): void {
  const maxWidth = Math.max(1, Math.min(config.maxRoomSize, config.width - ROOM_BORDER * 2));
  const maxHeight = Math.max(1, Math.min(config.maxRoomSize, config.height - ROOM_BORDER * 2));
  const minWidth = Math.min(config.minRoomSize, maxWidth);
  const minHeight = Math.min(config.minRoomSize, maxHeight);

  const usedIds = new Set<number>();
  let nextId = Number.isInteger(genome.nextId) && genome.nextId > 0 ? genome.nextId : 1;
  const sanitizedRooms: RoomGene[] = [];

  for (const room of genome.rooms) {
    if (sanitizedRooms.length >= config.maxRooms) break;
    const w = clamp(Math.round(Number.isFinite(room.w) ? room.w : minWidth), minWidth, maxWidth);
    const h = clamp(Math.round(Number.isFinite(room.h) ? room.h : minHeight), minHeight, maxHeight);
    const x = clamp(
      Math.round(Number.isFinite(room.x) ? room.x : ROOM_BORDER),
      ROOM_BORDER,
      Math.max(ROOM_BORDER, config.width - w - ROOM_BORDER),
    );
    const y = clamp(
      Math.round(Number.isFinite(room.y) ? room.y : ROOM_BORDER),
      ROOM_BORDER,
      Math.max(ROOM_BORDER, config.height - h - ROOM_BORDER),
    );
    let id = room.id;
    if (!Number.isInteger(id) || id <= 0 || usedIds.has(id)) {
      while (usedIds.has(nextId)) nextId++;
      id = nextId++;
    }
    usedIds.add(id);
    nextId = Math.max(nextId, id + 1);
    sanitizedRooms.push({ id, x, y, w, h });
  }

  if (sanitizedRooms.length === 0) {
    const w = Math.min(config.minRoomSize, maxWidth);
    const h = Math.min(config.minRoomSize, maxHeight);
    sanitizedRooms.push({
      id: nextId++,
      x: Math.max(ROOM_BORDER, Math.floor((config.width - w) / 2)),
      y: Math.max(ROOM_BORDER, Math.floor((config.height - h) / 2)),
      w,
      h,
    });
  }

  const knownIds = new Set(sanitizedRooms.map((room) => room.id));
  const edgeKeys = new Set<string>();
  const sanitizedEdges: EdgeGene[] = [];
  for (const edge of genome.edges) {
    if (!knownIds.has(edge.a) || !knownIds.has(edge.b) || edge.a === edge.b) continue;
    const low = Math.min(edge.a, edge.b);
    const high = Math.max(edge.a, edge.b);
    const key = `${low}:${high}`;
    if (edgeKeys.has(key)) continue;
    edgeKeys.add(key);
    sanitizedEdges.push({ a: edge.a, b: edge.b, horizontalFirst: Boolean(edge.horizontalFirst) });
  }

  genome.rooms = sanitizedRooms;
  genome.edges = sanitizedEdges;
  genome.nextId = nextId;
}

/** Chave estável para desempate e cache; ignora a ordem e os IDs originais. */
export function genomeKey(genome: DungeonGenome): string {
  const roomMap = new Map(genome.rooms.map((room) => [room.id, room]));
  const rooms = genome.rooms
    .map((room) => `${room.x},${room.y},${room.w},${room.h}`)
    .sort()
    .join(";");
  const edges = genome.edges
    .map((edge) => {
      const a = roomMap.get(edge.a);
      const b = roomMap.get(edge.b);
      if (!a || !b) return "";
      const first = roomCenter(a);
      const second = roomCenter(b);
      const low = first.x < second.x || (first.x === second.x && first.y <= second.y) ? first : second;
      const high = low === first ? second : first;
      return `${low.x},${low.y}>${high.x},${high.y}:${edge.horizontalFirst ? 1 : 0}`;
    })
    .filter((edge) => edge.length > 0)
    .sort()
    .join(";");
  return `${rooms}|${edges}`;
}

export function createMstEdges(rooms: readonly RoomGene[], rng?: SeededRandom): EdgeGene[] {
  if (rooms.length < 2) return [];
  const inside = rooms.map(() => false);
  const tree: number[] = [0];
  inside[0] = true;
  const edges: EdgeGene[] = [];

  while (tree.length < rooms.length) {
    let bestA = -1;
    let bestB = -1;
    let bestDistance = Number.POSITIVE_INFINITY;
    for (const aIndex of tree) {
      const a = rooms[aIndex];
      const aCenter = roomCenter(a);
      for (let bIndex = 0; bIndex < rooms.length; bIndex++) {
        if (inside[bIndex]) continue;
        const bCenter = roomCenter(rooms[bIndex]);
        const distance = Math.abs(aCenter.x - bCenter.x) + Math.abs(aCenter.y - bCenter.y);
        if (distance < bestDistance) {
          bestDistance = distance;
          bestA = aIndex;
          bestB = bIndex;
        }
      }
    }
    if (bestA < 0 || bestB < 0) break;
    inside[bestB] = true;
    tree.push(bestB);
    edges.push({
      a: rooms[bestA].id,
      b: rooms[bestB].id,
      horizontalFirst: rng ? rng.chance(0.5) : (rooms[bestA].id + rooms[bestB].id) % 2 === 0,
    });
  }
  return edges;
}

export function createHeuristicGenome(config: WorldConfig, rng: SeededRandom): DungeonGenome {
  const roomTarget = rng.int(config.minRooms, Math.max(config.minRooms, config.targetRooms + 2));
  const rooms: RoomGene[] = [];
  const attempts = roomTarget * 48;
  for (let attempt = 0; attempt < attempts && rooms.length < roomTarget; attempt++) {
    const candidate = randomRoom(rng, config);
    if (intersectsAny(rooms, candidate)) continue;
    candidate.id = rooms.length + 1;
    rooms.push(candidate);
  }

  if (rooms.length < config.minRooms) return createFallbackGenome(config);

  return {
    rooms,
    edges: createMstEdges(rooms, rng),
    nextId: rooms.length + 1,
  };
}

interface GridPlacement {
  readonly rooms: RoomGene[];
  readonly columns: number;
  readonly rows: number;
}

function createGridPlacement(config: WorldConfig, rng: SeededRandom | null): GridPlacement {
  const columns = config.width >= 24 ? 3 : 2;
  const rows = config.height >= 24 ? 3 : 2;
  const usableWidth = config.width - ROOM_BORDER * 2;
  const usableHeight = config.height - ROOM_BORDER * 2;
  const stepX = Math.floor(usableWidth / columns);
  const stepY = Math.floor(usableHeight / rows);
  const baseW = clamp(stepX - 3, config.minRoomSize, Math.min(config.maxRoomSize, usableWidth));
  const baseH = clamp(stepY - 3, config.minRoomSize, Math.min(config.maxRoomSize, usableHeight));
  const rooms: RoomGene[] = [];

  for (let row = 0; row < rows; row++) {
    for (let column = 0; column < columns; column++) {
      const jitter = rng ? rng.int(-1, 1) : 0;
      const w = clamp(baseW + (rng ? rng.int(-1, 1) : 0), config.minRoomSize, Math.min(config.maxRoomSize, usableWidth));
      const h = clamp(baseH + (rng ? rng.int(-1, 1) : 0), config.minRoomSize, Math.min(config.maxRoomSize, usableHeight));
      const x = clamp(
        ROOM_BORDER + column * stepX + jitter,
        ROOM_BORDER,
        config.width - w - ROOM_BORDER,
      );
      const y = clamp(
        ROOM_BORDER + row * stepY - jitter,
        ROOM_BORDER,
        config.height - h - ROOM_BORDER,
      );
      rooms.push({ id: rooms.length + 1, x, y, w, h });
    }
  }

  return { rooms, columns, rows };
}

export function createGridGenome(config: WorldConfig, rng: SeededRandom): DungeonGenome {
  const placement = createGridPlacement(config, rng);
  const rooms = placement.rooms;
  const edges = createMstEdges(rooms, rng);
  if (rooms.length >= 3) {
    const first = rooms[0];
    const middle = rooms[Math.floor(rooms.length / 2)];
    if (first.id !== middle.id && !edges.some((edge) => {
      return (edge.a === first.id && edge.b === middle.id) || (edge.a === middle.id && edge.b === first.id);
    })) {
      edges.push({ a: first.id, b: middle.id, horizontalFirst: rng.chance(0.5) });
    }
  }
  return { rooms, edges, nextId: rooms.length + 1 };
}

export function createRandomGenome(config: WorldConfig, rng: SeededRandom): DungeonGenome {
  const roomCount = rng.int(config.minRooms, config.maxRooms);
  const rooms: RoomGene[] = [];
  for (let index = 0; index < roomCount; index++) {
    const room = randomRoom(rng, config);
    room.id = index + 1;
    rooms.push(room);
  }
  const edges: EdgeGene[] = [];
  for (let index = 1; index < rooms.length; index++) {
    const other = rng.int(0, index - 1);
    edges.push({ a: rooms[other].id, b: rooms[index].id, horizontalFirst: rng.chance(0.5) });
  }
  return { rooms, edges, nextId: rooms.length + 1 };
}

/** Layout garantido: grelha de salas ligada em serpentina, com um ciclo extra. */
export function createFallbackGenome(config: WorldConfig): DungeonGenome {
  const placement = createGridPlacement(config, null);
  const rooms = placement.rooms;
  const edges: EdgeGene[] = [];
  for (let index = 0; index < rooms.length - 1; index++) {
    edges.push({
      a: rooms[index].id,
      b: rooms[index + 1].id,
      horizontalFirst: index % 2 === 0,
    });
  }
  if (rooms.length >= 5) {
    edges.push({ a: rooms[1].id, b: rooms[placement.columns + 1].id, horizontalFirst: true });
  }
  return { rooms, edges, nextId: rooms.length + 1 };
}

export function crossoverGenomes(
  first: DungeonGenome,
  second: DungeonGenome,
  config: WorldConfig,
  rng: SeededRandom,
): DungeonGenome {
  const child: DungeonGenome = { rooms: [], edges: [], nextId: 1 };
  const mappings: [Map<number, number>, Map<number, number>] = [new Map(), new Map()];
  const splits = [rng.int(0, first.rooms.length), rng.int(0, second.rooms.length)];
  const parents = [first, second];
  const selected = [first.rooms.slice(0, splits[0]), second.rooms.slice(splits[1])];

  for (let parentIndex = 0; parentIndex < parents.length; parentIndex++) {
    for (const room of selected[parentIndex]) {
      const candidate: RoomGene = { ...room, id: child.nextId };
      if (child.rooms.some((existing) => roomsOverlap(existing, candidate))) continue;
      mappings[parentIndex].set(room.id, child.nextId);
      child.rooms.push(candidate);
      child.nextId++;
    }
  }

  if (child.rooms.length === 0) {
    for (const room of first.rooms) {
      const candidate: RoomGene = { ...room, id: child.nextId };
      if (child.rooms.some((existing) => roomsOverlap(existing, candidate))) continue;
      mappings[0].set(room.id, child.nextId);
      child.rooms.push(candidate);
      child.nextId++;
    }
  }

  child.edges = createMstEdges(child.rooms, rng);
  for (let parentIndex = 0; parentIndex < parents.length; parentIndex++) {
    const mapping = mappings[parentIndex];
    for (const edge of parents[parentIndex].edges) {
      const a = mapping.get(edge.a);
      const b = mapping.get(edge.b);
      if (a === undefined || b === undefined || a === b) continue;
      if (child.edges.some((existing) => {
        return (existing.a === a && existing.b === b) || (existing.a === b && existing.b === a);
      })) continue;
      child.edges.push({ a, b, horizontalFirst: edge.horizontalFirst });
    }
  }

  sanitizeGenome(child, config);
  return child;
}

export function mutateGenome(
  genome: DungeonGenome,
  config: WorldConfig,
  rng: SeededRandom,
  rate: number,
): void {
  if (!rng.chance(rate)) return;
  const roll = rng.int(0, 99);

  if (genome.rooms.length === 0 || roll < 25) {
    if (genome.rooms.length === 0) {
      const room = randomRoom(rng, config);
      room.id = genome.nextId++;
      genome.rooms.push(room);
      return;
    }
    const room = rng.pick(genome.rooms);
    room.x += rng.int(-3, 3);
    room.y += rng.int(-3, 3);
    return;
  }

  if (roll < 45) {
    const room = rng.pick(genome.rooms);
    room.w += rng.int(-2, 2);
    room.h += rng.int(-2, 2);
    return;
  }

  if (roll < 60) {
    if (genome.rooms.length >= config.maxRooms) return;
    const room = randomRoom(rng, config);
    room.id = genome.nextId++;
    genome.rooms.push(room);
    return;
  }

  if (roll < 70) {
    if (genome.rooms.length <= config.minRooms) return;
    const index = rng.int(0, genome.rooms.length - 1);
    const [removed] = genome.rooms.splice(index, 1);
    genome.edges = genome.edges.filter((edge) => edge.a !== removed.id && edge.b !== removed.id);
    return;
  }

  if (roll < 85) {
    if (genome.rooms.length < 2) return;
    const firstIndex = rng.int(0, genome.rooms.length - 1);
    let secondIndex = rng.int(0, genome.rooms.length - 2);
    if (secondIndex >= firstIndex) secondIndex++;
    genome.edges.push({
      a: genome.rooms[firstIndex].id,
      b: genome.rooms[secondIndex].id,
      horizontalFirst: rng.chance(0.5),
    });
    return;
  }

  if (roll < 95) {
    if (genome.edges.length === 0) return;
    const index = rng.int(0, genome.edges.length - 1);
    genome.edges.splice(index, 1);
    return;
  }

  if (genome.edges.length > 0) {
    const edge = rng.pick(genome.edges);
    edge.horizontalFirst = !edge.horizontalFirst;
  }
}
