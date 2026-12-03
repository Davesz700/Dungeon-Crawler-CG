import type { BonusStat, EquipmentBonuses, EquipmentSlot, InventoryModule, InventorySnapshot, ItemInstance, ItemView } from '../contracts/equipment';
import type { EventBus } from '../contracts/event-bus';
import type { PlayerClass } from '../contracts/game';
import { CLASS_SLOTS, definition, SPEED_POTION_EFFECT } from './catalog.ts';
import { seededRandom } from '../shared/random.ts';
export class Inventory implements InventoryModule {
  private equipment: Partial<Record<EquipmentSlot, ItemInstance>> = {};
  private consumables: (ItemInstance | null)[] = [null, null];
  private playerClass: PlayerClass = 'warrior';
  private nextId = 1;
  private random = seededRandom(0);
  private armorCursor = 0;
  private abilityLocks: Record<string, number> = {};
  private active: Partial<Record<'damage' | 'movement', {
    bonus: number;
    remaining: number;
  }>> = {};
  private speedRemaining = 0;
  private publishElapsed = 0;
  private readonly events: EventBus;
  constructor(events: EventBus) { this.events = events; this.start('warrior', 0); }
  create(definitionId: string, quantity = 1): ItemInstance {
    const d = definition(definitionId);
    if (!Number.isInteger(quantity) || quantity < 1)
      throw new Error('Quantidade inválida');
    return { id: `item-${this.nextId++}`, definitionId, quantity, durability: d.durability ?? null, cooldown: 0 };
  }
  start(playerClass: PlayerClass, seed: number): void {
    this.playerClass = playerClass;
    this.equipment = {};
    this.consumables = [null, null];
    this.nextId = 1;
    this.armorCursor = 0;
    this.active = {};
    this.speedRemaining = 0;
    this.abilityLocks = {};
    this.random = seededRandom(seed ^ 0x4b1d9ab7);
    for (const slot of CLASS_SLOTS[playerClass]) {
      const id = slot === 'weapon' ? (playerClass === 'warrior' ? 'sword-basic' : 'staff-basic') : slot === 'shield' ? 'shield-basic' : `${playerClass}-${slot}`;
      if (slot !== 'ring' && slot !== 'necklace')
        this.equipment[slot] = this.create(id);
    }
    this.consumables = [this.create('potion-heal', 2), this.create(playerClass === 'mage' ? 'potion-mana' : 'repair-kit', playerClass === 'mage' ? 2 : 1)];
    this.publish();
  }
  snapshot(): InventorySnapshot {
    const equipment: Partial<Record<EquipmentSlot, ItemView>> = {};
    for (const slot of CLASS_SLOTS[this.playerClass]) {
      const item = this.equipment[slot];
      if (item)
        equipment[slot] = this.view(item);
    }
    const necklace = this.equipment.necklace;
    return { stats: this.bonuses(), playerClass: this.playerClass, equipment, consumables: this.consumables.map(i => i ? this.view(i) : null), abilityRemaining: Math.max(0, ...Object.values(this.active).map(e => e.remaining)), abilityCooldown: Math.max(necklace?.cooldown ?? 0, necklace ? this.abilityLocks[necklace.definitionId] ?? 0 : 0), speedRemaining: this.speedRemaining };
  }
  private view(i: ItemInstance): ItemView { return { ...i, definition: definition(i.definitionId) }; }
  private factor(i: ItemInstance): number { return i.durability === 0 ? .5 : 1; }
  bonuses(): EquipmentBonuses {
    const weapon = this.equipment.weapon;
    if (!weapon)
      throw new Error('Equipamento inicial sem arma');
    const w = definition(weapon.definitionId).weapon;
    if (!w)
      throw new Error('Arma sem perfil');
    const sums: Record<BonusStat, number> = { damage: 0, health: 0, resource: 0, movement: 0, attackSpeed: 0, precision: 0 };
    let remaining = 1, block = 0;
    for (const item of Object.values(this.equipment)) {
      const d = definition(item.definitionId), f = this.factor(item);
      for (const stat of Object.keys(sums) as BonusStat[])
        sums[stat] += (d.bonuses?.[stat] ?? 0) * f;
      remaining *= 1 - (d.protection ?? 0) * f;
      block = Math.max(block, (d.block ?? 0) * f);
    }
    for (const stat of ['damage', 'movement'] as const)
      if (this.active[stat])
        sums[stat] += this.active[stat].bonus;
    if (this.speedRemaining > 0)
      sums.movement += SPEED_POTION_EFFECT.bonus;
    const f = this.factor(weapon);
    return { weapon: { ...w }, weaponId: weapon.id, damage: (1 + sums.damage) * f, health: 1 + sums.health, resource: 1 + sums.resource, movement: 1 + sums.movement, attackSpeed: (1 + sums.attackSpeed) * f, precision: Math.min(.5, w.precision * (1 + sums.precision) * f), protection: Math.min(.75, 1 - remaining), block };
  }
  critical(chance: number): boolean { return this.random() < Math.min(.5, Math.max(0, chance)); }
  collect(item: ItemInstance): number {
    const d = definition(item.definitionId);
    if (d.category !== 'consumable' || !d.classes.includes(this.playerClass) || !Number.isInteger(item.quantity) || item.quantity < 1)
      return 0;
    let left = item.quantity;
    for (let i = 0; i < 2; i++) {
      const pile = this.consumables[i];
      if (pile?.definitionId === item.definitionId) {
        const n = Math.min(5 - pile.quantity, left);
        pile.quantity += n;
        left -= n;
      }
    }
    for (let i = 0; i < 2 && left; i++)
      if (!this.consumables[i]) {
        const n = Math.min(5, left);
        this.consumables[i] = { ...item, id: `item-${this.nextId++}`, quantity: n };
        left -= n;
      }
    if (left !== item.quantity)
      this.publish();
    return item.quantity - left;
  }
  equip(item: ItemInstance): ItemInstance | null {
    const d = definition(item.definitionId);
    if (d.category !== 'equipment' || !d.slot || !CLASS_SLOTS[this.playerClass].includes(d.slot) || !d.classes.includes(this.playerClass))
      throw new Error('Equipamento incompatível');
    const old = this.equipment[d.slot];
    this.equipment[d.slot] = { ...item };
    this.publish();
    return old ? { ...old } : null;
  }
  takeStack(index: number): ItemInstance | null { if (index !== 0 && index !== 1)
    return null; const item = this.consumables[index]; this.consumables[index] = null; if (item)
    this.publish(); return item ? { ...item } : null; }
  use(index: number, heal: (n: number) => number, mana: (n: number) => number): boolean {
    if (index !== 0 && index !== 1)
      return false;
    const item = this.consumables[index];
    if (!item)
      return false;
    const d = definition(item.definitionId);
    if (d.effect === 'speed') {
      if (this.speedRemaining > 0)
        return false;
      this.speedRemaining = SPEED_POTION_EFFECT.duration;
      this.consume(index);
      return true;
    }
    const applied = d.effect === 'heal' ? heal(25) : d.effect === 'mana' && this.playerClass === 'mage' ? mana(40) : 0;
    if (applied <= 0)
      return false;
    this.consume(index);
    return true;
  }
  repair(index: number, slot: EquipmentSlot): boolean {
    if (index !== 0 && index !== 1)
      return false;
    const kit = this.consumables[index], target = this.equipment[slot];
    if (!kit || definition(kit.definitionId).effect !== 'repair' || !target)
      return false;
    const max = definition(target.definitionId).durability;
    if (max === undefined || target.durability === null || target.durability >= max)
      return false;
    target.durability = max;
    this.consume(index);
    return true;
  }
  private consume(index: number): void { const i = this.consumables[index]; if (i && --i.quantity === 0)
    this.consumables[index] = null; this.publish(); }
  markAttack(id: string, interval: number): void { const item = this.equipment.weapon; if (item?.id === id) {
    item.cooldown = Math.max(item.cooldown, interval);
    this.publish();
  } }
  wearWeapon(id: string): void { const item = this.equipment.weapon; if (item?.id === id)
    this.wear(item); }
  wearProtection(blocked: boolean): void {
    if (blocked) {
      if (this.equipment.shield)
        this.wear(this.equipment.shield);
      return;
    }
    const slots = CLASS_SLOTS[this.playerClass].filter(s => ['head', 'chest', 'legs', 'boots'].includes(s));
    for (let n = 0; n < slots.length; n++) {
      const index = (this.armorCursor + n) % slots.length, item = this.equipment[slots[index]];
      if (item && item.durability !== null && item.durability > 0) {
        this.armorCursor = (index + 1) % slots.length;
        this.wear(item);
        return;
      }
    }
  }
  private wear(item: ItemInstance): void {
    if (item.durability === null || item.durability <= 0)
      return;
    item.durability--;
    const d = definition(item.definitionId);
    if (item.durability === 0)
      this.notice(`${d.name} quebrou! Use um kit de reparo.`);
    else if (item.durability === Math.floor((d.durability ?? 0) * .2))
      this.notice(`${d.name}: durabilidade baixa.`);
    this.publish();
  }
  activate(): boolean {
    const item = this.equipment.necklace;
    if (!item)
      return false;
    const d = definition(item.definitionId), a = d.ability;
    if (!a || item.cooldown > 0 || (this.abilityLocks[d.id] ?? 0) > 0 || (this.active[a.stat]?.remaining ?? 0) > 0)
      return false;
    const bonus = a.bonus * this.factor(item);
    item.cooldown = a.cooldown;
    this.abilityLocks[d.id] = a.cooldown;
    this.active[a.stat] = { bonus, remaining: a.duration };
    this.wear(item);
    this.publish();
    return true;
  }
  update(dt: number): void {
    let changed = false;
    for (const i of Object.values(this.equipment))
      if (i.cooldown > 0) {
        i.cooldown = Math.max(0, i.cooldown - dt);
        changed = true;
      }
    for (const key of Object.keys(this.abilityLocks))
      if (this.abilityLocks[key] > 0) {
        this.abilityLocks[key] = Math.max(0, this.abilityLocks[key] - dt);
        changed = true;
      }
    for (const stat of ['damage', 'movement'] as const) {
      const effect = this.active[stat];
      if (effect) {
        effect.remaining -= dt;
        if (effect.remaining <= 0)
          delete this.active[stat];
        changed = true;
      }
    }
    if (this.speedRemaining > 0) {
      this.speedRemaining = Math.max(0, this.speedRemaining - dt);
      changed = true;
    }
    this.publishElapsed += dt;
    if (changed && this.publishElapsed >= .1) {
      this.publishElapsed = 0;
      this.publish();
    }
  }
  private notice(message: string): void { this.events.emit('game:notice', { message }); }
  private publish(): void { this.events.emit('inventory:changed', this.snapshot()); }
  dispose(): void { this.equipment = {}; this.consumables = [null, null]; this.active = {}; this.speedRemaining = 0; this.abilityLocks = {}; }
}
