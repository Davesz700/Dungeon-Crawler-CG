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
}

/** Pose aplicada ao modelo: 0..1 de passada e progresso do ataque (0 = sem ataque). */
export interface EnemyPose {
  readonly gait: number;
  readonly attack: number;
}

export const REST_POSE: EnemyPose = { gait: 0, attack: 0 };
