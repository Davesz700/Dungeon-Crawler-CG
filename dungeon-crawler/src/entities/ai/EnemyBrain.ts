import { Vector3 } from "three";
import type { CombatSystem } from "../../contracts/combat";
import type { Collider } from "../../contracts/entity";
import type { WorldMap } from "../../contracts/world";
import type { EnemyAIProfile, EnemyPose } from "./EnemyAIProfile.ts";
import type { GridCell, GridPathfinder } from "./GridPathfinder.ts";

export type EnemyAIState = "idle" | "chase" | "attack" | "dead";

/** O que o cérebro controla no inimigo. `Enemy` implementa; testes podem usar objetos simples. */
export interface EnemyBody {
  readonly id: string;
  readonly isAlive: boolean;
  readonly hp: number;
  readonly collider: Collider;
  readonly ai: EnemyAIProfile;
  /** Referência mutável da posição (base do cilindro), uso interno do módulo. */
  readonly worldPosition: Vector3;
  /** Rotação em Y; 0 = olhando para +Z. */
  heading: number;
  setPose(pose: EnemyPose): void;
}

/** Alvo lido uma vez por frame pelo gerenciador (cópias, nunca o estado interno do Player). */
export interface AITargetSnapshot {
  readonly id: string;
  readonly alive: boolean;
  readonly position: Vector3;
  readonly radius: number;
  readonly cell: GridCell;
}

/** Avisos do cérebro para o gerenciador (sons e feedback); não alteram regras. */
export type EnemySignal =
  | { readonly type: "windup" | "strike"; readonly entityId: string; }
  | { readonly type: "blocked"; readonly entityId: string; readonly targetId: string; };

/** Serviços do andar atual, compartilhados entre todos os inimigos. */
export interface AIContext {
  readonly map: WorldMap;
  readonly pathfinder: GridPathfinder;
  readonly combat?: CombatSystem;
  /** Opcional: recebe os avisos de preparação, golpe e golpe bloqueado. */
  readonly notify?: (signal: EnemySignal) => void;
  readonly target: AITargetSnapshot | null;
}

const REPATH_INTERVAL = 0.4; // recálculo periódico do caminho
const REPATH_MIN_INTERVAL = 0.15; // menor intervalo quando o alvo troca de célula
const SIGHT_INTERVAL = 0.25; // frequência da checagem de linha de visão
const WAYPOINT_EPSILON = 0.12;
const RECOVER_TIME = 0.25; // pausa após o golpe, antes de voltar a perseguir
const SIGHT_RADIUS = 0.05;
/** Golpe comum empurra metade do `knockback` do perfil; só o crítico empurra a distância cheia. */
export const NORMAL_HIT_KNOCKBACK_SCALE = 0.5;
const EYE_HEIGHT = 0.5;

/** Diferença angular normalizada para (−π, π]. */
function angleDelta(from: number, to: number): number {
  let delta = (to - from) % (Math.PI * 2);
  if (delta > Math.PI) delta -= Math.PI * 2;
  if (delta <= -Math.PI) delta += Math.PI * 2;
  return delta;
}

/**
 * Máquina de estados de um inimigo (ARCHITECTURE §18.3):
 *   idle → chase  ao perceber o Player (raio + linha de visão) ou ao levar dano;
 *   chase → attack quando o alvo está ao alcance e o cooldown terminou;
 *   attack → chase após preparação, golpe via CombatSystem e recuperação;
 *   chase/attack → idle se o alvo morrer ou sair do raio de desistência;
 *   qualquer → dead quando o HP chega a 0 (sem novos ataques ou movimento).
 *
 * Não cria timers nem loops: tudo avança em update(dt), chamado pelo EntitiesManager
 * somente em `playing`. Vetores de trabalho são reaproveitados.
 */
export class EnemyBrain {
  private readonly body: EnemyBody;
  private current: EnemyAIState = "idle";
  private cooldown = 0;
  private attackTime = 0;
  private struck = false;
  private recover = 0;
  private repathTimer: number;
  private sinceRepath = 0;
  private sightTimer: number;
  private lastHp: number;
  private lastTargetCell = -1;
  private path: Vector3[] = [];
  private pathIndex = 0;
  private gait = 0;
  private readonly pose = { gait: 0, windup: 0, strike: 0 };
  private staggerLeft = 0;
  private knockLeft = 0;
  private knockX = 0;
  private knockZ = 0;
  private knockSpeed = 0;
  private alertSignal = false;
  /** Algum golpe recebido desde o último update foi crítico (avisado pelo gerenciador). */
  private criticalPending = false;
  private readonly scratch = new Vector3();
  private readonly probe = new Vector3();

