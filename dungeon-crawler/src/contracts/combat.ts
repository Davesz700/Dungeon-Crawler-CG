import type { Vector3 } from "three";
import type { Damageable } from "./entity";
import type { Disposable, Resettable, Updatable } from "./game";

export interface AttackBase {
  critical?: boolean;
  attackerId: string;
  origin: Vector3;
  direction: Vector3;
  damage: number;
}

export interface MeleeAttack extends AttackBase {
  kind: "melee";
  range: number;
  arcRadians: number;
}

export interface ProjectileAttack extends AttackBase {
  kind: "projectile";
  speed: number;
  radius: number;
  maxDistance: number;
}

export type AttackRequest = MeleeAttack | ProjectileAttack;

export interface HitResult {
  blocked?: boolean;
  critical?: boolean;
  targetId: string;
  damageDealt: number;
  killed: boolean;
}

export type AttackResult =
  | { accepted: false; reason: "invalid-request" | "attacker-unavailable"; }
  | { accepted: true; kind: "melee"; hits: HitResult[]; }
  | { accepted: true; kind: "projectile"; projectileId: string; };

export interface CombatSystem extends Updatable, Resettable, Disposable {
  /**
   * Valida números/direção e normaliza a direção sem modificar a requisição.
   * Atacante vivo deve estar registrado. Nunca acerta a si próprio ou sua facção.
   * Melee resolve todos os adversários no arco/alcance imediatamente.
   * Projétil retorna ID; update faz sweep e encerra no primeiro impacto.
   * O sistema invoca takeDamage e publica eventos com cópias das posições.
   */
  attack(request: AttackRequest): AttackResult;
  /** Registra também atacantes; apenas um jogador humano por partida. */
  registerTarget(target: Damageable): void;
  unregisterTarget(id: string): void;
  /** Limpa projéteis e registros, que devem ser refeitos para o novo andar. */
  reset(): void;
}
