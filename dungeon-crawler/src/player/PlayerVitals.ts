import type { DamageResult } from "../contracts/entity";
import type { ClassStats } from "./PlayerClass";

/** HP e recurso (stamina/mana). Só regras numéricas: sem eventos, DOM ou Three.js. */
export class PlayerVitals {
  private currentHp = 0;
  private hpLimit = 0;
  private currentResource = 0;
  private resourceLimit = 0;

  get hp(): number { return this.currentHp; }
  get maxHp(): number { return this.hpLimit; }
  get resource(): number { return this.currentResource; }
  get maxResource(): number { return this.resourceLimit; }
  get isAlive(): boolean { return this.currentHp > 0; }

  /** Restaura HP e recurso ao máximo da classe. */
  refill(stats: ClassStats): void {
    this.hpLimit = stats.maxHp;
    this.currentHp = stats.maxHp;
    this.resourceLimit = stats.maxResource;
    this.currentResource = stats.maxResource;
  }

  setLimits(hp: number, resource: number): void {
    this.hpLimit = hp; this.resourceLimit = resource;
    this.currentHp = Math.min(this.currentHp, hp); this.currentResource = Math.min(this.currentResource, resource);
  }
  restoreResource(amount: number): number {
    if (!this.isAlive || !Number.isFinite(amount) || amount <= 0) return 0;
    const applied = Math.min(amount, this.resourceLimit - this.currentResource);
    this.currentResource += applied; return applied;
  }

  /** reduction é a fração absorvida (escudo). Morto ou dano inválido não altera nada. */
  takeDamage(amount: number, reduction = 0): DamageResult {
    const requested = Number.isFinite(amount) ? Math.max(0, amount) : 0;
    if (!this.isAlive || requested === 0) {
      return { requested, applied: 0, remainingHp: this.currentHp, killed: false };
    }
    const absorbed = Math.min(1, Math.max(0, reduction));
    const applied = Math.min(this.currentHp, requested * (1 - absorbed));
    this.currentHp -= applied;
    return { requested, applied, remainingHp: this.currentHp, killed: this.currentHp <= 0 };
  }

  /** Cura até o máximo; morto ou valor inválido não altera nada. Retorna o HP restaurado. */
  heal(amount: number): number {
    if (!this.isAlive) return 0;
    const requested = Number.isFinite(amount) ? Math.max(0, amount) : 0;
    if (requested === 0) return 0;
    const applied = Math.min(this.hpLimit - this.currentHp, requested);
    this.currentHp += applied;
    return applied;
  }

  /** Gasta o recurso apenas se houver o suficiente. */
  spend(cost: number): boolean {
    if (this.currentResource < cost) return false;
    this.currentResource -= cost;
    return true;
  }

  drain(amount: number): void {
    this.currentResource = Math.max(0, this.currentResource - amount);
  }

  regenerate(amount: number): void {
    this.currentResource = Math.min(this.resourceLimit, this.currentResource + amount);
  }
}
