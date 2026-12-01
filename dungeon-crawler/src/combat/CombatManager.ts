import { type Object3D, Vector3 } from "three";
import type {
  AttackRequest, AttackResult, CombatSystem, HitResult, MeleeAttack,
} from "../contracts/combat";
import type { Damageable, Faction } from "../contracts/entity";
import type { EventBus } from "../contracts/event-bus";
import type { GameEvents } from "../contracts/events";
import type { CombatWorldQuery } from "../contracts/world";
import { ProjectileVisuals } from "./ProjectileVisuals.ts";

export interface CombatManagerOptions {
  /** Onde desenhar os projéteis. Sem cena (testes em Node), os projéteis são só lógicos. */
  scene?: Object3D;
}

/** Projétil ativo. Guarda a facção do disparo: o atacante pode morrer durante o voo. */
interface Projectile {
  readonly critical?: boolean;
  readonly id: string;
  readonly attackerId: string;
  readonly faction: Faction;
  readonly position: Vector3;
  readonly direction: Vector3;
  readonly speed: number;
  readonly radius: number;
  readonly damage: number;
  travelled: number;
  readonly maxDistance: number;
}

type QueuedEvent =
  | { name: "combat:hit"; payload: GameEvents["combat:hit"]; }
  | { name: "combat:projectile-ended"; payload: GameEvents["combat:projectile-ended"]; };

const isFinitePositive = (value: number) => Number.isFinite(value) && value > 0;
const isFiniteVector = (v: Vector3) => Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);

/**
 * Implementação do CombatSystem (ARCHITECTURE §6).
 * - Melee: resolve imediatamente todos os adversários no alcance/arco (plano XZ).
 * - Projétil: avança em update(); testa o segmento inteiro contra cenário e entidades
 *   e termina no impacto mais próximo.
 * Eventos são enfileirados e publicados ao final de cada operação, depois que
 * todos os danos foram aplicados, para não reagir a coleções em mutação.
 */
export class CombatManager implements CombatSystem {
  private readonly events: EventBus;
  private readonly world: CombatWorldQuery;
  private readonly targets = new Map<string, Damageable>();
  private projectiles: Projectile[] = [];
  private readonly queue: QueuedEvent[] = [];
  private nextProjectileId = 1;
  // Vetores de trabalho reaproveitados no laço por frame.
  private readonly segmentEnd = new Vector3();
  private readonly visuals: ProjectileVisuals | null;

  constructor(events: EventBus, world: CombatWorldQuery, options: CombatManagerOptions = {}) {
    this.events = events;
    this.world = world;
    this.visuals = options.scene ? new ProjectileVisuals(options.scene) : null;
  }

  /** Projéteis e impactos desenhados (testes e depuração); null sem cena. */
  get visualCounts(): { projectiles: number; impacts: number; } | null {
    return this.visuals?.counts ?? null;
  }

  /** Projéteis em voo; leitura para testes e depuração. */
  get activeProjectiles(): number {
    return this.projectiles.length;
  }

  registerTarget(target: Damageable): void {
    this.targets.set(target.id, target);
  }

  unregisterTarget(id: string): void {
    this.targets.delete(id);
  }

  attack(request: AttackRequest): AttackResult {
    if (!this.isValid(request)) return { accepted: false, reason: "invalid-request" };
    const attacker = this.targets.get(request.attackerId);
    if (!attacker || !attacker.isAlive) return { accepted: false, reason: "attacker-unavailable" };
    const direction = request.direction.clone().normalize();
    if (request.kind === "melee") {
      const hits = this.resolveMelee(request, attacker, direction);
      this.flush();
      return { accepted: true, kind: "melee", hits };
    }
    const id = `projectile-${this.nextProjectileId++}`;
    this.projectiles.push({
      id,
      attackerId: attacker.id,
      faction: attacker.faction,
      position: request.origin.clone(),
      direction,
      speed: request.speed,
      radius: request.radius,
      damage: request.damage,
      critical: request.critical,
      travelled: 0,
      maxDistance: request.maxDistance,
    });
    this.visuals?.spawn(id, attacker.faction, request.origin, request.radius);
    return { accepted: true, kind: "projectile", projectileId: id };
  }