  /** `stagger` (0..1) espalha recálculos de inimigos diferentes entre frames. */
  constructor(body: EnemyBody, stagger = 0) {
    this.body = body;
    this.lastHp = body.hp;
    this.repathTimer = stagger * REPATH_INTERVAL;
    this.sightTimer = stagger * SIGHT_INTERVAL;
  }

  get state(): EnemyAIState {
    return this.current;
  }

  /** Atordoado por um golpe recebido: não anda nem ataca. */
  get staggered(): boolean {
    return this.staggerLeft > 0;
  }

  /**
   * true uma única vez depois que este inimigo acordou sozinho (viu o Player ou levou dano).
   * O gerenciador usa o sinal para alertar vizinhos; inimigos acordados por alerta não propagam.
   */
  consumeAlert(): boolean {
    const signal = this.alertSignal;
    this.alertSignal = false;
    return signal;
  }

  /** Alerta de um vizinho: acorda e persegue, sem repassar o alerta. */
  alert(): void {
    if (this.body.isAlive && this.current === "idle") this.enter("chase");
  }

  /**
   * O gerenciador avisa (via combat:hit) que o dano deste frame veio de um crítico:
   * o próximo empurrão usa a distância cheia do perfil. Consumido no próximo update.
   */
  markCriticalHit(): void {
    this.criticalPending = true;
  }

  /** Waypoints restantes (cópias), para depuração e testes. */
  get remainingPath(): Vector3[] {
    return this.path.slice(this.pathIndex).map((p) => p.clone());
  }

  update(deltaTime: number, context: AIContext): void {
    const body = this.body;
    if (!body.isAlive) {
      if (this.current !== "dead") this.enter("dead");
      this.pose.gait = 0;
      this.pose.windup = 0;
      this.pose.strike = 0;
      body.setPose(this.pose);
      return;
    }
    this.cooldown = Math.max(0, this.cooldown - deltaTime);
    this.repathTimer -= deltaTime;
    this.sightTimer -= deltaTime;
    this.sinceRepath += deltaTime;
    const damaged = body.hp < this.lastHp;
    this.lastHp = body.hp;
    const target = context.target;
    const critical = this.criticalPending;
    this.criticalPending = false;
    if (damaged) this.onDamaged(target, critical);

    let moving = false;
    if (!target || !target.alive) {
      if (this.current !== "idle") this.enter("idle");
    } else {
      const distance = this.horizontalDistance(target.position);
      if (this.current === "idle") {
        if (damaged || this.perceives(target, distance, context.map)) {
          this.enter("chase");
          this.alertSignal = true;
        }
      } else if (distance > body.ai.loseRadius) {
        this.enter("idle");
      }
      if (this.staggerLeft > 0) this.updateStagger(deltaTime, context.map);
      else if (this.current === "attack") this.updateAttack(deltaTime, target, context);
      else if (this.current === "chase") moving = this.updateChase(deltaTime, target, distance, context);
    }
    if (this.staggerLeft > 0 && (!target || !target.alive)) this.updateStagger(deltaTime, context.map);

    // Passada suavizada: evita trocas bruscas de pose entre parar e andar.
    const goal = moving ? 1 : 0;
    this.gait += (goal - this.gait) * Math.min(1, deltaTime * 8);
    const attacking = this.current === "attack";
    this.pose.gait = this.gait;
    this.pose.windup = attacking && !this.struck ? Math.min(1, this.attackTime / Math.max(body.ai.windup, 1e-3)) : 0;
    this.pose.strike = attacking && this.struck ? 1 : 0;
    body.setPose(this.pose);
  }

