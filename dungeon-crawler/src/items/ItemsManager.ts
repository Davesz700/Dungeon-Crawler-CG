import { CylinderGeometry, Group, Mesh, MeshStandardMaterial, Vector3, type Object3D } from "three";
import type { EventBus } from "../contracts/event-bus";
import type { Item, ItemCollector, ItemsModule } from "../contracts/items";
import type { WorldMap } from "../contracts/world";

/** Cura aplicada por uma poção no coletor padrão da composição. */
export const DEFAULT_POTION_HEAL = 25;

export interface ItemsManagerOptions {
  scene: Object3D;
  events: EventBus;
  collector: ItemCollector;
  /** Posição do coletor (o Player) para a checagem de proximidade. */
  getCollectorPosition: () => Vector3;
  /** Quantidade de poções por andar; padrão cresce devagar e para em 6. */
  potionsForFloor?: (floor: number) => number;
  /** Semente do posicionamento; padrão derivada apenas do andar. */
  seedForFloor?: (floor: number) => number;
  /** Raio de coleta em unidades de mundo; padrão 55% do tamanho da célula. */
  pickupRadius?: number;
}

interface Pickup {
  readonly item: Item;
  readonly object: Group;
  readonly phase: number;
  readonly baseY: number;
}

interface FreeCell {
  readonly center: Vector3;
}

/** Gerador pseudoaleatório determinístico (mulberry32). */
function seededRandom(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const SPAWN_SAFE_CELLS = 2;
const EXIT_SAFE_CELLS = 1;

/**
 * Poções do andar atual. Posições são determinísticas por andar e sempre em células
 * caminháveis, longe do spawn e da saída. Não conhece o Player: a coleta passa pelo
 * ItemCollector injetado pelo Core.
 */
export class ItemsManager implements ItemsModule {
  private readonly scene: Object3D;
  private readonly events: EventBus;
  private readonly collector: ItemCollector;
  private readonly getCollectorPosition: () => Vector3;
  private readonly potionsForFloor: (floor: number) => number;
  private readonly seedForFloor: (floor: number) => number;
  private readonly pickupRadiusOption?: number;
  private readonly root = new Group();
  private readonly bodyGeometry = new CylinderGeometry(0.16, 0.21, 0.4, 12);
  private readonly neckGeometry = new CylinderGeometry(0.08, 0.08, 0.12, 8);
  private readonly potionMaterial = new MeshStandardMaterial({
    color: 0xd9463f,
    emissive: 0x7a1d18,
    emissiveIntensity: 0.9,
    roughness: 0.35,
  });
  private pickups: Pickup[] = [];
  private pickupRadius = 1;
  private elapsed = 0;
  private nextId = 1;
  private initialized = false;

  constructor(options: ItemsManagerOptions) {
    this.scene = options.scene;
    this.events = options.events;
    this.collector = options.collector;
    this.getCollectorPosition = options.getCollectorPosition;
    this.potionsForFloor = options.potionsForFloor ?? ((floor) => Math.min(6, 1 + Math.floor(floor / 2)));
    this.seedForFloor = options.seedForFloor ?? ((floor) => (Math.imul(floor, 0x9e37_79b9) + 0x85eb_ca6b) >>> 0);
    this.pickupRadiusOption = options.pickupRadius;
    this.root.name = "items";
  }

  initialize(): void {
    if (this.initialized) return;
    this.initialized = true;
    this.scene.add(this.root);
  }

  populate(map: WorldMap, floor: number): void {
    this.reset();
    this.pickupRadius = this.pickupRadiusOption ?? map.cellSize * 0.55;
    const cells = this.freeCells(map);
    if (cells.length === 0) return;

    const requested = Math.max(0, Math.floor(this.potionsForFloor(floor)));
    const count = Math.min(requested, cells.length);
    const random = seededRandom(this.seedForFloor(floor));
    // Fisher–Yates: mesmas células para o mesmo andar.
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(random() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }

    for (let i = 0; i < count; i++) {
      const cell = cells[i];
      const object = this.createBottle();
      object.position.set(cell.center.x, 0.06, cell.center.z);
      this.root.add(object);
      this.pickups.push({
        item: {
          id: `potion-${floor}-${this.nextId++}`,
          name: "Poção de cura",
          type: "potion",
        },
        object,
        phase: random() * Math.PI * 2,
        baseY: 0.06,
      });
    }
  }

  update(deltaTime: number): void {
    if (this.pickups.length === 0) return;
    this.elapsed += deltaTime;
    const collector = this.getCollectorPosition();
    const reachSquared = this.pickupRadius * this.pickupRadius;

    for (let i = this.pickups.length - 1; i >= 0; i--) {
      const pickup = this.pickups[i];
      pickup.object.rotation.y += deltaTime * 0.9;
      pickup.object.position.y = pickup.baseY + Math.sin(this.elapsed * 2 + pickup.phase) * 0.06;
      const dx = pickup.object.position.x - collector.x;
      const dz = pickup.object.position.z - collector.z;
      if (dx * dx + dz * dz > reachSquared) continue;
      if (!this.collector.collect(pickup.item)) continue;
      this.root.remove(pickup.object);
      this.pickups.splice(i, 1);
      this.events.emit("item:collected", {
        itemId: pickup.item.id,
        name: pickup.item.name,
        type: pickup.item.type,
      });
    }
  }

  /** Itens no chão pertencem ao andar: a transição limpa tudo. */
  reset(): void {
    for (const pickup of this.pickups) this.root.remove(pickup.object);
    this.pickups = [];
    this.elapsed = 0;
    this.nextId = 1;
  }

  dispose(): void {
    this.reset();
    this.bodyGeometry.dispose();
    this.neckGeometry.dispose();
    this.potionMaterial.dispose();
    this.root.removeFromParent();
  }

  private createBottle(): Group {
    const bottle = new Group();
    bottle.name = "potion";
    const body = new Mesh(this.bodyGeometry, this.potionMaterial);
    body.position.y = 0.24;
    const neck = new Mesh(this.neckGeometry, this.potionMaterial);
    neck.position.y = 0.5;
    bottle.add(body, neck);
    return bottle;
  }

  /** Centros caminháveis, longe do spawn do jogador e da saída. */
  private freeCells(map: WorldMap): FreeCell[] {
    const size = map.cellSize;
    const toCell = (point: Vector3) => ({ x: Math.floor(point.x / size), z: Math.floor(point.z / size) });
    const spawn = toCell(map.getSpawnPoint());
    const exit = toCell(map.getExitPoint());
    const cells: FreeCell[] = [];
    for (let x = 0; x < map.width; x++) {
      for (let z = 0; z < map.height; z++) {
        if (!map.isWalkable(x, z)) continue;
        const nearSpawn = Math.max(Math.abs(x - spawn.x), Math.abs(z - spawn.z)) <= SPAWN_SAFE_CELLS;
        const nearExit = Math.max(Math.abs(x - exit.x), Math.abs(z - exit.z)) <= EXIT_SAFE_CELLS;
        if (nearSpawn || nearExit) continue;
        const center = new Vector3((x + 0.5) * size, 0, (z + 0.5) * size);
        if (!map.canOccupy(center, 0.25)) continue;
        cells.push({ center });
      }
    }
    return cells;
  }
}