  update(deltaTime: number): void {
    if (!isFinitePositive(deltaTime)) return;
    // Impactos continuam sumindo mesmo sem projéteis em voo.
    this.visuals?.update(deltaTime);
    if (this.projectiles.length === 0) return;
    const remaining: Projectile[] = [];
    for (const projectile of this.projectiles) {
      if (!this.advance(projectile, deltaTime)) remaining.push(projectile);
    }
    this.projectiles = remaining;
    this.flush();
  }

  /** Limpa projéteis e registros; o Core registra novamente após o spawn do andar. */
  reset(): void {
    this.projectiles = [];
    this.targets.clear();
    this.queue.length = 0;
    this.visuals?.clear();
  }

  dispose(): void {
    this.reset();
    this.visuals?.dispose();
  }

  private isValid(request: AttackRequest): boolean {
    const { origin, direction, damage } = request;
    if (typeof request.attackerId !== "string" || !isFiniteVector(origin) || !isFiniteVector(direction)) return false;
    if (direction.lengthSq() < 1e-12 || !isFinitePositive(damage)) return false;
    if (request.kind === "melee") {
      return isFinitePositive(request.range) && isFinitePositive(request.arcRadians) && request.arcRadians <= Math.PI * 2;
    }
    if (request.kind === "projectile") {
      return isFinitePositive(request.speed) && isFinitePositive(request.radius) && isFinitePositive(request.maxDistance);
    }
    return false;
  }

  /** Adversário válido: vivo, de outra facção e diferente do atacante. */
  private isOpponent(target: Damageable, attackerId: string, faction: Faction): boolean {
    return target.isAlive && target.id !== attackerId && target.faction !== faction;
  }

  /**
   * Alvo atingido se o cilindro dele cruza o setor horizontal do golpe:
   * distância até a borda ≤ alcance e ângulo até o centro ≤ arco/2
   * (com folga angular proporcional ao raio do alvo). A altura do golpe
   * precisa estar entre a base e o topo do alvo, com tolerância do alcance.
   */
  private resolveMelee(request: MeleeAttack, attacker: Damageable, direction: Vector3): HitResult[] {
    const hits: HitResult[] = [];
    const forwardX = direction.x;
    const forwardZ = direction.z;
    const forwardLength = Math.hypot(forwardX, forwardZ);
    const halfArc = request.arcRadians / 2;
    for (const target of [...this.targets.values()]) {
      if (!this.isOpponent(target, attacker.id, attacker.faction)) continue;
      const position = target.getPosition();
      const { radius, height } = target.collider;
      if (request.origin.y < position.y - request.range || request.origin.y > position.y + height + request.range) continue;
      const dx = position.x - request.origin.x;
      const dz = position.z - request.origin.z;
      const distance = Math.hypot(dx, dz);
      if (distance - radius > request.range) continue;
      if (distance > radius && forwardLength > 1e-6 && halfArc < Math.PI) {
        const cos = (dx * forwardX + dz * forwardZ) / (distance * forwardLength);
        const angle = Math.acos(Math.min(1, Math.max(-1, cos)));
        const tolerance = Math.asin(Math.min(1, radius / distance));
        if (angle > halfArc + tolerance) continue;
      }
      // Confere obstrução entre os corpos em uma altura comum, sem tocar o chão.
      const heightOffset = Math.min(attacker.collider.height, height) * 0.5;
      const from = request.origin.clone().setY(request.origin.y + heightOffset);
      const to = position.clone().setY(position.y + heightOffset);
      if (this.world.sweepSphere(from, to, 0.01)) continue;
      const result = target.takeDamage(request.damage);
      if (result.applied <= 0) continue;
      const hit = { targetId: target.id, damageDealt: result.applied, killed: result.killed, ...(result.blocked ? { blocked: true } : {}), ...(request.critical ? { critical: true } : {}) };
      hits.push(hit);
      this.queue.push({ name: "combat:hit", payload: { attackerId: attacker.id, hit, position: position.clone() } });
    }
    return hits;
  }

