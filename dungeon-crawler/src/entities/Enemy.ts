import type { Object3D, Vector3 } from "three";
import type { EnemyKind } from "../contracts/entities";
import type { Collider, Damageable, DamageResult } from "../contracts/entity";
import type { Disposable, Updatable } from "../contracts/game";
import { type EnemyAIProfile, type EnemyPose, REST_POSE } from "./ai/EnemyAIProfile.ts";
import type { EnemyBody } from "./ai/EnemyBrain.ts";
import { disposeObject3D, type EnemyModel } from "./models/EnemyModel.ts";

export interface EnemyStats {
  readonly kind: EnemyKind;
  /** Pontos ao ser derrotado (publicados em enemy:defeated). */
  readonly points: number;
  readonly maxHp: number;
  readonly collider: Collider;
  readonly ai: EnemyAIProfile;
}

const HIT_FLASH_DURATION = 0.18;
/** Crítico: brilho dourado que dura quase o dobro do golpe comum. */
export const CRITICAL_FLASH_DURATION = 0.32;
/** Duração da animação de morte (queda/derretimento) antes da remoção; o teste de combate real exige ≤ 0,7 s. */
export const DEATH_DURATION = 0.65;
/** Velocidade da suavização dos canais de ataque (1/s): ~0,1 s para trocar de pose. */
const ATTACK_BLEND_RATE = 14;
/** O recuo do golpe some em ~0,3 s. */
const HURT_DECAY = 1 / 0.3;
const TWO_PI = Math.PI * 2;

/** Aproxima `current` de `target` de forma exponencial e independente do FPS. */
function approach(current: number, target: number, rate: number, deltaTime: number): number {
  return current + (target - current) * (1 - Math.exp(-rate * deltaTime));
}

/**
 * Base dos inimigos: regras de HP/morte (Damageable) + modelo visual.
 * A posição da entidade é a posição de `model.root` (base do cilindro).
 * Decisões de movimento e ataque ficam no EnemyBrain, que controla esta classe
 * pela interface EnemyBody.
 *
 * Animação: o Enemy transforma a pose pedida pela IA em um estado contínuo para o modelo:
 * - **passada** avança com a distância realmente percorrida (sem pés deslizando e sem
 *   saltos de fase quando a velocidade muda);
 * - **preparação/golpe** são suavizados, sem poses "teleportando";
 * - **recuo** ao levar dano e **morte** própria de cada modelo, em vez de congelar a última pose.
 */
export abstract class Enemy implements Damageable, EnemyBody, Updatable, Disposable {
  readonly id: string;
  readonly faction = "enemy" as const;
  readonly kind: EnemyKind;
  readonly points: number;
  readonly maxHp: number;
  readonly collider: Collider;
  readonly ai: EnemyAIProfile;
  private readonly model: EnemyModel;
  private currentHp: number;
  private flash = 0;
  private flashDuration = HIT_FLASH_DURATION;
  private criticalFlash = false;
  private deathTime = 0;
  private pose: EnemyPose = REST_POSE;
  private emergeTotal = 0;
  private emergeLeft = 0;
  // Estado de animação (mutável e reaproveitado a cada frame).
  private readonly animation = { time: 0, stride: 0, gait: 0, windup: 0, strike: 0, hurt: 0, death: 0 };
  private lastX = 0;
  private lastZ = 0;

  protected constructor(id: string, stats: EnemyStats, model: EnemyModel) {
    this.id = id;
    this.kind = stats.kind;
    this.points = stats.points;
    this.maxHp = stats.maxHp;
    this.collider = stats.collider;
    this.ai = stats.ai;
    this.currentHp = stats.maxHp;
    this.model = model;
    // Fases aleatórias para inimigos do mesmo tipo não animarem em sincronia.
    this.animation.time = Math.random() * 10;
    this.animation.stride = Math.random() * TWO_PI;
    this.model.animate(this.animation);
  }

  get hp(): number {
    return this.currentHp;
  }

  get isAlive(): boolean {
    return this.currentHp > 0;
  }

  /** Surgindo do chão (reforço): a IA ainda não age. */
  get isEmerging(): boolean {
    return this.emergeLeft > 0;
  }

  /** Começa a animação de surgimento: o corpo cresce a partir do chão em `duration` segundos. */
  emerge(duration: number): void {
    if (!(duration > 0)) return;
    this.emergeTotal = duration;
    this.emergeLeft = duration;
    this.model.root.scale.set(1, 0.01, 1);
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

  /** Pose definida pela IA no frame; o modelo a aplica, suavizada, em update(). */
  setPose(pose: EnemyPose): void {
    this.pose = pose;
  }

  /** Teleporte (spawn): não conta como passos dados. */
  setPosition(position: Vector3): void {
    this.model.root.position.copy(position);
    this.lastX = position.x;
    this.lastZ = position.z;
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
    this.flash = this.flashDuration = HIT_FLASH_DURATION;
    this.criticalFlash = false;
    this.animation.hurt = 1;
    return { requested, applied, remainingHp: this.currentHp, killed: this.currentHp === 0 };
  }

  /**
   * O dano recém-recebido foi crítico (avisado pelo gerenciador via combat:hit):
   * troca o brilho de dano pelo dourado, mais longo. Sem dano recente, não faz nada.
   */
  markCriticalHit(): void {
    if (this.flash <= 0) return;
    this.flash = this.flashDuration = CRITICAL_FLASH_DURATION;
    this.criticalFlash = true;
  }

  update(deltaTime: number): void {
    const state = this.animation;
    const root = this.model.root;
    state.time += deltaTime;
    state.hurt = Math.max(0, state.hurt - HURT_DECAY * deltaTime);
    if (this.isAlive) {
      // Passada pela distância percorrida neste frame (o EnemyBrain move root.position).
      const moved = Math.hypot(root.position.x - this.lastX, root.position.z - this.lastZ);
      state.stride = (state.stride + (moved / this.model.strideLength) * TWO_PI) % (TWO_PI * 1000);
      state.gait = this.pose.gait;
      state.windup = approach(state.windup, this.pose.windup, ATTACK_BLEND_RATE, deltaTime);
      state.strike = approach(state.strike, this.pose.strike, ATTACK_BLEND_RATE, deltaTime);
      if (this.emergeLeft > 0) {
        this.emergeLeft = Math.max(0, this.emergeLeft - deltaTime);
        const k = 1 - this.emergeLeft / this.emergeTotal;
        // Sobe do chão de forma suave (smoothstep) com leve ultrapassagem perto do fim.
        const eased = k * k * (3 - 2 * k) + 0.12 * Math.sin(Math.PI * k) * k * k;
        root.scale.set(1, Math.max(0.01, eased), 1);
      }
    } else {
      // Morte: o modelo cai/derrete a partir da pose atual; a IA já não pede poses.
      this.deathTime = Math.min(this.deathTime + deltaTime, DEATH_DURATION);
      state.death = this.deathTime / DEATH_DURATION;
      state.gait = approach(state.gait, 0, 10, deltaTime);
      state.windup = approach(state.windup, 0, 10, deltaTime);
      state.strike = approach(state.strike, 0, 10, deltaTime);
      if (this.emergeLeft > 0) {
        this.emergeLeft = 0;
        root.scale.set(1, 1, 1);
      }
    }
    this.lastX = root.position.x;
    this.lastZ = root.position.z;
    this.model.animate(state);
    this.flash = Math.max(0, this.flash - deltaTime);
    this.model.setHitFlash(this.flash / this.flashDuration, this.criticalFlash);
  }

  dispose(): void {
    disposeObject3D(this.model.root);
    this.model.root.removeFromParent();
  }
}
