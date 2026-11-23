import type { Vector3 } from "three";

export interface Entity {
  readonly id: string;

  /** Retorna uma cópia; não expõe o Vector3 interno. Posição na base do cilindro. */
  getPosition(): Vector3;
}

/** Cilindro vertical usado para ataques, sem bloquear outros personagens. */
export interface Collider {
  readonly radius: number;
  readonly height: number;
}

export type Faction = "player" | "enemy";

export interface DamageResult {
  blocked?: boolean;
  requested: number;
  applied: number;
  remainingHp: number;
  killed: boolean;
}

export interface Damageable extends Entity {
  readonly faction: Faction;
  readonly hp: number;
  readonly maxHp: number;
  readonly isAlive: boolean;
  readonly collider: Collider;

  takeDamage(amount: number): DamageResult;
}
