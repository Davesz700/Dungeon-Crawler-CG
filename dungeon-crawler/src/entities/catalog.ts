import type { EnemyKind } from "../contracts/entities";
import type { Collider } from "../contracts/entity";
import type { EnemyAIProfile } from "./ai/EnemyAIProfile.ts";
import { scaledMaxHp, scaledProfile } from "./ai/difficulty.ts";
import type { EnemyStats } from "./Enemy.ts";
import { ZOMBIE_HEIGHT } from "./models/createZombieModel.ts";

/**
 * Definição imutável de um tipo de inimigo: fonte única de stats, colisor, pontos e IA.
 * Valores de andar 1; a dificuldade por andar (`difficulty.ts`) é aplicada em `enemyStats`.
 * Valores provisórios de balanceamento (ARCHITECTURE §14/§18.3): ajustar aqui, sem tocar na lógica.
 */
export interface EnemyDefinition {
  readonly kind: EnemyKind;
  /** Nome exibível (depuração, relatórios e futura UI). */
  readonly name: string;
  /** Pontos ao ser derrotado (publicados em enemy:defeated). */
  readonly points: number;
  /** HP no andar 1. */
  readonly baseHp: number;
  /** Cilindro de colisão, com base em y = 0. */
  readonly collider: Collider;
  /** Perfil de IA no andar 1. */
  readonly ai: EnemyAIProfile;
}

/**
 * `Record<EnemyKind, …>` obriga uma definição para cada tipo do contrato:
 * um tipo novo em `contracts/entities.ts` sem entrada aqui não compila.
 */
const definitions: Record<EnemyKind, EnemyDefinition> = {
  zombie: {
    kind: "zombie",
    name: "Zumbi",
    points: 25,
    baseHp: 60,
    collider: { radius: 0.35, height: ZOMBIE_HEIGHT },
    // Perseguidor lento e resistente, de golpe forte e preparação longa.
    ai: {
      perceptionRadius: 8,
      loseRadius: 12,
      requiresLineOfSight: true,
      speed: 1.6,
      turnSpeed: 4,
      attackRange: 1.2,
      attackArc: Math.PI / 2,
      damage: 16,
      windup: 0.45,
      cooldown: 1.2,
      staggerDuration: 0.3,
      knockback: 1.9,
      blockedStagger: 0.9,
      blockedKnockback: 0.9,
    },
  },
  slime: {
    kind: "slime",
    name: "Slime",
    points: 10,
    baseHp: 30,
    collider: { radius: 0.45, height: 0.7 },
    // Ágil e frágil: percebe menos, anda mais rápido e golpeia com pouco dano.
    ai: {
      perceptionRadius: 6,
      loseRadius: 12,
      requiresLineOfSight: true,
      speed: 2.2,
      turnSpeed: 6,
      attackRange: 0.9,
      attackArc: Math.PI / 2,
      damage: 10,
      windup: 0.35,
      cooldown: 1,
      staggerDuration: 0.45,
      knockback: 3.2,
      blockedStagger: 1.1,
      blockedKnockback: 1.6,
    },
  },
};

const positive = (value: number) => Number.isFinite(value) && value > 0;
const nonNegative = (value: number) => Number.isFinite(value) && value >= 0;

/** Lança um erro descritivo se a definição viola as regras de dados; usada no carregamento e em testes. */
export function validateEnemyDefinition(definition: EnemyDefinition): void {
  const { kind, name, points, baseHp, collider, ai } = definition;
  const fail = (reason: string) => { throw new Error(`Inimigo inválido (${kind}): ${reason}`); };
  if (!kind || !name) fail("tipo e nome são obrigatórios");
  if (!Number.isSafeInteger(points) || points < 0) fail("pontos devem ser inteiro não negativo");
  if (!Number.isSafeInteger(baseHp) || baseHp <= 0) fail("HP base deve ser inteiro positivo");
  if (!positive(collider.radius) || !positive(collider.height)) fail("colisor precisa de raio e altura positivos");
  for (const key of ["perceptionRadius", "speed", "turnSpeed", "attackRange", "damage", "windup", "cooldown"] as const) {
    if (!positive(ai[key])) fail(`ai.${key} deve ser positivo`);
  }
  for (const key of ["staggerDuration", "knockback", "blockedStagger", "blockedKnockback"] as const) {
    if (!nonNegative(ai[key])) fail(`ai.${key} não pode ser negativo`);
  }
  if (!(ai.loseRadius > ai.perceptionRadius)) fail("ai.loseRadius deve ser maior que a percepção (histerese)");
  if (!(ai.attackArc > 0 && ai.attackArc <= Math.PI * 2)) fail("ai.attackArc deve estar em (0, 2π]");
}

for (const [key, definition] of Object.entries(definitions)) {
  if (definition.kind !== key) throw new Error(`Inimigo inválido (${key}): chave e tipo diferentes (${definition.kind})`);
  validateEnemyDefinition(definition);
  Object.freeze(definition.collider);
  Object.freeze(definition.ai);
  Object.freeze(definition);
}

/** Catálogo imutável indexado pelo tipo de inimigo. */
export const ENEMY_CATALOG: Readonly<Record<EnemyKind, EnemyDefinition>> = Object.freeze(definitions);

/** Tipos de inimigo do catálogo, na ordem de declaração. */
export const ENEMY_KINDS: readonly EnemyKind[] = Object.freeze(Object.values(definitions).map((d) => d.kind));

/** Stats de um inimigo no andar `floor` (andar 1 = valores do catálogo). */
export function enemyStats(definition: EnemyDefinition, floor: number): EnemyStats {
  return {
    kind: definition.kind,
    points: definition.points,
    maxHp: scaledMaxHp(definition.baseHp, floor),
    collider: definition.collider,
    ai: scaledProfile(definition.ai, floor),
  };
}
