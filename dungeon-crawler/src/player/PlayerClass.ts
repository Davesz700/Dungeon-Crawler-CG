import type { PlayerClass } from "../contracts/game";

/** Corpo e câmera do jogador, em unidades de mundo. Posição = base do cilindro. */
export const PLAYER_BODY = {
  radius: 0.3,
  height: 1.8,
  eyeHeight: 1.6,
  walkSpeed: 4,
  sprintMultiplier: 1.6,
} as const;

export interface MeleeProfile {
  readonly kind: "melee";
  readonly damage: number;
  readonly range: number;
  readonly arcRadians: number;
  readonly cost: number;
  readonly cooldown: number;
}

export interface ProjectileProfile {
  readonly kind: "projectile";
  readonly damage: number;
  readonly speed: number;
  readonly radius: number;
  readonly maxDistance: number;
  readonly cost: number;
  readonly cooldown: number;
}

export type AttackProfile = MeleeProfile | ProjectileProfile;

export interface BlockProfile {
  /** Fração do dano absorvida enquanto o escudo está erguido (0..1). */
  readonly damageReduction: number;
  readonly costPerSecond: number;
}

export interface ClassStats {
  readonly maxHp: number;
  /** Stamina (Guerreiro) ou mana (Mago). */
  readonly maxResource: number;
  readonly resourceRegen: number;
  readonly equippedItem: string;
  readonly attack: AttackProfile;
  readonly block: BlockProfile | null;
}

/** Valores iniciais de balanceamento; ajustar aqui sem tocar na lógica. */
export const CLASS_STATS: Readonly<Record<PlayerClass, ClassStats>> = {
  warrior: {
    maxHp: 120,
    maxResource: 100,
    resourceRegen: 20,
    equippedItem: "Espada e escudo",
    attack: { kind: "melee", damage: 25, range: 2, arcRadians: Math.PI / 2, cost: 15, cooldown: 0.6 },
    block: { damageReduction: 0.6, costPerSecond: 15 },
  },
  mage: {
    maxHp: 80,
    maxResource: 100,
    resourceRegen: 5,
    equippedItem: "Cajado",
    attack: {
      kind: "projectile", damage: 30, speed: 15, radius: 0.25, maxDistance: 25, cost: 20, cooldown: 0.5,
    },
    block: null,
  },
};
