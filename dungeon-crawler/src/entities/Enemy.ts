import type { Object3D, Vector3 } from "three";
import type { Collider, Damageable, DamageResult } from "../contracts/entity";
import type { Disposable, Updatable } from "../contracts/game";
import { type EnemyAIProfile, type EnemyPose, REST_POSE } from "./ai/EnemyAIProfile.ts";
import type { EnemyBody } from "./ai/EnemyBrain.ts";
import { disposeObject3D, type EnemyModel } from "./models/EnemyModel.ts";

export interface EnemyStats {
  readonly maxHp: number;
  readonly collider: Collider;
  readonly ai: EnemyAIProfile;
}

const HIT_FLASH_DURATION = 0.18;
const DEATH_DURATION = 0.5;

/**
 * Base dos inimigos: regras de HP/morte (Damageable) + modelo visual.
 * A posição da entidade é a posição de `model.root` (base do cilindro).
 * Decisões de movimento e ataque ficam no EnemyBrain, que controla esta classe
 * pela interface EnemyBody.
 */
export abstract class Enemy implements Damageable, EnemyBody, Updatable, Disposable {
  readonly id: string;
  readonly faction = "enemy" as const;
  readonly maxHp: number;
  readonly collider: Collider;
  readonly ai: EnemyAIProfile;
  private readonly model: EnemyModel;
  private currentHp: number;
  private time = 0;
  private flash = 0;
  private deathTime = 0;
  private pose: EnemyPose = REST_POSE;

  protected constructor(id: string, stats: EnemyStats, model: EnemyModel) {
    this.id = id;
    this.maxHp = stats.maxHp;
    this.collider = stats.collider;
    this.ai = stats.ai;
    this.currentHp = stats.maxHp;
    this.model = model;
    // Fase aleatória para inimigos do mesmo tipo não animarem em sincronia.
    this.time = Math.random() * 10;
    this.model.animate(this.time, this.pose);
  }

  get hp(): number {
    return this.currentHp;
  }

  get isAlive(): boolean {
    return this.currentHp > 0;
  }

  /** Animação de morte terminou; o gerenciador pode remover o inimigo. */
  get isRemovable(): boolean {
    return !this.isAlive && this.deathTime >= DEATH_DURATION;
  }

  get object3D(): Object3D {
    return this.model.root;
  }

  getPosition(): Vector3 {
    return this.model.root.position.clone();
  }

  /** Referência interna da posição, usada somente pelo EnemyBrain do próprio módulo. */
  get worldPosition(): Vector3 {
    return this.model.root.position;
  }

  get heading(): number {
    return this.model.root.rotation.y;
  }

  set heading(angle: number) {
    this.model.root.rotation.y = angle;
  }

  /** Pose definida pela IA no frame; o modelo a aplica em update(). */
  setPose(pose: EnemyPose): void {
    this.pose = pose;
  }

  setPosition(position: Vector3): void {
    this.model.root.position.copy(position);
  }

  /** O modelo olha para +Z; gira em Y para encarar o ponto no plano XZ. */
  faceTowards(point: Vector3): void {
    const root = this.model.root;
    root.rotation.y = Math.atan2(point.x - root.position.x, point.z - root.position.z);
  }

  takeDamage(amount: number): DamageResult {
    const requested = amount;
    if (!this.isAlive || !Number.isFinite(amount) || amount <= 0) {
      return { requested, applied: 0, remainingHp: this.currentHp, killed: false };
    }
    const applied = Math.min(amount, this.currentHp);
    this.currentHp -= applied;
    this.flash = HIT_FLASH_DURATION;
    return { requested, applied, remainingHp: this.currentHp, killed: this.currentHp === 0 };
  }

  update(deltaTime: number): void {
    if (this.isAlive) {
      this.time += deltaTime;
      this.model.animate(this.time, this.pose);
    } else {
      // Morte provisória: encolhe e afunda até sumir.
      this.deathTime = Math.min(this.deathTime + deltaTime, DEATH_DURATION);
      const k = 1 - this.deathTime / DEATH_DURATION;
      this.model.root.scale.set(1 + (1 - k) * 0.3, k, 1 + (1 - k) * 0.3);
    }
    this.flash = Math.max(0, this.flash - deltaTime);
    this.model.setHitFlash(this.flash / HIT_FLASH_DURATION);
  }

  dispose(): void {
    disposeObject3D(this.model.root);
    this.model.root.removeFromParent();
  }
}
