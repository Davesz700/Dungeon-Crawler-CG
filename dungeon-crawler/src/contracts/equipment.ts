import type { Vector3 } from 'three';
import type { PlayerClass } from './game';
export type EquipmentSlot = 'head' | 'chest' | 'legs' | 'boots' | 'weapon' | 'shield' | 'ring' | 'necklace';
export type BonusStat = 'damage' | 'health' | 'resource' | 'movement' | 'attackSpeed' | 'precision';
export interface WeaponData {
  kind: 'melee' | 'projectile';
  damage: number;
  interval: number;
  cost: number;
  precision: number;
  range: number;
  speed?: number;
}
export interface ItemDefinition {
  readonly id: string;
  readonly name: string;
  readonly category: 'equipment' | 'consumable';
  readonly classes: readonly PlayerClass[];
  readonly slot?: EquipmentSlot;
  readonly durability?: number;
  readonly protection?: number;
  readonly block?: number;
  readonly bonuses?: Readonly<Partial<Record<BonusStat, number>>>;
  readonly weapon?: Readonly<WeaponData>;
  readonly visual?: Readonly<{
    /** Escala somente a lâmina; cabo e guarda conservam suas dimensões. */
    bladeScale?: number;
    gripColor?: string;
    modelStyle?: 'battle-axe' | 'spear' | 'fast-staff' | 'impact-staff' | 'reinforced-armor' | 'wind-necklace' | 'power-necklace';
    ringStyle?: 'emerald-band' | 'red-bull-band' | 'purple-star-band' | 'red-scope-band' | 'green-shield-band';
  }>;
  readonly effect?: 'heal' | 'mana' | 'repair' | 'speed';
  readonly ability?: Readonly<{
    stat: 'movement' | 'damage';
    bonus: number;
    duration: number;
    cooldown: number;
  }>;
  readonly color: string;
}
export interface ItemInstance {
  id: string;
  definitionId: string;
  quantity: number;
  durability: number | null;
  cooldown: number;
}
export interface ItemView extends Readonly<ItemInstance> {
  readonly definition: ItemDefinition;
}
export interface InventorySnapshot {
  readonly playerClass: PlayerClass;
  readonly equipment: Readonly<Partial<Record<EquipmentSlot, ItemView>>>;
  readonly consumables: readonly (ItemView | null)[];
  readonly abilityRemaining: number;
  readonly abilityCooldown: number;
  readonly speedRemaining?: number;
  readonly stats: EquipmentBonuses;
}
export interface EquipmentBonuses {
  weapon: WeaponData;
  weaponId: string;
  damage: number;
  health: number;
  resource: number;
  movement: number;
  attackSpeed: number;
  precision: number;
  protection: number;
  block: number;
}
export interface InventoryModule {
  start(playerClass: PlayerClass, seed: number): void;
  update(dt: number): void;
  dispose(): void;
  snapshot(): InventorySnapshot;
  bonuses(): EquipmentBonuses;
  critical(chance: number): boolean;
  collect(item: ItemInstance): number;
  equip(item: ItemInstance): ItemInstance | null;
  takeStack(index: number): ItemInstance | null;
  use(index: number, heal: (n: number) => number, mana: (n: number) => number): boolean;
  repair(index: number, slot: EquipmentSlot): boolean;
  activate(): boolean;
  markAttack(id: string, interval: number): void;
  wearWeapon(id: string): void;
  wearProtection(blocked: boolean): void;
}
export type InventoryAction = {
  kind: 'toggle' | 'close' | 'cancel' | 'confirm' | 'activate';
} | {
  kind: 'use' | 'drop';
  index: number;
} | {
  kind: 'repair';
  slot: EquipmentSlot;
};
export interface InventoryOverlay {
  mode: 'inventory' | 'compare' | 'repair' | 'drop' | null;
  candidate?: ItemView;
  repairIndex?: number;
  dropIndex?: number;
}
export interface ItemInteraction {
  item: ItemView;
  equipment: boolean;
}
export interface InteractionRay {
  origin: Vector3;
  direction: Vector3;
}
