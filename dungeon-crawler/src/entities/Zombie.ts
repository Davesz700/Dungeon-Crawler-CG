import { ENEMY_CATALOG, enemyStats } from "./catalog.ts";
import { Enemy } from "./Enemy.ts";
import type { EnemyTextures } from "./models/EnemyTextures.ts";
import { createZombieModel } from "./models/createZombieModel.ts";

const ZOMBIE = ENEMY_CATALOG.zombie;

/** Atalhos para a definição do catálogo (`catalog.ts` é a fonte dos valores). */
export const ZOMBIE_COLLIDER = ZOMBIE.collider;
export const ZOMBIE_POINTS = ZOMBIE.points;
export const ZOMBIE_AI = ZOMBIE.ai;

/** Inimigo lento e resistente; stats e IA vêm de `ENEMY_CATALOG.zombie`. */
export class Zombie extends Enemy {
  /** `floor` escala HP, dano, velocidade e percepção (andar 1 = valores base). */
  constructor(id: string, textures?: EnemyTextures, floor = 1) {
    super(id, enemyStats(ZOMBIE, floor), createZombieModel(textures));
  }
}
