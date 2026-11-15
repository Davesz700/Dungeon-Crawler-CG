import {
  Box3, BoxGeometry, Color, DirectionalLight, Group, HemisphereLight, Matrix4,
  Mesh, MeshStandardMaterial, PlaneGeometry, PointLight, Ray, Vector3,
  type Light,
} from "three";
import type { WorldHit, WorldMap, WorldModule } from "../contracts/world";
import type { LightId, LightingControls, LightingState } from "../contracts/presentation";
import { WorldTextureLibrary, type WorldTextureOptions } from "./WorldTextures.ts";
import { applyPlanarWorldUVs } from "./worldUVs.ts";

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
 * Movimento usa a grade; projéteis e visão usam os volumes 3D dos objetos.
 * O sweep expande caixas pelo raio (conservador nas quinas), sem amostragem do trajeto.
 */
export class FixedWorld implements WorldModule, LightingControls {
  private readonly root = new Group();
  private map: WorldMap | null = null;
  private lighting: Record<LightId, boolean> = { hemisphere: true, directional: true, point: true };
  private lights: Partial<Record<LightId, Light>> = {};
  private readonly textures: WorldTextureLibrary;

  constructor(options: WorldTextureOptions = {}) {
    this.textures = new WorldTextureLibrary(options);
  }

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
      applyPlanarWorldUVs(new PlaneGeometry(extent, extent), 0.5),
      new MeshStandardMaterial({ map: this.textures.color("floor"), bumpMap: this.textures.height("floor"), bumpScale: 0.06, roughness: 0.95 }),
    );
    floor.name = "dungeon-floor";
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(extent / 2, 0, extent / 2);

    // Uma geometria/material por tipo, compartilhados entre as células.
    const wallGeometry = applyPlanarWorldUVs(new BoxGeometry(CELL_SIZE, WALL_HEIGHT, CELL_SIZE), 0.5);
    const wallMaterial = new MeshStandardMaterial({ map: this.textures.color("wall"), bumpMap: this.textures.height("wall"), bumpScale: 0.09, roughness: 0.95 });
    const crateGeometry = applyPlanarWorldUVs(new BoxGeometry(CELL_SIZE * 0.8, 0.9, CELL_SIZE * 0.8), 1);
    const crateMaterial = new MeshStandardMaterial({ map: this.textures.color("wood"), bumpMap: this.textures.height("wood"), bumpScale: 0.035, roughness: 0.85 });
    const blocks: Mesh[] = [];
    LAYOUT.forEach((row, z) => [...row].forEach((cell, x) => {
      const center = (index: number) => (index + 0.5) * CELL_SIZE;
      if (cell === "#") {
        const wall = new Mesh(wallGeometry, wallMaterial);
        wall.name = `wall-${x}-${z}`;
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
    // Volumes locais preservam altura e rotação dos caixotes. Escala dos sólidos = 1.
    const solids: { bounds: Box3; inverse: Matrix4 }[] = [];
    for (const object of [floor, ...blocks]) {
      object.updateMatrixWorld(true);
      object.geometry.computeBoundingBox();
      const bounds = object.geometry.boundingBox;
      if (bounds) solids.push({ bounds: bounds.clone(), inverse: object.matrixWorld.clone().invert() });
    }
    const localFrom = new Vector3();
    const localTo = new Vector3();
    const direction = new Vector3();
    const intersection = new Vector3();
    const expanded = new Box3();
    const ray = new Ray();
    // Interseção contínua com caixas expandidas: não deixa frames longos atravessarem paredes.
    // A expansão é conservadora nas arestas; não equivale a um motor de física completo.
    const sweepSphere = (from: Vector3, to: Vector3, radius: number): WorldHit | null => {
      if (!Number.isFinite(radius) || radius < 0 ||
        ![from.x, from.y, from.z, to.x, to.y, to.z].every(Number.isFinite)) return null;
      const length = from.distanceTo(to);
      let closest = Infinity;
      for (const solid of solids) {
        localFrom.copy(from).applyMatrix4(solid.inverse);
        localTo.copy(to).applyMatrix4(solid.inverse);
        expanded.copy(solid.bounds).expandByScalar(radius);
        if (expanded.containsPoint(localFrom)) { closest = 0; break; }
        if (length === 0) continue;
        direction.subVectors(localTo, localFrom).normalize();
        ray.set(localFrom, direction);
        if (ray.intersectBox(expanded, intersection)) {
          const distance = localFrom.distanceTo(intersection);
          if (distance <= length && distance < closest) closest = distance;
        }
      }
      if (!Number.isFinite(closest)) return null;
      return { position: from.clone().lerp(to, length === 0 ? 0 : closest / length), distance: closest };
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
    this.textures.dispose();
    this.root.removeFromParent();
  }
}
