import { ENEMY_CATALOG, enemyStats } from "./catalog.ts";
import { Enemy } from "./Enemy.ts";
import type { EnemyTextures } from "./models/EnemyTextures.ts";
import { createSlimeModel } from "./models/createSlimeModel.ts";

const SLIME = ENEMY_CATALOG.slime;

/** Atalhos para a definição do catálogo (`catalog.ts` é a fonte dos valores). */
export const SLIME_COLLIDER = SLIME.collider;
export const SLIME_POINTS = SLIME.points;
export const SLIME_AI = SLIME.ai;

/** Inimigo fraco e baixo; stats e IA vêm de `ENEMY_CATALOG.slime`. */
export class Slime extends Enemy {
  /** `floor` escala HP, dano, velocidade e percepção (andar 1 = valores base). */
  constructor(id: string, textures?: EnemyTextures, floor = 1) {
    super(id, enemyStats(SLIME, floor), createSlimeModel(textures));
  }
}
