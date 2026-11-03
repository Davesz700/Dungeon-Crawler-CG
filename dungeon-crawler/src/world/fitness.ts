import type { WorldConfig } from "./config.ts";
import type { DungeonLayout } from "./decodeGenome.ts";

export interface FitnessWeights {
  readonly connectivity: number;
  readonly coverage: number;
  readonly rooms: number;
  readonly distance: number;
  readonly loops: number;
  readonly compactness: number;
  readonly variety: number;
}

export const DEFAULT_FITNESS_WEIGHTS: FitnessWeights = {
  connectivity: 25,
  coverage: 20,
  rooms: 15,
  distance: 15,
  loops: 10,
  compactness: 10,
  variety: 5,
};

const INVALID_BASE = -200;
const INVALID_PER_VIOLATION = 40;

function clamp01(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.min(1, Math.max(0, value));
}

/** Quanto maior, melhor. Layouts inválidos ficam sempre abaixo dos válidos. */
export function scoreLayout(
  layout: DungeonLayout,
  config: WorldConfig,
  weights: FitnessWeights = DEFAULT_FITNESS_WEIGHTS,
): number {
  const { metrics } = layout;

  if (!layout.valid) {
    const guidance = clamp01(metrics.connectivity) * 20
      + clamp01(metrics.coverage / Math.max(config.minCoverage, 1e-6)) * 10;
    return INVALID_BASE - layout.violations.length * INVALID_PER_VIOLATION + guidance;
  }

  const connectivity = clamp01(metrics.connectivity);
  const coverage = 1 - Math.min(
    1,
    Math.abs(metrics.coverage - config.targetCoverage) / Math.max(config.targetCoverage, 1e-6),
  );
  const rooms = 1 - Math.min(
    1,
    Math.abs(metrics.roomCount - config.targetRooms) / Math.max(config.targetRooms, 1),
  );
  const distance = clamp01(metrics.distanceRatio / Math.max(config.distanceTarget, 1e-6));
  const loops = clamp01(metrics.extraEdges / Math.max(config.loopTarget, 1));
  const compactness = clamp01(metrics.compactness);
  const variety = clamp01(metrics.roomSizeDeviation / 0.4);

  return connectivity * weights.connectivity
    + coverage * weights.coverage
    + rooms * weights.rooms
    + distance * weights.distance
    + loops * weights.loops
    + compactness * weights.compactness
    + variety * weights.variety;
}
