import type { EnemyAIProfile } from "./ai/EnemyAIProfile.ts";
import { Enemy } from "./Enemy.ts";
import type { EnemyTextures } from "./models/EnemyTextures.ts";
import { createZombieModel, ZOMBIE_HEIGHT } from "./models/createZombieModel.ts";

/** Cilindro de colisão do zumbi (base em y = 0). */
export const ZOMBIE_COLLIDER = { radius: 0.35, height: ZOMBIE_HEIGHT } as const;

/** Perseguidor lento e resistente, de golpe forte e preparação longa. */
export const ZOMBIE_AI: EnemyAIProfile = {
  perceptionRadius: 8,
  loseRadius: 12,
  requiresLineOfSight: true,
  speed: 1.6,
  turnSpeed: 4,
  attackRange: 1.2,
  attackArc: Math.PI / 2,
  damage: 10,
  windup: 0.45,
  cooldown: 1.2,
};

/** Inimigo lento e resistente. Valores provisórios até o balanceamento (ARCHITECTURE §14). */
export class Zombie extends Enemy {
  constructor(id: string, textures?: EnemyTextures) {
    super(id, { maxHp: 60, collider: ZOMBIE_COLLIDER, ai: ZOMBIE_AI }, createZombieModel(textures));
  }
}