  /**
   * Golpe recebido: atordoa, cancela uma preparação ainda não desferida (o golpe do
   * Player interrompe o ataque) e empurra para longe do Player. O empurrão cheio
   * (`ai.knockback`) é reservado ao crítico; golpes comuns empurram metade.
   */
  private onDamaged(target: AITargetSnapshot | null, critical: boolean): void {
    const ai = this.body.ai;
    if (ai.staggerDuration <= 0) return;
    this.staggerLeft = ai.staggerDuration;
    if (this.current === "attack" && !this.struck) this.enter("chase");
    const position = this.body.worldPosition;
    let dx = target ? position.x - target.position.x : -Math.sin(this.body.heading);
    let dz = target ? position.z - target.position.z : -Math.cos(this.body.heading);
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) {
      dx = -Math.sin(this.body.heading);
      dz = -Math.cos(this.body.heading);
    } else {
      dx /= length;
      dz /= length;
    }
    const distance = critical ? ai.knockback : ai.knockback * NORMAL_HIT_KNOCKBACK_SCALE;
    this.setKnockback(dx, dz, distance, ai.staggerDuration);
  }

  /**
   * Golpe defendido pelo escudo: o inimigo recua desequilibrado por mais tempo que num
   * golpe comum, abrindo uma janela para o contra-ataque do Player.
   */
  private onBlocked(target: AITargetSnapshot): void {
    const ai = this.body.ai;
    if (ai.blockedStagger <= 0) return;
    this.enter("chase");
    this.staggerLeft = ai.blockedStagger;
    const position = this.body.worldPosition;
    const dx = position.x - target.position.x;
    const dz = position.z - target.position.z;
    const length = Math.hypot(dx, dz);
    if (length < 1e-6) this.setKnockback(-Math.sin(this.body.heading), -Math.cos(this.body.heading), ai.blockedKnockback, ai.blockedStagger);
    else this.setKnockback(dx / length, dz / length, ai.blockedKnockback, ai.blockedStagger);
  }

  /** Empurrão de `distance`, concentrado na primeira metade de `duration`. */
  private setKnockback(dx: number, dz: number, distance: number, duration: number): void {
    this.knockX = dx;
    this.knockZ = dz;
    this.knockLeft = distance;
    this.knockSpeed = distance / Math.max(1e-3, duration * 0.5);
  }

  /** Empurrão concentrado na primeira metade do atordoamento, deslizando nas paredes. */
  private updateStagger(deltaTime: number, map: WorldMap): void {
    this.staggerLeft = Math.max(0, this.staggerLeft - deltaTime);
    if (this.knockLeft <= 0) return;
    const step = Math.min(this.knockLeft, this.knockSpeed * deltaTime);
    this.knockLeft -= step;
    const position = this.body.worldPosition;
    const radius = this.body.collider.radius;
    const probe = this.probe;
    if (map.canOccupy(probe.set(position.x + this.knockX * step, position.y, position.z + this.knockZ * step), radius)) {
      position.copy(probe);
    } else if (map.canOccupy(probe.set(position.x + this.knockX * step, position.y, position.z), radius)) {
      position.copy(probe);
    } else if (map.canOccupy(probe.set(position.x, position.y, position.z + this.knockZ * step), radius)) {
      position.copy(probe);
    } else {
      this.knockLeft = 0; // encostado na parede: o empurrão para
    }
  }

  private enter(state: EnemyAIState): void {
    this.current = state;
    if (state !== "chase") {
      this.path = [];
      this.pathIndex = 0;
    }
    if (state === "chase") this.repathTimer = 0;
    if (state === "attack") {
      this.attackTime = 0;
      this.struck = false;
      this.recover = 0;
    }
  }

  private perceives(target: AITargetSnapshot, distance: number, map: WorldMap): boolean {
    if (distance > this.body.ai.perceptionRadius) return false;
    if (!this.body.ai.requiresLineOfSight) return true;
    if (this.sightTimer > 0) return false;
    this.sightTimer = SIGHT_INTERVAL;
    const from = this.scratch.copy(this.body.worldPosition).setY(this.body.worldPosition.y + EYE_HEIGHT);
    const to = this.probe.copy(target.position).setY(target.position.y + EYE_HEIGHT);
    return map.sweepSphere(from, to, SIGHT_RADIUS) === null;
  }

  private updateChase(deltaTime: number, target: AITargetSnapshot, distance: number, context: AIContext): boolean {
    const ai = this.body.ai;
    const reach = ai.attackRange + target.radius;
    if (distance <= reach) {
      // Ao alcance: encara o alvo e ataca quando o cooldown permitir.
      this.turnTowards(target.position, deltaTime);
      if (this.cooldown <= 0) {
        this.enter("attack");
        context.notify?.({ type: "windup", entityId: this.body.id });
      }
      return false;
    }
    const targetCellKey = target.cell.z * context.pathfinder.width + target.cell.x;
    const cellChanged = targetCellKey !== this.lastTargetCell && this.sinceRepath >= REPATH_MIN_INTERVAL;
    if (this.repathTimer <= 0 || cellChanged || this.pathIndex >= this.path.length) {
      this.repath(target, context);
      this.lastTargetCell = targetCellKey;
    }
    return this.followPath(deltaTime, context.map, reach * 0.85, target.position);
  }

  private updateAttack(deltaTime: number, target: AITargetSnapshot, context: AIContext): void {
    const ai = this.body.ai;
    if (!this.struck) {
      // Preparação: continua girando para o alvo; o golpe usa a direção em que terminou.
      this.turnTowards(target.position, deltaTime);
      this.attackTime += deltaTime;
      if (this.attackTime >= ai.windup) {
        this.struck = true;
        this.cooldown = ai.cooldown;
        const direction = this.scratch.set(Math.sin(this.body.heading), 0, Math.cos(this.body.heading));
        context.notify?.({ type: "strike", entityId: this.body.id });
        const result = context.combat?.attack({
          kind: "melee",
          attackerId: this.body.id,
          origin: this.body.worldPosition.clone(),
          direction: direction.clone(),
          damage: ai.damage,
          range: ai.attackRange,
          arcRadians: ai.attackArc,
        });
        // O Combat distingue bloqueio ativo de redução passiva por armadura.
        const hit = result?.accepted && result.kind === "melee"
          ? result.hits.find((h) => h.targetId === target.id) : undefined;
        if (hit && !hit.killed && hit.blocked === true) {
          this.onBlocked(target);
          context.notify?.({ type: "blocked", entityId: this.body.id, targetId: target.id });
        }
      }
      return;
    }
    this.recover += deltaTime;
    if (this.recover >= RECOVER_TIME) this.enter("chase");
  }

  /** A* até a célula do alvo; depois suaviza pulando waypoints com passagem livre. */
  private repath(target: AITargetSnapshot, context: AIContext): void {
    this.repathTimer = REPATH_INTERVAL;
    this.sinceRepath = 0;
    const position = this.body.worldPosition;
    const radius = this.body.collider.radius;
    this.pathIndex = 0;
    if (this.isClear(position, target.position, radius, context.map)) {
      this.path = [target.position.clone()];
      return;
    }
    const s = context.map.cellSize;
    const start = { x: Math.floor(position.x / s), z: Math.floor(position.z / s) };
    const cells = context.pathfinder.findPath(start, target.cell);
    if (!cells) {
      this.path = [];
      return;
    }
    // A primeira célula é a atual; o último ponto é a posição real do alvo.
    const points = cells.slice(1, -1).map((c) => new Vector3((c.x + 0.5) * s, position.y, (c.z + 0.5) * s));
    points.push(target.position.clone());
    this.path = points;
    this.skipVisibleWaypoints(context.map);
  }

  private skipVisibleWaypoints(map: WorldMap): void {
    const position = this.body.worldPosition;
    const radius = this.body.collider.radius;
    while (this.pathIndex + 1 < this.path.length && this.isClear(position, this.path[this.pathIndex + 1], radius, map)) {
      this.pathIndex++;
    }
  }

  /** Move em direção ao waypoint atual, deslizando nas paredes. Retorna true se andou. */
  private followPath(deltaTime: number, map: WorldMap, stopDistance: number, targetPosition: Vector3): boolean {
    if (this.pathIndex >= this.path.length) return false;
    const position = this.body.worldPosition;
    const waypoint = this.path[this.pathIndex];
    const isFinal = this.pathIndex === this.path.length - 1;
    const goal = isFinal ? targetPosition : waypoint;
    const dx = goal.x - position.x;
    const dz = goal.z - position.z;
    const distance = Math.hypot(dx, dz);
    const remaining = isFinal ? distance - stopDistance : distance;
    if (remaining <= WAYPOINT_EPSILON) {
      if (!isFinal) {
        this.pathIndex++;
        this.skipVisibleWaypoints(map);
      }
      return false;
    }
    const step = Math.min(this.body.ai.speed * deltaTime, remaining);
    const nx = dx / distance;
    const nz = dz / distance;
    this.turnTowards(goal, deltaTime);
    const radius = this.body.collider.radius;
    const probe = this.probe;
    // Tenta o passo completo; se bater, desliza em cada eixo separadamente.
    if (map.canOccupy(probe.set(position.x + nx * step, position.y, position.z + nz * step), radius)) {
      position.copy(probe);
    } else if (map.canOccupy(probe.set(position.x + nx * step, position.y, position.z), radius)) {
      position.copy(probe);
    } else if (map.canOccupy(probe.set(position.x, position.y, position.z + nz * step), radius)) {
      position.copy(probe);
    } else {
      this.repathTimer = 0; // preso: recalcula no próximo frame
      return false;
    }
    return true;
  }

  private turnTowards(point: Vector3, deltaTime: number): void {
    const position = this.body.worldPosition;
    const dx = point.x - position.x;
    const dz = point.z - position.z;
    if (dx * dx + dz * dz < 1e-8) return;
    const desired = Math.atan2(dx, dz);
    const delta = angleDelta(this.body.heading, desired);
    const maxTurn = this.body.ai.turnSpeed * deltaTime;
    this.body.heading += Math.abs(delta) <= maxTurn ? delta : Math.sign(delta) * maxTurn;
  }

  private horizontalDistance(point: Vector3): number {
    const position = this.body.worldPosition;
    return Math.hypot(point.x - position.x, point.z - position.z);
  }

  /** Amostra o segmento com o raio do inimigo; confirma que o colisor passa. */
  private isClear(from: Vector3, to: Vector3, radius: number, map: WorldMap): boolean {
    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const length = Math.hypot(dx, dz);
    const samples = Math.max(1, Math.ceil(length / (radius * 0.75)));
    for (let i = 1; i <= samples; i++) {
      const t = i / samples;
      if (!map.canOccupy(this.scratch.set(from.x + dx * t, from.y, from.z + dz * t), radius)) return false;
    }
    return true;
  }
}
