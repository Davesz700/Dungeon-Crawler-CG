import type { EnemyAIProfile } from "./ai/EnemyAIProfile.ts";
import { scaledMaxHp, scaledProfile } from "./ai/difficulty.ts";
import { Enemy } from "./Enemy.ts";
import type { EnemyTextures } from "./models/EnemyTextures.ts";
import { createSlimeModel } from "./models/createSlimeModel.ts";

/** Cilindro de colisão do slime (base em y = 0). */
export const SLIME_COLLIDER = { radius: 0.45, height: 0.7 } as const;

/** Pontos ao derrotar um slime (valor provisório). */
export const SLIME_POINTS = 10;

/** Ágil e frágil: percebe menos, anda mais rápido e golpeia com pouco dano. */
export const SLIME_AI: EnemyAIProfile = {
  perceptionRadius: 6,
  loseRadius: 12,
  requiresLineOfSight: true,
  speed: 2.2,
  turnSpeed: 6,
  attackRange: 0.9,
  attackArc: Math.PI / 2,
  damage: 10,
  windup: 0.35,
  cooldown: 1,
  staggerDuration: 0.45,
  knockback: 3.2,
  blockedStagger: 1.1,
  blockedKnockback: 1.6,
};

/** Inimigo fraco e baixo. Valores provisórios até o balanceamento (ARCHITECTURE §14). */
export class Slime extends Enemy {
  /** `floor` escala HP, dano, velocidade e percepção (andar 1 = valores base). */
  constructor(id: string, textures?: EnemyTextures, floor = 1) {
    super(id, {
      kind: "slime", points: SLIME_POINTS, maxHp: scaledMaxHp(30, floor), collider: SLIME_COLLIDER, ai: scaledProfile(SLIME_AI, floor),
    }, createSlimeModel(textures));
  }
}
