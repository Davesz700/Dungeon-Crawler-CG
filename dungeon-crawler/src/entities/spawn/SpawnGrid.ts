import type { WorldMap } from "../../contracts/world";

/** Classificação de uma célula caminhável para fins de spawn. */
export const CellKind = { Blocked: 0, Corridor: 1, Room: 2 } as const;
export type CellKind = (typeof CellKind)[keyof typeof CellKind];

/** Menor componente de células de sala considerado uma sala (evita ruído de 2×2 isolados). */
const MIN_ROOM_CELLS = 6;

/**
 * Leitura da grade do andar, calculada uma vez por mapa e reutilizada pelo spawn inicial
 * e pelos reforços. Usa apenas `WorldMap` (sem conhecer DungeonMap/FixedWorld):
 *
 * - **Sala × corredor:** uma célula é de sala se pertence a algum bloco 2×2 todo caminhável.
 *   Corredores do World têm 1 célula de largura, então nunca formam blocos 2×2.
 * - **Salas:** componentes conexos (4 vizinhos) de células de sala com pelo menos 6 células.
 * - **Distância por caminho:** BFS (4 vizinhos) a partir da célula de spawn do Player.
 *   Células inalcançáveis ficam com -1 e nunca recebem inimigos.
 */
export class SpawnGrid {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  /** CellKind por célula (índice z * width + x). */
  readonly kinds: Uint8Array;
  /** Id da sala por célula; -1 fora de salas. */
  readonly roomOf: Int32Array;
  /** Passos de BFS desde o spawn do Player; -1 se inalcançável. */
  readonly pathDistance: Int32Array;
  /** Células de cada sala, por id. */
  readonly rooms: readonly (readonly number[])[];
  /** Sala onde o Player nasce; -1 se ele nasce num corredor. */
  readonly startRoom: number;
  readonly spawnCell: number;
  readonly exitCell: number;

  constructor(map: WorldMap) {
    this.width = map.width;
    this.height = map.height;
    this.cellSize = map.cellSize;
    const size = this.width * this.height;
    const walkable = new Uint8Array(size);
    for (let z = 0; z < this.height; z++) {
      for (let x = 0; x < this.width; x++) walkable[z * this.width + x] = map.isWalkable(x, z) ? 1 : 0;
    }
    const open = (x: number, z: number) => x >= 0 && z >= 0 && x < this.width && z < this.height
      && walkable[z * this.width + x] === 1;

    this.kinds = new Uint8Array(size);
    for (let z = 0; z < this.height; z++) {
      for (let x = 0; x < this.width; x++) {
        if (!open(x, z)) continue;
        let room = false;
        for (const [dx, dz] of [[0, 0], [-1, 0], [0, -1], [-1, -1]]) {
          const ox = x + dx;
          const oz = z + dz;
          if (open(ox, oz) && open(ox + 1, oz) && open(ox, oz + 1) && open(ox + 1, oz + 1)) room = true;
        }
        this.kinds[z * this.width + x] = room ? CellKind.Room : CellKind.Corridor;
      }
    }

    // Componentes de sala; pequenos demais voltam a ser tratados como corredor.
    this.roomOf = new Int32Array(size).fill(-1);
    const rooms: number[][] = [];
    for (let start = 0; start < size; start++) {
      if (this.kinds[start] !== CellKind.Room || this.roomOf[start] !== -1) continue;
      const cells = this.flood(start, (index) => this.kinds[index] === CellKind.Room && this.roomOf[index] === -1);
      if (cells.length < MIN_ROOM_CELLS) {
        for (const index of cells) this.kinds[index] = CellKind.Corridor;
        continue;
      }
      for (const index of cells) this.roomOf[index] = rooms.length;
      rooms.push(cells);
    }
    this.rooms = rooms;

    this.spawnCell = this.cellIndex(map.getSpawnPoint().x, map.getSpawnPoint().z);
    this.exitCell = this.cellIndex(map.getExitPoint().x, map.getExitPoint().z);
    this.startRoom = this.spawnCell >= 0 ? this.roomOf[this.spawnCell] : -1;

    this.pathDistance = new Int32Array(size).fill(-1);
    if (this.spawnCell >= 0 && walkable[this.spawnCell] === 1) {
      const queue = new Int32Array(size);
      let head = 0;
      let tail = 0;
      queue[tail++] = this.spawnCell;
      this.pathDistance[this.spawnCell] = 0;
      while (head < tail) {
        const current = queue[head++];
        const cx = current % this.width;
        const cz = (current - cx) / this.width;
        for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
          const nx = cx + dx;
          const nz = cz + dz;
          if (!open(nx, nz)) continue;
          const next = nz * this.width + nx;
          if (this.pathDistance[next] !== -1) continue;
          this.pathDistance[next] = this.pathDistance[current] + 1;
          queue[tail++] = next;
        }
      }
    }
  }

  /** Índice da célula que contém o ponto de mundo; -1 fora da grade. */
  cellIndex(worldX: number, worldZ: number): number {
    const x = Math.floor(worldX / this.cellSize);
    const z = Math.floor(worldZ / this.cellSize);
    if (x < 0 || z < 0 || x >= this.width || z >= this.height) return -1;
    return z * this.width + x;
  }

  /** Distância de Chebyshev, em células, entre dois índices. */
  chebyshev(a: number, b: number): number {
    const ax = a % this.width;
    const bx = b % this.width;
    return Math.max(Math.abs(ax - bx), Math.abs((a - ax) / this.width - (b - bx) / this.width));
  }

  private flood(start: number, accept: (index: number) => boolean): number[] {
    const cells = [start];
    const seen = new Set<number>([start]);
    for (let i = 0; i < cells.length; i++) {
      const current = cells[i];
      const cx = current % this.width;
      const cz = (current - cx) / this.width;
      for (const [dx, dz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (nx < 0 || nz < 0 || nx >= this.width || nz >= this.height) continue;
        const next = nz * this.width + nx;
        if (seen.has(next) || !accept(next)) continue;
        seen.add(next);
        cells.push(next);
      }
    }
    return cells;
  }
}
