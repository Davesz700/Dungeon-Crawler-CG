/**
 * Parâmetros de comportamento de um tipo de inimigo. Valores provisórios de
 * balanceamento (ARCHITECTURE §14/§18.3): ajustar em Zombie.ts/Slime.ts, sem tocar na lógica.
 * Distâncias em unidades de mundo, tempos em segundos e ângulos em radianos.
 */
export interface EnemyAIProfile {
  /** Distância em que o inimigo percebe o Player e começa a perseguir. */
  readonly perceptionRadius: number;
  /** Distância em que desiste da perseguição (histerese: maior que a percepção). */
  readonly loseRadius: number;
  /** Exige linha de visão (sweep no cenário) para iniciar a perseguição. */
  readonly requiresLineOfSight: boolean;
  /** Velocidade de deslocamento. */
  readonly speed: number;
  /** Velocidade máxima de giro do corpo. */
  readonly turnSpeed: number;
  /** Alcance do golpe a partir do centro do inimigo até a borda do alvo. */
  readonly attackRange: number;
  readonly attackArc: number;
  readonly damage: number;
  /** Preparação visível antes do golpe: janela para o Player reagir. */
  readonly windup: number;
  /** Intervalo mínimo entre golpes, controlado pelo próprio inimigo. */
  readonly cooldown: number;
  /** Atordoamento ao levar dano: cancela a preparação, sem andar nem atacar. */
  readonly staggerDuration: number;
  /**
   * Distância do empurrão ao levar um golpe crítico, para longe do Player.
   * Golpes comuns empurram metade (NORMAL_HIT_KNOCKBACK_SCALE em EnemyBrain).
   */
  readonly knockback: number;
  /** Atordoamento quando o golpe bate no escudo do Player (recompensa por defender). */
  readonly blockedStagger: number;
  /** Recuo quando o golpe bate no escudo do Player. */
  readonly blockedKnockback: number;
}

/** Pose pedida pela IA a cada frame; o Enemy suaviza as transições antes de aplicar ao modelo. */
export interface EnemyPose {
  /** 0 parado … 1 andando (já suavizado pelo cérebro). */
  readonly gait: number;
  /** Progresso da preparação do golpe, 0..1. */
  readonly windup: number;
  /** 1 durante o golpe e a recuperação; 0 fora dele. */
  readonly strike: number;
}

export const REST_POSE: EnemyPose = { gait: 0, windup: 0, strike: 0 };
