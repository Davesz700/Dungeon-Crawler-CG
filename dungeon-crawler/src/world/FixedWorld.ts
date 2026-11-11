import {
  BoxGeometry, Color, DirectionalLight, Group, HemisphereLight,
  Mesh, MeshStandardMaterial, PlaneGeometry, PointLight, Vector3,
  type Light,
} from "three";
import type { WorldHit, WorldMap, WorldModule } from "../contracts/world";
import type { LightId, LightingControls, LightingState } from "../contracts/presentation";

const CELL_SIZE = 2;
const WALL_HEIGHT = 2.5;

/**
 * Layout fixo (linhas = Z, colunas = X): `#` parede, `o` obstáculo baixo, `.` chão.
 * Spawn em (5, 7) e saída em (5, 2).
 */
const LAYOUT = [
  "##########",
  "#...o....#",
  "#........#",
  "#.oo..oo.#",
  "#...o....#",
  "#..#..#..#",
  "#........#",
  "#........#",
  "#........#",
  "##########",
];

/**
 * World mínimo com sala fixa, paredes e obstáculos em grade. Não implementa geração procedural.
 * As consultas de colisão são aproximações simples para a sala fixa; geração procedural e colisões mais precisas ficam pendentes.
 */
export class FixedWorld implements WorldModule, LightingControls {
  private readonly root = new Group();
  private map: WorldMap | null = null;
  private lighting: Record<LightId, boolean> = { hemisphere: true, directional: true, point: true };
  private lights: Partial<Record<LightId, Light>> = {};

  getLightingState(): LightingState { return { ...this.lighting }; }

  setLightEnabled(id: LightId, enabled: boolean): void {
    this.lighting[id] = enabled;
    const light = this.lights[id];
    if (light) light.visible = enabled;
  }

  resetLighting(): void {
    for (const id of ["hemisphere", "directional", "point"] as const) this.setLightEnabled(id, true);
  }

  initialize(): void {
    this.generate();
  }

  generate(): void {
    this.reset();
    const size = LAYOUT.length;
    const extent = size * CELL_SIZE;
    const floor = new Mesh(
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
        crate.name = `crate-${x}-${z}`;
        crate.position.set(center(x), 0.45, center(z));
        crate.rotation.y = (x * 0.37 + z * 0.11) % 0.4;
        // Par de caixas idênticas, a distâncias diferentes do spawn, para a demonstração.
        if (x === 4 && (z === 1 || z === 4)) crate.rotation.y = 0;
        blocks.push(crate);
      }
    }));

    const exitMarker = new Mesh(
      new PlaneGeometry(CELL_SIZE * 0.8, CELL_SIZE * 0.8),
      new MeshStandardMaterial({ color: new Color("#e3ad63"), emissive: new Color("#e3ad63"), emissiveIntensity: 0.6 }),
    );
    exitMarker.rotation.x = -Math.PI / 2;
    exitMarker.position.set(11, 0.01, 5);

    const sun = new DirectionalLight(0xcadfff, 1.4);
    sun.position.set(6, 14, 8);
    const torch = new PointLight(0xffb066, 45, 18);
    torch.position.set(10, 2.2, 10);
    const hemisphere = new HemisphereLight(0xcadfff, 0x283327, 0.55);
    this.lights = { hemisphere, directional: sun, point: torch };
    for (const id of ["hemisphere", "directional", "point"] as const) {
      const light = this.lights[id];
      if (light) { light.name = `light-${id}`; light.visible = this.lighting[id]; }
    }
    this.root.add(floor, exitMarker, ...blocks, hemisphere, sun, torch);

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
    // Amostragem ao longo do segmento: aproximação inicial; não é uma solução contínua exata.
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
      exitRadius: CELL_SIZE * 0.4,
      isWalkable: (x, z) => Number.isInteger(x) && Number.isInteger(z) && !blocked(x, z),
      canOccupy,
      sweepSphere,
      getSpawnPoint: () => new Vector3(11, 0, 15),
      getExitPoint: () => new Vector3(11, 0, 5),
    };
  }

  getMap(): WorldMap {
    if (!this.map) throw new Error("FixedWorld precisa de generate() antes de getMap().");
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
    });
    for (const resource of disposed) resource.dispose();
    this.root.clear();
    this.lights = {};
    this.map = null;
  }

  dispose(): void {
    this.reset();
    this.root.removeFromParent();
  }
}
