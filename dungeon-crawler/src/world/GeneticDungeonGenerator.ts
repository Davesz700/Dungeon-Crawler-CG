import type { WorldConfig } from "./config.ts";
import { decodeGenome, type DungeonLayout } from "./decodeGenome.ts";
import { scoreLayout } from "./fitness.ts";
import {
  cloneGenome,
  createFallbackGenome,
  createGridGenome,
  createHeuristicGenome,
  createMstEdges,
  createRandomGenome,
  crossoverGenomes,
  genomeKey,
  mutateGenome,
  sanitizeGenome,
  type DungeonGenome,
} from "./genome.ts";
import { normalizeSeed, SeededRandom } from "./SeededRandom.ts";

export interface GenerationStats {
  readonly seed: number;
  readonly generations: number;
  readonly evaluations: number;
  readonly bestFitness: number;
  readonly bestValid: boolean;
  readonly usedFallback: boolean;
  readonly history: readonly number[];
}

export interface GenerationResult {
  readonly layout: DungeonLayout;
  readonly stats: GenerationStats;
}

interface Individual {
  readonly key: string;
  readonly genome: DungeonGenome;
  readonly layout: DungeonLayout;
  readonly fitness: number;
}

function compareIndividuals(first: Individual, second: Individual): number {
  if (second.fitness !== first.fitness) return second.fitness - first.fitness;
  return first.key < second.key ? -1 : first.key > second.key ? 1 : 0;
}

export class GeneticDungeonGenerator {
  private readonly config: WorldConfig;
  private readonly cache = new Map<string, Individual>();
  private evaluations = 0;

  constructor(config: WorldConfig) {
    this.config = config;
  }

  generate(seedInput: number): GenerationResult {
    const seed = normalizeSeed(seedInput);
    this.evaluations = 0;
    this.cache.clear();
    const rng = new SeededRandom(seed);
    const fallbackIndividual = this.evaluate(createFallbackGenome(this.config));
    const population: Individual[] = [fallbackIndividual];

    while (population.length < this.config.populationSize) {
      const index = population.length;
      const genome = index % 4 === 0
        ? createGridGenome(this.config, rng)
        : index % 4 === 1
          ? createRandomGenome(this.config, rng)
          : createHeuristicGenome(this.config, rng);
      sanitizeGenome(genome, this.config);
      population.push(this.evaluate(genome));
    }

    population.sort(compareIndividuals);
    let bestEver = population[0];
    const history: number[] = [bestEver.fitness];
    let stagnation = 0;
    let previousBest = bestEver.fitness;
    let generationCount = 0;

    for (let generation = 0; generation < this.config.generations; generation++) {
      generationCount = generation + 1;
      const sorted = [...population].sort(compareIndividuals);
      const elites = sorted.slice(0, Math.min(this.config.elitism, sorted.length));
      const next: Individual[] = [...elites];

      while (next.length < this.config.populationSize) {
        const firstParent = this.tournament(population, rng);
        const secondParent = this.tournament(population, rng);
        const childGenome = crossoverGenomes(firstParent.genome, secondParent.genome, this.config, rng);
        mutateGenome(childGenome, this.config, rng, this.config.mutationRate);
        sanitizeGenome(childGenome, this.config);
        const child = this.evaluate(childGenome);
        next.push(child);
        if (compareIndividuals(child, bestEver) < 0) bestEver = child;
      }

      population.length = 0;
      population.push(...next);

      history.push(bestEver.fitness);
      if (bestEver.fitness > previousBest + 1e-9) {
        previousBest = bestEver.fitness;
        stagnation = 0;
      } else {
        stagnation++;
      }
      if (stagnation >= this.config.stagnationLimit || bestEver.fitness >= this.config.targetFitness) {
        break;
      }
    }

    let finalIndividual = bestEver;
    if (!finalIndividual.layout.valid) {
      const repaired = cloneGenome(finalIndividual.genome);
      if (repaired.rooms.length < this.config.minRooms) {
        finalIndividual = fallbackIndividual;
      } else {
        repaired.edges = createMstEdges(repaired.rooms);
        sanitizeGenome(repaired, this.config);
        const repairedIndividual = this.evaluate(repaired);
        finalIndividual = repairedIndividual.layout.valid ? repairedIndividual : fallbackIndividual;
      }
    }

    const usedFallback = finalIndividual.key === fallbackIndividual.key;
    const stats: GenerationStats = {
      seed,
      generations: generationCount,
      evaluations: this.evaluations,
      bestFitness: finalIndividual.fitness,
      bestValid: finalIndividual.layout.valid,
      usedFallback,
      history,
    };
    return { layout: finalIndividual.layout, stats };
  }

  private evaluate(genome: DungeonGenome): Individual {
    const key = genomeKey(genome);
    const cached = this.cache.get(key);
    if (cached) return cached;
    const layout = decodeGenome(genome, this.config);
    const fitness = scoreLayout(layout, this.config);
    const individual: Individual = {
      key,
      genome: cloneGenome(genome),
      layout,
      fitness,
    };
    this.cache.set(key, individual);
    this.evaluations++;
    return individual;
  }

  private tournament(population: readonly Individual[], rng: SeededRandom): Individual {
    let best = population[rng.int(0, population.length - 1)];
    for (let round = 1; round < this.config.tournamentSize; round++) {
      const candidate = population[rng.int(0, population.length - 1)];
      if (compareIndividuals(candidate, best) < 0) best = candidate;
    }
    return best;
  }
}

export function generateDungeon(config: WorldConfig, seed: number): GenerationResult {
  return new GeneticDungeonGenerator(config).generate(seed);
}
