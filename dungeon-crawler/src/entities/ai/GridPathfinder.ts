/** Leitura mínima da grade; `WorldMap` satisfaz esta interface. */
export interface WalkableGrid {
  readonly width: number;
  readonly height: number;
  isWalkable(x: number, z: number): boolean;
}

export interface GridCell {
  readonly x: number;
  readonly z: number;
}

const SQRT2 = Math.SQRT2;
// Vizinhança 8: ortogonais primeiro (custo 1), diagonais depois (custo √2).
const NEIGHBORS: readonly (readonly [number, number, number])[] = [
  [1, 0, 1], [-1, 0, 1], [0, 1, 1], [0, -1, 1],
  [1, 1, SQRT2], [1, -1, SQRT2], [-1, 1, SQRT2], [-1, -1, SQRT2],
];

/**
 * A* sobre a grade XZ do World, com 8 direções e sem cortar quinas
 * (uma diagonal exige as duas células ortogonais livres).
 *
 * Desempenho: a caminhabilidade é copiada para um Uint8Array no construtor e
 * todos os buffers são alocados uma vez e reaproveitados entre buscas, com um
 * carimbo de geração que dispensa limpá-los. Uma instância por mapa/andar.
 */
export class GridPathfinder {
  readonly width: number;
  readonly height: number;
  private readonly walkable: Uint8Array;
  private readonly gScore: Float64Array;
  private readonly parent: Int32Array;
  private readonly visited: Uint32Array; // geração em que a célula foi aberta
  private readonly closed: Uint32Array; // geração em que a célula foi fechada
  private readonly heap: Int32Array;
  private readonly fScore: Float64Array;
  private generation = 0;

  constructor(grid: WalkableGrid) {
    this.width = grid.width;
    this.height = grid.height;
    const size = this.width * this.height;
    this.walkable = new Uint8Array(size);
    for (let z = 0; z < this.height; z++) {
      for (let x = 0; x < this.width; x++) this.walkable[z * this.width + x] = grid.isWalkable(x, z) ? 1 : 0;
    }
    this.gScore = new Float64Array(size);
    this.fScore = new Float64Array(size);
    this.parent = new Int32Array(size);
    this.visited = new Uint32Array(size);
    this.closed = new Uint32Array(size);
    // Cada célula entra no heap no máximo uma vez por vizinho que a melhora: 8·size basta.
    this.heap = new Int32Array(size * 8 + 1);
  }

  isWalkable(x: number, z: number): boolean {
    return x >= 0 && z >= 0 && x < this.width && z < this.height && this.walkable[z * this.width + x] === 1;
  }

  /**
   * Caminho de `start` até `goal`, incluindo ambos; null se inalcançável
   * ou se uma das pontas não for caminhável.
   */
  findPath(start: GridCell, goal: GridCell): GridCell[] | null {
    if (!this.isWalkable(start.x, start.z) || !this.isWalkable(goal.x, goal.z)) return null;
    const w = this.width;
    const startIndex = start.z * w + start.x;
    const goalIndex = goal.z * w + goal.x;
    if (startIndex === goalIndex) return [{ x: start.x, z: start.z }];

    const gen = ++this.generation;
    let heapSize = 0;
    const push = (index: number) => {
      // Heap binário de mínimo por fScore.
      let i = heapSize++;
      this.heap[i] = index;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (this.fScore[this.heap[p]] <= this.fScore[this.heap[i]]) break;
        [this.heap[p], this.heap[i]] = [this.heap[i], this.heap[p]];
        i = p;
      }
    };
    const pop = () => {
      const top = this.heap[0];
      this.heap[0] = this.heap[--heapSize];
      let i = 0;
      for (;;) {
        const l = i * 2 + 1;
        const r = l + 1;
        let m = i;
        if (l < heapSize && this.fScore[this.heap[l]] < this.fScore[this.heap[m]]) m = l;
        if (r < heapSize && this.fScore[this.heap[r]] < this.fScore[this.heap[m]]) m = r;
        if (m === i) break;
        [this.heap[m], this.heap[i]] = [this.heap[i], this.heap[m]];
        i = m;
      }
      return top;
    };
    // Heurística octil: admissível para 8 direções com custos 1 e √2.
    const heuristic = (x: number, z: number) => {
      const dx = Math.abs(x - goal.x);
      const dz = Math.abs(z - goal.z);
      return Math.max(dx, dz) + (SQRT2 - 1) * Math.min(dx, dz);
    };

    this.visited[startIndex] = gen;
    this.gScore[startIndex] = 0;
    this.parent[startIndex] = -1;
    this.fScore[startIndex] = heuristic(start.x, start.z);
    push(startIndex);

    while (heapSize > 0) {
      const current = pop();
      if (this.closed[current] === gen) continue; // entrada obsoleta do heap
      if (current === goalIndex) return this.reconstruct(goalIndex);
      this.closed[current] = gen;
      const cx = current % w;
      const cz = (current - cx) / w;
      for (const [dx, dz, cost] of NEIGHBORS) {
        const nx = cx + dx;
        const nz = cz + dz;
        if (!this.isWalkable(nx, nz)) continue;
        if (dx !== 0 && dz !== 0 && (!this.isWalkable(cx + dx, cz) || !this.isWalkable(cx, cz + dz))) continue;
        const next = nz * w + nx;
        if (this.closed[next] === gen) continue;
        const tentative = this.gScore[current] + cost;
        if (this.visited[next] === gen && tentative >= this.gScore[next]) continue;
        this.visited[next] = gen;
        this.gScore[next] = tentative;
        this.parent[next] = current;
        this.fScore[next] = tentative + heuristic(nx, nz);
        push(next);
      }
    }
    return null;
  }

  private reconstruct(goalIndex: number): GridCell[] {
    const path: GridCell[] = [];
    for (let index = goalIndex; index !== -1; index = this.parent[index]) {
      const x = index % this.width;
      path.push({ x, z: (index - x) / this.width });
    }
    return path.reverse();
  }
}
