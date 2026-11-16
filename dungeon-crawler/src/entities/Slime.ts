import type { EnemyAIProfile } from "./ai/EnemyAIProfile.ts";
import { Enemy } from "./Enemy.ts";
import type { EnemyTextures } from "./models/EnemyTextures.ts";
import { createSlimeModel } from "./models/createSlimeModel.ts";

/** Cilindro de colisão do slime (base em y = 0). */
export const SLIME_COLLIDER = { radius: 0.45, height: 0.7 } as const;

/** Ágil e frágil: percebe menos, anda mais rápido e golpeia com pouco dano. */
export const SLIME_AI: EnemyAIProfile = {
  perceptionRadius: 6,
  loseRadius: 12,
  requiresLineOfSight: true,
  speed: 2.2,
  turnSpeed: 6,
  attackRange: 0.9,
  attackArc: Math.PI / 2,
  damage: 6,
  windup: 0.35,
  cooldown: 1,
};

/** Inimigo fraco e baixo. Valores provisórios até o balanceamento (ARCHITECTURE §14). */
export class Slime extends Enemy {
  constructor(id: string, textures?: EnemyTextures) {
    super(id, { maxHp: 30, collider: SLIME_COLLIDER, ai: SLIME_AI }, createSlimeModel(textures));
  }
}
