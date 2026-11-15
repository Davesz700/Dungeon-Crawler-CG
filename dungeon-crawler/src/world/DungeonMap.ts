import { Vector3 } from "three";
import type { WorldHit, WorldMap } from "../contracts/world.ts";
import type { DungeonLayout } from "./decodeGenome.ts";
import type { GridCell } from "./genome.ts";

const EPSILON = 1e-9;

function isFiniteVector(vector: Vector3): boolean {
  return Number.isFinite(vector.x) && Number.isFinite(vector.y) && Number.isFinite(vector.z);
}

interface SlabAxis {
  readonly origin: number;
  readonly direction: number;
  readonly min: number;
  readonly max: number;
}

function segmentAabbFactor(from: Vector3, delta: Vector3, min: Vector3, max: Vector3): number | null {
  const axes: readonly SlabAxis[] = [
    { origin: from.x, direction: delta.x, min: min.x, max: max.x },
    { origin: from.y, direction: delta.y, min: min.y, max: max.y },
    { origin: from.z, direction: delta.z, min: min.z, max: max.z },
  ];
  let near = 0;
  let far = 1;

  for (const axis of axes) {
    if (Math.abs(axis.direction) < EPSILON) {
      if (axis.origin < axis.min || axis.origin > axis.max) return null;
      continue;
    }
    let first = (axis.min - axis.origin) / axis.direction;
    let second = (axis.max - axis.origin) / axis.direction;
    if (first > second) {
      const swap = first;
      first = second;
      second = swap;
    }
    if (first > near) near = first;
    if (second < far) far = second;
    if (near > far) return null;
  }

  return near;
}

/** Mapa de uma dungeon já decodificada; não conhece o gerador genético. */
export class DungeonMap implements WorldMap {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  readonly exitRadius: number;

  private readonly cells: Uint8Array;
  private readonly blocked: Int32Array;
  private readonly wallHeight: number;
  private readonly spawnPoint: Vector3;
  private readonly exitPoint: Vector3;

  constructor(layout: DungeonLayout, wallHeight: number) {
    this.width = layout.width;
    this.height = layout.height;
    this.cellSize = layout.cellSize;
    // Mesmo raio externo do marcador desenhado em DungeonGeometry.
    this.exitRadius = layout.cellSize * 0.4;
    this.cells = layout.cells;
    this.wallHeight = wallHeight;
    this.spawnPoint = this.cellCenter(layout.spawn);
    this.exitPoint = this.cellCenter(layout.exit);

    const blocked: number[] = [];
    for (let index = 0; index < layout.cells.length; index++) {
      if (layout.cells[index] !== 1) blocked.push(index);
    }
    this.blocked = Int32Array.from(blocked);
  }

  isWalkable(x: number, z: number): boolean {
    if (!Number.isInteger(x) || !Number.isInteger(z)) return false;
    if (x < 0 || z < 0 || x >= this.width || z >= this.height) return false;
    return this.cells[z * this.width + x] === 1;
  }

  canOccupy(position: Vector3, radius: number): boolean {
    if (!isFiniteVector(position) || !Number.isFinite(radius) || radius < 0) return false;
    const totalWidth = this.width * this.cellSize;
    const totalHeight = this.height * this.cellSize;

    if (position.x - radius < 0 || position.x + radius > totalWidth) return false;
    if (position.z - radius < 0 || position.z + radius > totalHeight) return false;

    const cellX = Math.floor(position.x / this.cellSize);
    const cellZ = Math.floor(position.z / this.cellSize);
    if (radius <= EPSILON) return this.isWalkable(cellX, cellZ);

    const minCellX = Math.max(0, Math.floor((position.x - radius) / this.cellSize));
    const maxCellX = Math.min(this.width - 1, Math.floor((position.x + radius) / this.cellSize));
    const minCellZ = Math.max(0, Math.floor((position.z - radius) / this.cellSize));
    const maxCellZ = Math.min(this.height - 1, Math.floor((position.z + radius) / this.cellSize));

    for (let z = minCellZ; z <= maxCellZ; z++) {
      for (let x = minCellX; x <= maxCellX; x++) {
        if (this.isWalkable(x, z)) continue;
        const minX = x * this.cellSize;
        const maxX = minX + this.cellSize;
        const minZ = z * this.cellSize;
        const maxZ = minZ + this.cellSize;
        const closestX = Math.min(maxX, Math.max(minX, position.x));
        const closestZ = Math.min(maxZ, Math.max(minZ, position.z));
        const dx = position.x - closestX;
        const dz = position.z - closestZ;
        if (dx * dx + dz * dz < radius * radius - EPSILON) return false;
      }
    }

    return true;
  }

  sweepSphere(from: Vector3, to: Vector3, radius: number): WorldHit | null {
    if (!isFiniteVector(from) || !isFiniteVector(to) || !Number.isFinite(radius) || radius < 0) return null;
    const delta = to.clone().sub(from);
    const length = delta.length();
    if (length < EPSILON) {
      return this.overlapsWall(from, radius)
        ? { position: from.clone(), distance: 0 }
        : null;
    }

    let bestFactor = Number.POSITIVE_INFINITY;
    const expandedMin = new Vector3();
    const expandedMax = new Vector3();

    for (const index of this.blocked) {
      const x = index % this.width;
      const z = Math.floor(index / this.width);
      expandedMin.set(
        x * this.cellSize - radius,
        -radius,
        z * this.cellSize - radius,
      );
      expandedMax.set(
        (x + 1) * this.cellSize + radius,
        this.wallHeight + radius,
        (z + 1) * this.cellSize + radius,
      );
      const factor = segmentAabbFactor(from, delta, expandedMin, expandedMax);
      if (factor !== null && factor < bestFactor) bestFactor = factor;
    }

    if (!Number.isFinite(bestFactor)) return null;
    return {
      position: from.clone().addScaledVector(delta, bestFactor),
      distance: bestFactor * length,
    };
  }

  getSpawnPoint(): Vector3 {
    return this.spawnPoint.clone();
  }

  getExitPoint(): Vector3 {
    return this.exitPoint.clone();
  }

  private cellCenter(cell: GridCell): Vector3 {
    return new Vector3(
      (cell.x + 0.5) * this.cellSize,
      0,
      (cell.y + 0.5) * this.cellSize,
    );
  }

  private overlapsWall(position: Vector3, radius: number): boolean {
    if (radius <= EPSILON) {
      if (position.y < 0 || position.y > this.wallHeight) return false;
      return !this.isWalkable(
        Math.floor(position.x / this.cellSize),
        Math.floor(position.z / this.cellSize),
      );
    }
    for (const index of this.blocked) {
      const x = index % this.width;
      const z = Math.floor(index / this.width);
      const minX = x * this.cellSize;
      const maxX = minX + this.cellSize;
      const minZ = z * this.cellSize;
      const maxZ = minZ + this.cellSize;
      const closestX = Math.min(maxX, Math.max(minX, position.x));
      const closestY = Math.min(this.wallHeight, Math.max(0, position.y));
      const closestZ = Math.min(maxZ, Math.max(minZ, position.z));
      const dx = position.x - closestX;
      const dy = position.y - closestY;
      const dz = position.z - closestZ;
      if (dx * dx + dy * dy + dz * dz < radius * radius - EPSILON) return true;
    }
    return false;
  }
}
