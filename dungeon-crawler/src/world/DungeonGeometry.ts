import {
  BoxGeometry, Color, DoubleSide, Group, InstancedMesh, Matrix4, Mesh, MeshStandardMaterial, PlaneGeometry, RingGeometry,
} from "three";
import type { BufferGeometry, Material } from "three";
import type { DungeonLayout } from "./decodeGenome.ts";
import { applyPlanarWorldUVs } from "./worldUVs.ts";
import type { WorldTextureLibrary } from "./WorldTextures.ts";

export interface BuiltLevel {
  readonly group: Group;
  dispose(): void;
}


/** Constrói a geometria do andar. Não conhece renderer, loop nem câmera. */
export function buildDungeonGeometry(
  layout: DungeonLayout,
  wallHeight: number,
  textures: WorldTextureLibrary,
  seed: number,
): BuiltLevel {
  const tint = new Color().setHSL((seed%360)/360,0.8,0.65)
  const group = new Group();
  group.name = "dungeon-level";
  const totalWidth = layout.width * layout.cellSize;
  const totalHeight = layout.height * layout.cellSize;

  const floorGeometry = applyPlanarWorldUVs(new PlaneGeometry(totalWidth, totalHeight), 0.5);
  const floorMaterial = new MeshStandardMaterial({
    color:tint,
    map: textures.color("floor"),
    bumpMap: textures.height("floor"),
    bumpScale: 0.06,
    roughness: 0.95,
    metalness: 0.05,  
  });
  const floor = new Mesh(floorGeometry, floorMaterial);
  floor.name = "floor";
  floor.rotation.x = -Math.PI / 2;
  floor.position.set(totalWidth / 2, 0, totalHeight / 2);
  group.add(floor);

  const wallPositions: { x: number; z: number }[] = [];
  for (let z = 0; z < layout.height; z++) {
    for (let x = 0; x < layout.width; x++) {
      const index = z * layout.width + x;
      if (layout.cells[index] !== 1) wallPositions.push({ x, z });
    }
  }

  if (wallPositions.length > 0) {
    const wallGeometry = applyPlanarWorldUVs(
      new BoxGeometry(layout.cellSize, wallHeight, layout.cellSize),
      0.5,
    );
    const wallMaterial = new MeshStandardMaterial({
      color:tint,
      map: textures.color("wall"),
      bumpMap: textures.height("wall"),
      bumpScale: 0.09,
      roughness: 0.95,
      metalness: 0.04,
    });
    const walls = new InstancedMesh(wallGeometry, wallMaterial, wallPositions.length);
    walls.name = "walls";
    const matrix = new Matrix4();
    wallPositions.forEach((cell, index) => {
      matrix.makeTranslation(
        (cell.x + 0.5) * layout.cellSize,
        wallHeight / 2,
        (cell.z + 0.5) * layout.cellSize,
      );
      walls.setMatrixAt(index, matrix);
    });
    walls.instanceMatrix.needsUpdate = true;
    group.add(walls);
  }

  const markerGeometry = new RingGeometry(layout.cellSize * 0.22, layout.cellSize * 0.4, 40);
  const markerMaterial = new MeshStandardMaterial({
    color: new Color("#e3ad63"),
    emissive: new Color("#e3ad63"),
    emissiveIntensity: 1.4,
    roughness: 0.4,
    side: DoubleSide,
  });
  const marker = new Mesh(markerGeometry, markerMaterial);
  marker.name = "exit-marker";
  marker.rotation.x = -Math.PI / 2;
  marker.position.set(
    (layout.exit.x + 0.5) * layout.cellSize,
    0.04,
    (layout.exit.y + 0.5) * layout.cellSize,
  );
  group.add(marker);

  return {
    group,
    dispose: () => disposeGroup(group),
  };
}

function disposeGroup(group: Group): void {
  const materials = new Set<Material>();
  group.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const geometry: BufferGeometry = object.geometry;
    geometry.dispose();
    if (object instanceof InstancedMesh) object.dispose();
    const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of objectMaterials) materials.add(material);
  });
  for (const material of materials) material.dispose();
  group.clear();
  group.removeFromParent();
}
