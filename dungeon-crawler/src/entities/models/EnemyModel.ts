import {
  type BufferGeometry, Color, type ColorRepresentation, type Material, Mesh, MeshStandardMaterial, type Object3D,
} from "three";
import type { EnemyTextureId, EnemyTextures } from "./EnemyTextures.ts";
import { applyWorldUVs } from "./uvMapping.ts";

/**
 * Representação visual de um inimigo. A origem de `root` fica na base do cilindro
 * de colisão (y = 0) e o modelo olha para +Z.
 */
/**
 * Estado de animação montado pelo Enemy a cada frame. Todos os canais já chegam
 * suavizados e contínuos; o modelo só converte em rotações e escalas dos grupos internos.
 */
export interface AnimationState {
  /** Tempo acumulado, em segundos: respiração e movimentos parados. */
  readonly time: number;
  /** Fase da passada/pulo, em radianos. Avança com a distância percorrida, não com o tempo. */
  readonly stride: number;
  /** 0 parado … 1 andando. */
  readonly gait: number;
  /** 0..1: preparação do golpe. */
  readonly windup: number;
  /** 0..1: golpe e recuperação. */
  readonly strike: number;
  /** 0..1: recuo ao levar dano (decai rapidamente). */
  readonly hurt: number;
  /** 0 vivo … 1 fim da animação de morte. */
  readonly death: number;
}

export interface EnemyModel {
  readonly root: Object3D;
  /** Distância percorrida, em unidades de mundo, por ciclo completo de passada/pulo. */
  readonly strideLength: number;
  /** Aplica a pose. Altera só grupos internos, nunca `root.position` (que é da entidade). */
  animate(state: AnimationState): void;
  /** 0 = cor original, 1 = brilho máximo de dano. `critical` usa o brilho dourado, mais forte. */
  setHitFlash(intensity: number, critical?: boolean): void;
}

const HIT_COLOR = new Color("#ff3b2f");
const HIT_PEAK = 1.5;
/** Crítico: dourado e mais intenso, distinguível do vermelho do golpe comum. */
export const CRITICAL_HIT_COLOR = new Color("#ffd34d");
const CRITICAL_HIT_PEAK = 2.4;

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
export function createHitFlash(root: Object3D): (intensity: number, critical?: boolean) => void {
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
  return (intensity, critical = false) => {
    const k = Math.min(Math.max(intensity, 0), 1);
    const flashColor = critical ? CRITICAL_HIT_COLOR : HIT_COLOR;
    const peak = critical ? CRITICAL_HIT_PEAK : HIT_PEAK;
    for (const { material, color, intensity: base } of entries) {
      material.emissive.copy(color).lerp(flashColor, k);
      material.emissiveIntensity = base + (peak - base) * k;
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
