import type { EnemyAIProfile } from "./ai/EnemyAIProfile.ts";
import { scaledMaxHp, scaledProfile } from "./ai/difficulty.ts";
import { Enemy } from "./Enemy.ts";
import type { EnemyTextures } from "./models/EnemyTextures.ts";
import { createZombieModel, ZOMBIE_HEIGHT } from "./models/createZombieModel.ts";

/** Cilindro de colisão do zumbi (base em y = 0). */
export const ZOMBIE_COLLIDER = { radius: 0.35, height: ZOMBIE_HEIGHT } as const;

/** Pontos ao derrotar um zumbi (valor provisório). */
export const ZOMBIE_POINTS = 25;

/** Perseguidor lento e resistente, de golpe forte e preparação longa. */
export const ZOMBIE_AI: EnemyAIProfile = {
  perceptionRadius: 8,
  loseRadius: 12,
  requiresLineOfSight: true,
  speed: 1.6,
  turnSpeed: 4,
  attackRange: 1.2,
  attackArc: Math.PI / 2,
  damage: 16,
  windup: 0.45,
  cooldown: 1.2,
  staggerDuration: 0.3,
  knockback: 0.5,
  blockedStagger: 0.9,
  blockedKnockback: 0.9,
};

/** Inimigo lento e resistente. Valores provisórios até o balanceamento (ARCHITECTURE §14). */
export class Zombie extends Enemy {
  /** `floor` escala HP, dano, velocidade e percepção (andar 1 = valores base). */
  constructor(id: string, textures?: EnemyTextures, floor = 1) {
    super(id, {
      kind: "zombie", points: ZOMBIE_POINTS, maxHp: scaledMaxHp(60, floor), collider: ZOMBIE_COLLIDER, ai: scaledProfile(ZOMBIE_AI, floor),
    }, createZombieModel(textures));
  }
}
