export interface WorldConfig {
  readonly width: number;
  readonly height: number;
  readonly cellSize: number;
  readonly wallHeight: number;
  readonly minRoomSize: number;
  readonly maxRoomSize: number;
  readonly minRooms: number;
  readonly targetRooms: number;
  readonly maxRooms: number;
  readonly minCoverage: number;
  readonly targetCoverage: number;
  readonly distanceTarget: number;
  readonly loopTarget: number;
  readonly populationSize: number;
  readonly generations: number;
  readonly elitism: number;
  readonly tournamentSize: number;
  readonly mutationRate: number;
  readonly stagnationLimit: number;
  readonly targetFitness: number;
}

export const DEFAULT_WORLD_CONFIG: WorldConfig = {
  width: 32,
  height: 32,
  cellSize: 2,
  wallHeight: 3,
  minRoomSize: 3,
  maxRoomSize: 8,
  minRooms: 4,
  targetRooms: 10,
  maxRooms: 14,
  minCoverage: 0.08,
  targetCoverage: 0.28,
  distanceTarget: 0.65,
  loopTarget: 2,
  populationSize: 24,
  generations: 24,
  elitism: 2,
  tournamentSize: 3,
  mutationRate: 0.65,
  stagnationLimit: 8,
  targetFitness: 92,
};

const MIN_DIMENSION = 12;

function clampInteger(value: number, min: number, max: number, fallback: number): number {
  const rounded = Number.isFinite(value) ? Math.round(value) : fallback;
  return Math.min(max, Math.max(min, rounded));
}

function clampNumber(value: number, min: number, max: number, fallback: number): number {
  const safe = Number.isFinite(value) ? value : fallback;
  return Math.min(max, Math.max(min, safe));
}

/** Normaliza uma configuração parcial para valores seguros e coerentes. */
export function normalizeWorldConfig(config: Partial<WorldConfig> = {}): WorldConfig {
  const width = clampInteger(config.width ?? DEFAULT_WORLD_CONFIG.width, MIN_DIMENSION, 256, DEFAULT_WORLD_CONFIG.width);
  const height = clampInteger(config.height ?? DEFAULT_WORLD_CONFIG.height, MIN_DIMENSION, 256, DEFAULT_WORLD_CONFIG.height);
  const maxRoomSize = clampInteger(
    config.maxRoomSize ?? DEFAULT_WORLD_CONFIG.maxRoomSize,
    3,
    Math.min(width, height),
    DEFAULT_WORLD_CONFIG.maxRoomSize,
  );
  const minRoomSize = clampInteger(
    config.minRoomSize ?? DEFAULT_WORLD_CONFIG.minRoomSize,
    3,
    maxRoomSize,
    DEFAULT_WORLD_CONFIG.minRoomSize,
  );
  const minRooms = clampInteger(config.minRooms ?? DEFAULT_WORLD_CONFIG.minRooms, 2, 48, DEFAULT_WORLD_CONFIG.minRooms);
  const maxRooms = clampInteger(
    config.maxRooms ?? DEFAULT_WORLD_CONFIG.maxRooms,
    minRooms,
    64,
    DEFAULT_WORLD_CONFIG.maxRooms,
  );
  const targetRooms = clampInteger(
    config.targetRooms ?? DEFAULT_WORLD_CONFIG.targetRooms,
    minRooms,
    maxRooms,
    DEFAULT_WORLD_CONFIG.targetRooms,
  );
  const populationSize = clampInteger(
    config.populationSize ?? DEFAULT_WORLD_CONFIG.populationSize,
    4,
    256,
    DEFAULT_WORLD_CONFIG.populationSize,
  );
  const elitism = clampInteger(
    config.elitism ?? DEFAULT_WORLD_CONFIG.elitism,
    1,
    populationSize - 1,
    DEFAULT_WORLD_CONFIG.elitism,
  );

  return {
    width,
    height,
    cellSize: clampNumber(config.cellSize ?? DEFAULT_WORLD_CONFIG.cellSize, 0.5, 16, DEFAULT_WORLD_CONFIG.cellSize),
    wallHeight: clampNumber(config.wallHeight ?? DEFAULT_WORLD_CONFIG.wallHeight, 0.5, 64, DEFAULT_WORLD_CONFIG.wallHeight),
    minRoomSize,
    maxRoomSize,
    minRooms,
    targetRooms,
    maxRooms,
    minCoverage: clampNumber(config.minCoverage ?? DEFAULT_WORLD_CONFIG.minCoverage, 0, 1, DEFAULT_WORLD_CONFIG.minCoverage),
    targetCoverage: clampNumber(
      config.targetCoverage ?? DEFAULT_WORLD_CONFIG.targetCoverage,
      0.01,
      0.9,
      DEFAULT_WORLD_CONFIG.targetCoverage,
    ),
    distanceTarget: clampNumber(
      config.distanceTarget ?? DEFAULT_WORLD_CONFIG.distanceTarget,
      0.01,
      1,
      DEFAULT_WORLD_CONFIG.distanceTarget,
    ),
    loopTarget: clampInteger(config.loopTarget ?? DEFAULT_WORLD_CONFIG.loopTarget, 1, 64, DEFAULT_WORLD_CONFIG.loopTarget),
    populationSize,
    generations: clampInteger(config.generations ?? DEFAULT_WORLD_CONFIG.generations, 1, 512, DEFAULT_WORLD_CONFIG.generations),
    elitism,
    tournamentSize: clampInteger(
      config.tournamentSize ?? DEFAULT_WORLD_CONFIG.tournamentSize,
      2,
      populationSize,
      DEFAULT_WORLD_CONFIG.tournamentSize,
    ),
    mutationRate: clampNumber(
      config.mutationRate ?? DEFAULT_WORLD_CONFIG.mutationRate,
      0,
      1,
      DEFAULT_WORLD_CONFIG.mutationRate,
    ),
    stagnationLimit: clampInteger(
      config.stagnationLimit ?? DEFAULT_WORLD_CONFIG.stagnationLimit,
      1,
      512,
      DEFAULT_WORLD_CONFIG.stagnationLimit,
    ),
    targetFitness: clampNumber(
      config.targetFitness ?? DEFAULT_WORLD_CONFIG.targetFitness,
      0,
      100,
      DEFAULT_WORLD_CONFIG.targetFitness,
    ),
  };
}
