import { Group, Mesh, MeshStandardMaterial, type BufferGeometry, type Texture } from "three";
import { loadTexture } from "../loadTexture.ts";

/** Recursos pertencem ao modelo; materiais/texturas podem ser compartilhados entre peças. */
export class ModelBuilder {
  readonly root = new Group();
  private readonly textures = new Map<string, Texture | null>();
  private readonly materials = new Map<string, MeshStandardMaterial>();

  material(color: string, roughness = 0.85, metalness = 0, texture?: string, repeatU = 1, repeatV = 1): MeshStandardMaterial {
    const key = `${texture}:${repeatU}:${repeatV}`;
    const materialKey = `${color}:${roughness}:${metalness}:${key}`;
    const existing = this.materials.get(materialKey);
    if (existing) return existing;
    if (texture && !this.textures.has(key)) this.textures.set(key, loadTexture(texture, repeatU, repeatV));
    const material = new MeshStandardMaterial({ color, roughness, metalness, map: texture ? this.textures.get(key) ?? null : null });
    this.materials.set(materialKey, material);
    return material;
  }

  group(name: string, parent = this.root, x = 0, y = 0, z = 0): Group {
    const group = new Group();
    group.name = name;
    group.position.set(x, y, z);
    parent.add(group);
    return group;
  }

  mesh(parent: Group, geometry: BufferGeometry, material: MeshStandardMaterial | MeshStandardMaterial[], x = 0, y = 0, z = 0): Mesh {
    const mesh = new Mesh(geometry, material);
    mesh.position.set(x, y, z);
    parent.add(mesh);
    return mesh;
  }
}

/** Evita descarte duplicado dos recursos compartilhados dentro de um modelo. */
export function disposeModel(root: Group): void {
  const geometries = new Set<BufferGeometry>();
  const materials = new Set<MeshStandardMaterial>();
  const textures = new Set<Texture>();
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    geometries.add(object.geometry);
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (material instanceof MeshStandardMaterial) {
        materials.add(material);
        if (material.map) textures.add(material.map);
      }
    }
  });
  for (const geometry of geometries) geometry.dispose();
  for (const material of materials) material.dispose();
  for (const texture of textures) texture.dispose();
  root.clear();
  root.removeFromParent();
}
