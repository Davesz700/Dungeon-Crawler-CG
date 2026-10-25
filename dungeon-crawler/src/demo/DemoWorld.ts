import {
  BoxGeometry, Color, DirectionalLight, Group, HemisphereLight,
  Mesh, MeshStandardMaterial, PlaneGeometry, Vector3,
} from "three";
import type { WorldMap, WorldModule } from "../contracts/world";

/** Stub visual fixo. Não implementa geração procedural nem colisão com obstáculos. */
export class DemoWorld implements WorldModule {
  private readonly root = new Group();
  private map: WorldMap | null = null;

  initialize(): void {
    this.generate();
  }

  generate(): void {
    this.reset();
    const floor = new Mesh(
      new PlaneGeometry(20, 20),
      new MeshStandardMaterial({ color: new Color("#34433c"), roughness: 0.9 }),
    );
    floor.rotation.x = -Math.PI / 2;
    floor.position.set(10, 0, 10);
    const cube = new Mesh(
      new BoxGeometry(2, 2, 2),
      new MeshStandardMaterial({ color: new Color("#e3ad63"), roughness: 0.55 }),
    );
    cube.position.set(10, 1, 10);
    const sun = new DirectionalLight(0xffffff, 3);
    sun.position.set(6, 12, 8);
    this.root.add(floor, cube, new HemisphereLight(0xcadfff, 0x283327, 2), sun);
    this.map = {
      width: 10,
      height: 10,
      cellSize: 2,
      isWalkable: (x, z) => Number.isInteger(x) && Number.isInteger(z)
        && x >= 0 && x < 10 && z >= 0 && z < 10,
      canOccupy: () => true,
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
    });
    this.root.clear();
    this.map = null;
  }

  dispose(): void {
    this.reset();
    this.root.removeFromParent();
  }
}
