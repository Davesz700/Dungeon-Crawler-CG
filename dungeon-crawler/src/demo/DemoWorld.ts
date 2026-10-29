import {
  BoxGeometry, Color, DirectionalLight, Group, HemisphereLight, InstancedMesh,
  Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3,
  BoxGeometry, Color, DirectionalLight, Group, HemisphereLight,
  Mesh, MeshStandardMaterial, PlaneGeometry, PointLight, Vector3,
} from "three";
import type { WorldHit, WorldMap, WorldModule } from "../contracts/world";

const CELL_SIZE = 2;
const WALL_HEIGHT = 3;
// Sala fixa de teste: '#' = parede, '.' = livre. Linha = z, coluna = x.
const LAYOUT = [
  "##########",
  "#........#",
  "#..#..#..#",
  "#........#",
  "#...##...#",
  "#...##...#",
  "#........#",
  "#..#..#..#",
  "#........#",
  "##########",
];
const SIZE = LAYOUT.length;

function isWall(x: number, z: number): boolean {
  if (x < 0 || z < 0 || x >= SIZE || z >= SIZE) return true;
  return LAYOUT[z][x] === "#";
}

/** Círculo no plano XZ contra as células de parede (fora da grade conta como parede). */
function canOccupy(position: Vector3, radius: number): boolean {
  const minX = Math.floor((position.x - radius) / CELL_SIZE);
  const maxX = Math.floor((position.x + radius) / CELL_SIZE);
  const minZ = Math.floor((position.z - radius) / CELL_SIZE);
  const maxZ = Math.floor((position.z + radius) / CELL_SIZE);
  for (let z = minZ; z <= maxZ; z++) {
    for (let x = minX; x <= maxX; x++) {
      if (!isWall(x, z)) continue;
      const nearX = Math.min(Math.max(position.x, x * CELL_SIZE), (x + 1) * CELL_SIZE);
      const nearZ = Math.min(Math.max(position.z, z * CELL_SIZE), (z + 1) * CELL_SIZE);
      if ((position.x - nearX) ** 2 + (position.z - nearZ) ** 2 < radius * radius) return false;
    }
  }
  return true;
}

/** Stub visual fixo com paredes simples. Não implementa geração procedural nem sweep de projéteis. */
const WALL_HEIGHT = 2.5;

/**
 * Layout fixo (linhas = Z, colunas = X): `#` parede, `o` obstáculo baixo, `.` chão.
 * Spawn em (5, 7) e saída em (5, 2).
 */
const LAYOUT = [
  "##########",
  "#........#",
  "#........#",
  "#.oo..oo.#",
  "#........#",
  "#..#..#..#",
  "#........#",
  "#........#",
  "#........#",
  "##########",
];

/**
 * Stub visual fixo, com paredes e obstáculos em grade. Não implementa geração procedural.
 * As consultas de colisão são aproximações simples para demonstração; a versão real pertence ao World.
 */
export class DemoWorld implements WorldModule {
  private readonly root = new Group();
  private map: WorldMap | null = null;

  initialize(): void {
    this.generate();
  }

