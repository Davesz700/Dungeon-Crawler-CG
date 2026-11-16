import type { EnemyAIProfile } from "./EnemyAIProfile.ts";

/**
 * Dificuldade por andar: cada andar além do primeiro soma uma fração ao valor base,
 * limitada por um teto. O andar 1 usa exatamente os valores base.
 * Valores provisórios de balanceamento (ARCHITECTURE §14), ajustáveis aqui.
 */
export const DIFFICULTY = {
  hp: { perFloor: 0.15, max: 2.5 },
  damage: { perFloor: 0.1, max: 2 },
  speed: { perFloor: 0.04, max: 1.3 },
  perception: { perFloor: 0.05, max: 1.4 },
} as const;

type Curve = { readonly perFloor: number; readonly max: number };

/** Multiplicador do andar: 1 no andar 1, crescendo linearmente até o teto. */
export function floorMultiplier(curve: Curve, floor: number): number {
  const safeFloor = Number.isSafeInteger(floor) && floor > 1 ? floor : 1;
  return Math.min(curve.max, 1 + curve.perFloor * (safeFloor - 1));
}

export function scaledMaxHp(baseHp: number, floor: number): number {
  return Math.round(baseHp * floorMultiplier(DIFFICULTY.hp, floor));
}

/** Perfil de IA do andar: mais dano, velocidade e percepção (desistência acompanha a percepção). */
export function scaledProfile(base: EnemyAIProfile, floor: number): EnemyAIProfile {
  const perception = floorMultiplier(DIFFICULTY.perception, floor);
  return {
    ...base,
    damage: Math.round(base.damage * floorMultiplier(DIFFICULTY.damage, floor)),
    speed: base.speed * floorMultiplier(DIFFICULTY.speed, floor),
    perceptionRadius: base.perceptionRadius * perception,
    loseRadius: base.loseRadius * perception,
  };
}
