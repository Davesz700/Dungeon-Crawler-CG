import {
  BoxGeometry, Color, DirectionalLight, Group, HemisphereLight, InstancedMesh,
  Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, Vector3,
} from "three";
import type { WorldMap, WorldModule } from "../contracts/world";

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
export class DemoWorld implements WorldModule {
  private readonly root = new Group();
  private map: WorldMap | null = null;

  initialize(): void {
    this.generate();
  }

  generate(): void {
    this.reset();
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
    this.root.traverse((object) => {
      if (object instanceof Mesh) {
        object.geometry.dispose();
        const materials = Array.isArray(object.material) ? object.material : [object.material];
        for (const material of materials) material.dispose();
      }
      if (object instanceof InstancedMesh) object.dispose();
    });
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
