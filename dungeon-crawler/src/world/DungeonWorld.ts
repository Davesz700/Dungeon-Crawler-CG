import { DirectionalLight, Group, HemisphereLight, PointLight, type Vector3, type Light } from "three";
import type { WorldMap, WorldModule } from "../contracts/world.ts";
import type { LightId, LightingControls, LightingState } from "../contracts/presentation.ts";
import type { WorldConfig } from "./config.ts";
import { normalizeWorldConfig } from "./config.ts";
import { DungeonMap } from "./DungeonMap.ts";
import { buildDungeonGeometry, type BuiltLevel } from "./DungeonGeometry.ts";
import { GeneticDungeonGenerator, type GenerationStats } from "./GeneticDungeonGenerator.ts";
import { WorldTextureLibrary, type WorldTextureOptions } from "./WorldTextures.ts";
import { RoomFog } from "./RoomFog.ts";

export interface DungeonWorldOptions extends Partial<WorldConfig>, WorldTextureOptions {}

function createRandomSeed(): number {
  const cryptoObject = globalThis.crypto;
  if (cryptoObject && typeof cryptoObject.getRandomValues === "function") {
    const buffer = new Uint32Array(1);
    cryptoObject.getRandomValues(buffer);
    return buffer[0];
  }
  return Math.floor(Math.random() * 0x1_0000_0000) >>> 0;
}

/** Módulo World: gera a dungeon por algoritmo genético e mantém a raiz estável. */
export class DungeonWorld implements WorldModule, LightingControls {
  private readonly config: WorldConfig;
  private readonly generator: GeneticDungeonGenerator;
  private readonly textures: WorldTextureLibrary;
  private readonly root = new Group();
  private readonly lighting: Record<LightId, boolean> = { hemisphere: true, directional: true, point: true };
  private readonly lights: Partial<Record<LightId, Light>> = {};
  private level: BuiltLevel | null = null;
  private map: DungeonMap | null = null;
  private stats: GenerationStats | null = null;
  private lastSeed: number | null = null;
  private initialized = false;
  private roomFog: RoomFog | null = null;

  constructor(options: DungeonWorldOptions = {}) {
    const { uvChecker, load, ...config } = options;
    this.config = normalizeWorldConfig(config);
    this.generator = new GeneticDungeonGenerator(this.config);
    this.textures = new WorldTextureLibrary({ uvChecker, load });
    this.root.name = "world";
  }

  initialize(): void {
    if (this.initialized) return;
    this.initialized = true;
    const hemisphere = new HemisphereLight(0xcadfff, 0x283327, 2);
    const sun = new DirectionalLight(0xffffff, 2.6);
    sun.position.set(12, 24, 8);
    const point = new PointLight(0xffb066, 45, 24);
    point.position.set(
      this.config.width * this.config.cellSize / 2,
      6,
      this.config.height * this.config.cellSize / 2,
    );
    this.lights.hemisphere = hemisphere;
    this.lights.directional = sun;
    this.lights.point = point;
    for (const id of ["hemisphere", "directional", "point"] as const) {
      const light = this.lights[id];
      if (!light) continue;
      light.name = `light-${id}`;
      light.visible = this.lighting[id];
    }
    this.root.add(hemisphere, sun, point);
  }

  getLightingState(): LightingState {
    return { ...this.lighting };
  }

  setLightEnabled(id: LightId, enabled: boolean): void {
    this.lighting[id] = enabled;
    const light = this.lights[id];
    if (light) light.visible = enabled;
  }

  resetLighting(): void {
    for (const id of ["hemisphere", "directional", "point"] as const) {
      this.setLightEnabled(id, true);
    }
  }

  generate(seed?: number): void {
    if (!this.initialized) this.initialize();
    this.reset();
    const result = this.generator.generate(seed ?? createRandomSeed());
    this.level = buildDungeonGeometry(result.layout, this.config.wallHeight, this.textures, result.stats.seed);
    this.root.add(this.level.group);
    this.map = new DungeonMap(result.layout, this.config.wallHeight);
    this.roomFog = new RoomFog(result.layout.rooms, this.config.cellSize, this.config.wallHeight);
    this.root.add(this.roomFog.root);
    this.stats = result.stats;
    this.lastSeed = result.stats.seed;
  }

  getMap(): WorldMap {
    if (!this.map) throw new Error("DungeonWorld precisa de generate() antes de getMap().");
    return this.map;
  }

  updateExploration(position: Vector3, deltaTime = 0): void {
    this.roomFog?.update(position, deltaTime);
  }

  getRoot(): Group {
    return this.root;
  }

  getSeed(): number {
    if (this.lastSeed === null) throw new Error("DungeonWorld ainda não gerou um andar.");
    return this.lastSeed;
  }

  getGenerationStats(): GenerationStats {
    if (!this.stats) throw new Error("DungeonWorld ainda não gerou um andar.");
    return { ...this.stats, history: [...this.stats.history] };
  }

  getConfig(): WorldConfig {
    return this.config;
  }

  reset(): void {
    this.roomFog?.dispose();
    this.roomFog = null;
    this.level?.dispose();
    this.level = null;
    this.map = null;
    this.stats = null;
    this.lastSeed = null;
  }

  dispose(): void {
    this.reset();
    this.textures.dispose();
    this.root.removeFromParent();
  }
}
