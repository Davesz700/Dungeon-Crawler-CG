import type { Vector3 } from "three";
import type { AttackRequest, AttackResult, CombatSystem } from "../contracts/combat";
import type { AttackProfile } from "./PlayerClass";

/** Monta a requisição do contrato de Combat a partir do perfil da classe. */
export function buildAttackRequest(
  attackerId: string,
  profile: AttackProfile,
  origin: Vector3,
  direction: Vector3,
): AttackRequest {
  const base = { attackerId, origin: origin.clone(), direction: direction.clone(), damage: profile.damage };
  if (profile.kind === "melee") {
    return { ...base, kind: "melee", range: profile.range, arcRadians: profile.arcRadians };
  }
  return {
    ...base, kind: "projectile", speed: profile.speed, radius: profile.radius, maxDistance: profile.maxDistance,
  };
}

/** Cooldown e envio do ataque. O Player só solicita; acertos e dano são do Combat. */
export class PlayerAttack {
  private cooldown = 0;
  private readonly combat: CombatSystem | undefined;

  constructor(combat?: CombatSystem) {
    this.combat = combat;
  }

  get ready(): boolean {
    return this.cooldown <= 0;
  }

  update(deltaTime: number): void {
    this.cooldown = Math.max(0, this.cooldown - deltaTime);
  }

  reset(): void {
    this.cooldown = 0;
  }

  /** true se o ataque saiu. Sem Combat injetado (demo), o golpe é só visual. */
  perform(request: AttackRequest, cooldown: number, onAccepted?: (result: AttackResult) => void): boolean {
    const result = this.combat?.attack(request);
    const accepted = result?.accepted ?? !this.combat;
    if (accepted && result) onAccepted?.(result);
    if (accepted) this.cooldown = cooldown;
    return accepted;
  }
}