  generate(): void {
    this.reset();
    const size = LAYOUT.length;
    const extent = size * CELL_SIZE;
    const floor = new Mesh(
      new PlaneGeometry(SIZE * CELL_SIZE, SIZE * CELL_SIZE),
      new MeshStandardMaterial({ color: new Color("#34433c"), roughness: 0.9 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(10, 0, 10);
    const sun = new DirectionalLight(0xffffff, 3);
    sun.position.set(6, 12, 8);
    this.root.add(floor, this.buildWalls(), new HemisphereLight(0xcadfff, 0x283327, 2), sun);
    this.map = {
      width: SIZE,
      height: SIZE,
      cellSize: CELL_SIZE,
      isWalkable: (x, z) => Number.isInteger(x) && Number.isInteger(z) && !isWall(x, z),
      canOccupy,
      sweepSphere: () => null,
      getSpawnPoint: () => new Vector3(10, 0, 15),
      getExitPoint: () => new Vector3(10, 0, 5),
      new PlaneGeometry(extent, extent),
      new MeshStandardMaterial({ color: new Color("#34433c"), roughness: 0.9 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(extent / 2, 0, extent / 2);

    // Uma geometria/material por tipo, compartilhados entre as células.
    const wallGeometry = new BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE);
    const wallMaterial = new MeshStandardMaterial({ color: new Color("#5b5f66"), roughness: 0.95 });
    const crateGeometry = new BoxGeometry(CELL_SIZE * 0.8, 0.9, CELL_SIZE * 0.8);
    const crateMaterial = new MeshStandardMaterial({ color: new Color("#8a6236"), roughness: 0.8 });
    const blocks: Mesh[] = [];
    LAYOUT.forEach((row, z) => [...row].forEach((cell, x) => {
      const center = (index: number) => (index + 0.5) * CELL_SIZE;
      if (cell === "#") {
        const wall = new Mesh(wallGeometry, wallMaterial);
        wall.position.set(center(x), WALL_HEIGHT / 2, center(z));
        blocks.push(wall);
      } else if (cell === "o") {
        const crate = new Mesh(crateGeometry, crateMaterial);
        crate.position.set(center(x), 0.45, center(z));
        crate.rotation.y = (x * 0.37 + z * 0.11) % 0.4;
        blocks.push(crate);
      }
    }));

    const exitMarker = new Mesh(
      new PlaneGeometry(CELL_SIZE * 0.8, CELL_SIZE * 0.8),
      new MeshStandardMaterial({ color: new Color("#e3ad63"), emissive: new Color("#e3ad63"), emissiveIntensity: 0.6 }),
    );
    exitMarker.rotation.x = -Math.PI / 2;
    exitMarker.position.set(11, 0.01, 5);

    const sun = new DirectionalLight(0xffffff, 2.5);
    sun.position.set(6, 14, 8);
    const torch = new PointLight(0xffb066, 25, 14);
    torch.position.set(10, 2.2, 10);
    this.root.add(floor, exitMarker, ...blocks, new HemisphereLight(0xcadfff, 0x283327, 1.6), sun, torch);

    const blocked = (x: number, z: number) => x < 0 || z < 0 || x >= size || z >= size || LAYOUT[z][x] !== ".";
    const canOccupy = (position: Vector3, radius: number): boolean => {
      const minX = Math.floor((position.x - radius) / CELL_SIZE);
      const maxX = Math.floor((position.x + radius) / CELL_SIZE);
      const minZ = Math.floor((position.z - radius) / CELL_SIZE);
      const maxZ = Math.floor((position.z + radius) / CELL_SIZE);
      for (let x = minX; x <= maxX; x++) {
        for (let z = minZ; z <= maxZ; z++) {
          if (!blocked(x, z)) continue;
          // Distância do centro do círculo ao quadrado da célula, no plano XZ.
          const dx = Math.max(x * CELL_SIZE - position.x, 0, position.x - (x + 1) * CELL_SIZE);
          const dz = Math.max(z * CELL_SIZE - position.z, 0, position.z - (z + 1) * CELL_SIZE);
          if (dx * dx + dz * dz < radius * radius) return false;
        }
      }
      return true;
    };
    // Amostragem ao longo do segmento: suficiente para o stub, sem precisão de World real.
    const sweepSphere = (from: Vector3, to: Vector3, radius: number): WorldHit | null => {
      const length = from.distanceTo(to);
      const step = Math.max(0.05, radius * 0.5);
      for (let distance = 0; distance <= length + step; distance += step) {
        const position = from.clone().lerp(to, length === 0 ? 0 : Math.min(distance / length, 1));
        if (!canOccupy(position, radius)) return { position, distance: Math.min(distance, length) };
      }
      return null;
    };

    this.map = {
      width: size,
      height: size,
      cellSize: CELL_SIZE,
      isWalkable: (x, z) => Number.isInteger(x) && Number.isInteger(z) && !blocked(x, z),
      canOccupy,
      sweepSphere,
      getSpawnPoint: () => new Vector3(11, 0, 15),
      getExitPoint: () => new Vector3(11, 0, 5),
    };
  }

  getMap(): WorldMap {
    if (!this.map) throw new Error("DemoWorld precisa de generate() antes de getMap().");
    return this.map;
  }

  getRoot(): Group {
    return this.root;
  }

  reset(): void {
    const disposed = new Set<{ dispose(): void }>();
    this.root.traverse((object) => {
      if (object instanceof Mesh) {
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const resource of [object.geometry, ...materials]) disposed.add(resource);
      }
      if (object instanceof InstancedMesh) object.dispose();
    });
    for (const resource of disposed) resource.dispose();
    this.root.clear();
    this.map = null;
  }

  dispose(): void {
    this.reset();
    this.root.removeFromParent();
  }

  /** Uma única malha instanciada para todas as paredes (1 geometria, 1 material). */
  private buildWalls(): InstancedMesh {
    const cells: [number, number][] = [];
    for (let z = 0; z < SIZE; z++) for (let x = 0; x < SIZE; x++) if (isWall(x, z)) cells.push([x, z]);
    const walls = new InstancedMesh(
      new BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE),
      new MeshStandardMaterial({ color: new Color("#6d6458"), roughness: 0.85 }),
      cells.length,
    );
    const matrix = new Matrix4();
    cells.forEach(([x, z], index) => {
      matrix.makeTranslation((x + 0.5) * CELL_SIZE, WALL_HEIGHT / 2, (z + 0.5) * CELL_SIZE);
      walls.setMatrixAt(index, matrix);
    });
    return walls;
  }
}
