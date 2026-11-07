import {
  type BufferGeometry, Color, type ColorRepresentation, type Material, Mesh, MeshStandardMaterial, type Object3D,
} from "three";
import type { EnemyPose } from "../ai/EnemyAIProfile.ts";
import type { EnemyTextureId, EnemyTextures } from "./EnemyTextures.ts";
import { applyWorldUVs } from "./uvMapping.ts";

/**
 * Representação visual de um inimigo. A origem de `root` fica na base do cilindro
 * de colisão (y = 0) e o modelo olha para +Z.
 */
export interface EnemyModel {
  readonly root: Object3D;
  /**
   * Pose procedural a partir do tempo acumulado, em segundos, e da pose pedida
   * pela IA: `gait` (0 parado … 1 andando) e `attack` (0 sem ataque, 0..1 preparação, 1 golpe).
   */
  animate(time: number, pose: EnemyPose): void;
  /** 0 = cor original, 1 = brilho máximo de dano. */
  setHitFlash(intensity: number): void;
}

const HIT_COLOR = new Color("#ff3b2f");

export interface TextureOptions {
  /** Cor que multiplica a textura (permite reaproveitar uma imagem em peças diferentes). */
  readonly tint: ColorRepresentation;
  /** Repetições da textura por unidade de mundo (ver uvMapping.ts). */
  readonly repeatsPerUnit: number;
  /** Intensidade do relevo a partir da própria imagem; 0 desliga. */
  readonly bumpScale?: number;
}

/**
 * Aplica a textura `id` ao material, se disponível; senão devolve o material intacto
 * (cores sólidas). Marca o material para que `prepareUVs` reescreva as UVs das peças.
 */
export function withTexture<M extends MeshStandardMaterial>(
  material: M, textures: EnemyTextures | undefined, id: EnemyTextureId, options: TextureOptions,
): M {
  const map = textures?.color(id) ?? null;
  if (!map) return material;
  material.map = map;
  // No xadrez de inspeção a tinta esconderia o padrão: cor neutra.
  material.color.set(textures?.uvChecker ? "#ffffff" : options.tint);
  const bump = options.bumpScale ? textures?.bump(id) ?? null : null;
  if (bump) {
    material.bumpMap = bump;
    material.bumpScale = options.bumpScale ?? 0;
  }
  material.userData.uvRepeatsPerUnit = options.repeatsPerUnit;
  return material;
}

/** Reescreve as UVs da geometria em escala de mundo quando o material é texturizado. */
export function prepareUVs(geometry: BufferGeometry, material: Material): BufferGeometry {
  const repeats = material.userData.uvRepeatsPerUnit;
  return typeof repeats === "number" ? applyWorldUVs(geometry, repeats) : geometry;
}

/** Guarda o emissive original de cada material para interpolar o brilho de dano. */
export function createHitFlash(root: Object3D): (intensity: number) => void {
  const entries: { material: MeshStandardMaterial; color: Color; intensity: number }[] = [];
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const material of materials) {
      if (material instanceof MeshStandardMaterial && !entries.some((e) => e.material === material)) {
        entries.push({ material, color: material.emissive.clone(), intensity: material.emissiveIntensity });
      }
    }
  });
  return (intensity) => {
    const k = Math.min(Math.max(intensity, 0), 1);
    for (const { material, color, intensity: base } of entries) {
      material.emissive.copy(color).lerp(HIT_COLOR, k);
      material.emissiveIntensity = base + (1.5 - base) * k;
    }
  };
}

/** Libera geometrias e materiais de toda a hierarquia, sem duplicar chamadas. */
export function disposeObject3D(root: Object3D): void {
  const disposed = new Set<{ dispose(): void }>();
  root.traverse((object) => {
    if (!(object instanceof Mesh)) return;
    const materials = Array.isArray(object.material) ? object.material : [object.material];
    for (const resource of [object.geometry, ...materials]) {
      if (!disposed.has(resource)) {
        disposed.add(resource);
        resource.dispose();
      }
    }
  });
}