  /** Avança um projétil; retorna true se ele terminou neste passo. */
  private advance(projectile: Projectile, deltaTime: number): boolean {
    const step = Math.min(projectile.speed * deltaTime, projectile.maxDistance - projectile.travelled);
    const from = projectile.position;
    const to = this.segmentEnd.copy(projectile.direction).multiplyScalar(step).add(from);
    const wall = this.world.sweepSphere(from, to, projectile.radius);
    let closest: { target: Damageable; distance: number; } | null = null;
    for (const target of this.targets.values()) {
      if (!this.isOpponent(target, projectile.attackerId, projectile.faction)) continue;
      const distance = segmentCylinderDistance(from, projectile.direction, step, projectile.radius, target);
      if (distance !== null && (!closest || distance < closest.distance)) closest = { target, distance };
    }
    if (closest && (!wall || closest.distance <= wall.distance)) {
      const position = projectile.direction.clone().multiplyScalar(closest.distance).add(from);
      const result = closest.target.takeDamage(projectile.damage);
      const hit = { targetId: closest.target.id, damageDealt: result.applied, killed: result.killed, ...(result.blocked ? { blocked: true } : {}), ...(projectile.critical ? { critical: true } : {}) };
      this.queue.push({
        name: "combat:hit",
        payload: { attackerId: projectile.attackerId, projectileId: projectile.id, hit, position: position.clone() },
      });
      this.end(projectile, "entity-hit", position, closest.target.id);
      return true;
    }
    if (wall) {
      this.end(projectile, "world-hit", wall.position.clone());
      return true;
    }
    from.copy(to);
    projectile.travelled += step;
    this.visuals?.move(projectile.id, from, projectile.travelled);
    if (projectile.travelled >= projectile.maxDistance - 1e-9) {
      this.end(projectile, "max-distance", from.clone());
      return true;
    }
    return false;
  }

  private end(projectile: Projectile, reason: GameEvents["combat:projectile-ended"]["reason"], position: Vector3, targetId?: string): void {
    const payload: GameEvents["combat:projectile-ended"] = { projectileId: projectile.id, reason, position };
    if (targetId) payload.targetId = targetId;
    // Impacto dourado só quando o crítico de fato atinge uma entidade.
    const critical = projectile.critical === true && reason === "entity-hit";
    this.visuals?.end(projectile.id, projectile.faction, position, projectile.radius, reason !== "max-distance", critical);
    this.queue.push({ name: "combat:projectile-ended", payload });
  }

  private flush(): void {
    // Copia a fila: um ouvinte pode disparar novos ataques durante a publicação.
    const pending = this.queue.splice(0, this.queue.length);
    for (const event of pending) {
      if (event.name === "combat:hit") this.events.emit(event.name, event.payload);
      else this.events.emit(event.name, event.payload);
    }
  }
}

/**
 * Distância ao longo do segmento (origem + dir·t, t ∈ [0, length]) em que uma esfera
 * de raio `radius` toca o cilindro vertical do alvo; null se não tocar.
 * Intersecta os intervalos horizontal e vertical, incluindo entrada pelo topo/base.
 * A expansão por raio é conservadora nas arestas do cilindro.
 */
export function segmentCylinderDistance(
  origin: Vector3, direction: Vector3, length: number, radius: number, target: Damageable,
): number | null {
  const base = target.getPosition();
  const reach = target.collider.radius + radius;
  const ox = origin.x - base.x;
  const oz = origin.z - base.z;
  const a = direction.x * direction.x + direction.z * direction.z;
  const c = ox * ox + oz * oz - reach * reach;
  let entry = 0;
  let exit = length;
  if (a < 1e-12) {
    if (c > 0) return null;
  } else {
    const b = ox * direction.x + oz * direction.z;
    const discriminant = b * b - a * c;
    if (discriminant < 0) return null;
    const root = Math.sqrt(discriminant);
    entry = Math.max(entry, (-b - root) / a);
    exit = Math.min(exit, (-b + root) / a);
  }
  const minY = base.y - radius;
  const maxY = base.y + target.collider.height + radius;
  if (Math.abs(direction.y) < 1e-12) {
    if (origin.y < minY || origin.y > maxY) return null;
  } else {
    const first = (minY - origin.y) / direction.y;
    const second = (maxY - origin.y) / direction.y;
    entry = Math.max(entry, Math.min(first, second));
    exit = Math.min(exit, Math.max(first, second));
  }
  return entry <= exit ? entry : null;
}
