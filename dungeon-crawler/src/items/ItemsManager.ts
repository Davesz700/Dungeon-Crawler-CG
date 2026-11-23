import { BoxGeometry, CylinderGeometry, Group, Mesh, MeshStandardMaterial, SphereGeometry, Vector3, type Object3D } from 'three';
import type { EventBus } from '../contracts/event-bus';
import type { ItemsModule } from '../contracts/items';
import type { InteractionRay, InventoryModule, ItemInstance, ItemInteraction, ItemView } from '../contracts/equipment';
import type { WorldMap } from '../contracts/world';
import { CATALOG, CLASS_SLOTS, definition } from './catalog.ts';
import { seededRandom } from '../shared/random.ts';
import { loadTexture } from '../shared/loadTexture.ts';
export const DEFAULT_POTION_HEAL = 25;
interface Pickup {
  item: ItemInstance;
  object: Group;
}
export interface ItemsManagerOptions {
  scene: Object3D;
  events: EventBus;
  inventory: InventoryModule;
  playerId: string;
  getCollectorPosition: () => Vector3;
  getRay: () => InteractionRay;
  seedForFloor?: (floor: number) => number;
}
/** Apenas itens no cenário; a posse e os atributos pertencem ao Inventory. */
export class ItemsManager implements ItemsModule {
  private readonly root = new Group();
  private pickups: Pickup[] = [];
  private map: WorldMap | null = null;
  private floor = 1;
  private nextId = 1;
  private random = seededRandom(0);
  private drops = 0;
  private defeated = new Set<string>();
  private off: (() => void) | null = null;
  private focus: string | null = null;
  private readonly texture = loadTexture('items/liquid.png');
  private readonly materials = new Map<string, MeshStandardMaterial>();
  private readonly box = new BoxGeometry(.38, .28, .25);
  private readonly bottle = new CylinderGeometry(.14, .19, .4, 10);
  private readonly neck = new CylinderGeometry(.06, .07, .15, 8);
  private readonly orb = new SphereGeometry(.12, 8, 6);
  constructor(privateOptions: ItemsManagerOptions) { this.options = privateOptions; this.root.name = 'items'; }
  private readonly options: ItemsManagerOptions;
  initialize(): void {
    this.options.scene.add(this.root);
    this.off ??= this.options.events.on('enemy:defeated', e => {
      if (!this.map || e.floor !== this.floor || e.killerId !== this.options.playerId || this.defeated.has(e.entityId))
        return;
      this.defeated.add(e.entityId);
      if (this.drops >= 6 || this.random() >= .2)
        return;
      const n = this.random(), mage = this.options.inventory.snapshot().playerClass === 'mage';
      const id = mage ? (n < .45 ? 'potion-heal' : n < .9 ? 'potion-mana' : 'repair-kit') : (n < .9 ? 'potion-heal' : 'repair-kit');
      const position = this.safePosition(e.position);
      if (position) {
        this.spawn(this.create(id), position);
        this.drops++;
      }
    });
  }
  populate(map: WorldMap, floor: number): void {
    this.reset();
    this.map = map;
    this.floor = floor;
    const seed = this.options.seedForFloor?.(floor) ?? floor;
    const positionRandom = seededRandom(seed ^ 0x65f338b1);
    this.random = seededRandom(seed ^ 0xc3187f09);
    if (floor >= 5)
      return;
    const cells = this.freeCells(map);
    for (let i = cells.length - 1; i > 0; i--) {
      const j = Math.floor(positionRandom() * (i + 1));
      [cells[i], cells[j]] = [cells[j], cells[i]];
    }
    const inventory = this.options.inventory.snapshot(), mage = inventory.playerClass === 'mage';
    const ids = ['potion-heal', 'potion-heal', 'repair-kit', ...(mage ? ['potion-mana', 'potion-mana'] : []), mage ? (floor % 2 ? 'staff-fast' : 'staff-impact') : (floor % 2 ? 'sword-short' : 'sword-heavy')];
    if (floor >= 2) {
      if (floor === 3 && mage)
        ids.push(positionRandom() < .5 ? 'necklace-wind' : 'necklace-power');
      else {
        const rings = Object.keys(CATALOG).filter(id => id.startsWith('ring-') && id !== inventory.equipment.ring?.definitionId);
        ids.push(rings[Math.floor(positionRandom() * rings.length)]);
      }
      const armorSlots = CLASS_SLOTS[inventory.playerClass].filter(s => ['head', 'chest', 'legs', 'boots'].includes(s));
      const basic = armorSlots.filter(s => !inventory.equipment[s]?.definitionId.endsWith('-reinforced'));
      const pool = basic.length ? basic : armorSlots;
      ids.push(`${inventory.playerClass}-${pool[Math.floor(positionRandom() * pool.length)]}-reinforced`);
    }
    ids.forEach((id, i) => { if (cells.length)
      this.spawn(this.create(id), cells[i % cells.length]); });
  }
  private create(id: string): ItemInstance { return { id: `pickup-${this.nextId++}`, definitionId: id, quantity: 1, durability: definition(id).durability ?? null, cooldown: 0 }; }
  private view(item: ItemInstance): ItemView { return { ...item, definition: definition(item.definitionId) }; }
  private material(id: string): MeshStandardMaterial {
    let mat = this.materials.get(id);
    if (!mat) {
      const d = definition(id);
      mat = new MeshStandardMaterial({ color: d.color, map: d.effect === 'heal' || d.effect === 'mana' ? this.texture : null, roughness: .7, metalness: d.category === 'equipment' ? .35 : 0 });
      this.materials.set(id, mat);
    }
    return mat;
  }
  private spawn(item: ItemInstance, position: Vector3): void {
    const object = new Group(), d = definition(item.definitionId), mat = this.material(d.id);
    object.name = d.effect === 'heal' || d.effect === 'mana' ? 'potion' : d.id;
    object.userData.itemId = item.id;
    if (d.effect === 'heal' || d.effect === 'mana') {
      const body = new Mesh(this.bottle, mat), top = new Mesh(this.neck, mat);
      body.position.y = .23;
      top.position.y = .49;
      object.add(body, top);
    }
    else if (d.slot === 'weapon') {
      const blade = new Mesh(this.box, mat);
      blade.scale.set(.18, 3.3, .3);
      blade.position.y = .6;
      object.add(blade);
      if (d.weapon?.kind === 'projectile') {
        const orb = new Mesh(this.orb, mat);
        orb.position.y = 1.1;
        object.add(orb);
      }
    }
    else {
      const model = new Mesh(this.box, mat);
      model.position.y = .25;
      object.add(model);
    }
    object.position.copy(position).setY(.06);
    this.root.add(object);
    this.pickups.push({ item: { ...item }, object });
  }
  update(dt: number): void {
    for (const p of this.pickups) {
      p.object.rotation.y += dt * .5;
      p.item.cooldown = Math.max(0, p.item.cooldown - dt);
    }
    const p = this.find(this.options.getRay());
    const focus = p ? `${definition(p.item.definitionId).name} ×${p.item.quantity}` : null;
    if (focus !== this.focus) {
      this.focus = focus;
      this.options.events.emit('item:focus', { name: focus });
    }
  }
  private find(ray: InteractionRay): Pickup | null {
    if (!this.map)
      return null;
    const direction = ray.direction.clone().normalize();
    let found: Pickup | null = null, best = Infinity;
    for (const p of this.pickups) {
      const center = p.object.position.clone().add(new Vector3(0, .4, 0)), delta = center.clone().sub(ray.origin);
      const t = delta.dot(direction);
      if (t < 0 || delta.length() > 2 || delta.clone().addScaledVector(direction, -t).length() > .48 || t >= best)
        continue;
      if (this.map.sweepSphere(ray.origin, center, .01))
        continue;
      best = t;
      found = p;
    }
    return found;
  }
  interact(ray: InteractionRay): ItemInteraction | null {
    const p = this.find(ray);
    if (!p)
      return null;
    const d = definition(p.item.definitionId);
    if (!d.classes.includes(this.options.inventory.snapshot().playerClass)) {
      this.notice('Item incompatível com sua classe.');
      return null;
    }
    if (d.category === 'equipment')
      return { item: this.view(p.item), equipment: true };
    const accepted = this.options.inventory.collect(p.item);
    if (!accepted) {
      this.notice('Sem espaço: deixe uma pilha no chão pelo inventário.');
      return null;
    }
    p.item.quantity -= accepted;
    const result = this.view({ ...p.item, quantity: accepted });
    if (p.item.quantity === 0)
      this.remove(p);
    this.options.events.emit('item:collected', { itemId: p.item.id, name: d.name, type: d.effect === 'repair' ? 'repair' : 'potion' });
    return { item: result, equipment: false };
  }
  confirmSwap(id: string): boolean {
    const p = this.pickups.find(p => p.item.id === id);
    if (!p || !this.map)
      return false;
    if (!definition(p.item.definitionId).classes.includes(this.options.inventory.snapshot().playerClass))
      return false;
    const old = this.options.inventory.equip(p.item), pos = p.object.position.clone();
    this.remove(p);
    if (old)
      this.spawn(old, pos);
    this.options.events.emit('item:collected', { itemId: id, name: definition(p.item.definitionId).name, type: definition(p.item.definitionId).slot === 'weapon' ? 'weapon' : definition(p.item.definitionId).slot === 'ring' || definition(p.item.definitionId).slot === 'necklace' ? 'accessory' : 'armor' });
    return true;
  }
  dropStack(index: number): boolean { const pos = this.safePosition(this.options.getCollectorPosition()); if (!pos)
    return false; const item = this.options.inventory.takeStack(index); if (!item)
    return false; this.spawn(item, pos); return true; }
  private safePosition(position: Vector3): Vector3 | null {
    const map = this.map;
    if (!map)
      return null;
    const p = position.clone().setY(0);
    if (map.canOccupy(p, .25))
      return p;
    const candidates = this.freeCells(map);
    candidates.sort((a, b) => a.distanceToSquared(p) - b.distanceToSquared(p));
    return candidates[0] ?? null;
  }
  private remove(p: Pickup): void { this.root.remove(p.object); this.pickups = this.pickups.filter(x => x !== p); }
  reset(): void { this.root.clear(); this.pickups = []; this.map = null; this.drops = 0; this.defeated.clear(); this.focus = null; this.options.events.emit('item:focus', { name: null }); }
  dispose(): void { this.reset(); this.off?.(); this.off = null; for (const m of this.materials.values())
    m.dispose(); this.materials.clear(); this.texture?.dispose(); for (const g of [this.box, this.bottle, this.neck, this.orb])
    g.dispose(); this.root.removeFromParent(); }
  private notice(message: string): void { this.options.events.emit('game:notice', { message }); }
  private freeCells(map: WorldMap): Vector3[] {
    const cells: Vector3[] = [], size = map.cellSize, spawn = map.getSpawnPoint(), exit = map.getExitPoint();
    const sx = Math.floor(spawn.x / size), sz = Math.floor(spawn.z / size), seen = new Set<number>(), queue = [[sx, sz]];
    for (let i = 0; i < queue.length; i++) {
      const [x, z] = queue[i];
      if (x < 0 || z < 0 || x >= map.width || z >= map.height || !map.isWalkable(x, z) || seen.has(z * map.width + x))
        continue;
      seen.add(z * map.width + x);
      queue.push([x + 1, z], [x - 1, z], [x, z + 1], [x, z - 1]);
      const center = new Vector3((x + .5) * size, 0, (z + .5) * size);
      if (Math.max(Math.abs(x - sx), Math.abs(z - sz)) <= 2 || Math.max(Math.abs(x - Math.floor(exit.x / size)), Math.abs(z - Math.floor(exit.z / size))) <= 1 || !map.canOccupy(center, .25))
        continue;
      cells.push(center);
    }
    return cells;
  }
}
