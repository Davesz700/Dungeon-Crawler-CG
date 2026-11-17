import type { EnemyAIProfile } from "./EnemyAIProfile.ts";

/**
 * Dificuldade por andar: cada andar além do primeiro soma uma fração ao valor base,
 * limitada por um teto. O andar 1 usa exatamente os valores base.
 * Valores provisórios de balanceamento (ARCHITECTURE §14), ajustáveis aqui.
 */
export const DIFFICULTY = {
  hp: { perFloor: 0.15, max: 2.5 },
  damage: { perFloor: 0.15, max: 2.5 },
  /** Velocidade: andar 6 = ×1,5; teto ×1,8 (slime ainda abaixo da caminhada do Player, 4 u/s). */
  speed: { perFloor: 0.1, max: 1.8 },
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

/**
 * Perfil de IA do andar: mais dano, percepção e **rapidez** — anda e gira mais rápido e ataca
 * com mais frequência (cooldown dividido pelo mesmo multiplicador). A preparação do golpe
 * (janela de reação do Player) não encurta.
 */
export function scaledProfile(base: EnemyAIProfile, floor: number): EnemyAIProfile {
  const perception = floorMultiplier(DIFFICULTY.perception, floor);
  const quickness = floorMultiplier(DIFFICULTY.speed, floor);
  return {
    ...base,
    damage: Math.round(base.damage * floorMultiplier(DIFFICULTY.damage, floor)),
    speed: base.speed * quickness,
    turnSpeed: base.turnSpeed * quickness,
    cooldown: base.cooldown / quickness,
    perceptionRadius: base.perceptionRadius * perception,
    loseRadius: base.loseRadius * perception,
  };
}
