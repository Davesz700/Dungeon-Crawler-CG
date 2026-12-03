import type { EquipmentSlot, ItemDefinition, WeaponData } from '../contracts/equipment';
import type { PlayerClass } from '../contracts/game';
const warrior = ['warrior'] as const, mage = ['mage'] as const, both = ['warrior', 'mage'] as const;
const entries: ItemDefinition[] = [];
/** Parâmetros compartilhados pelo efeito e pela apresentação da poção. */
export const SPEED_POTION_EFFECT = Object.freeze({ bonus: .3, duration: 10 });
function weapon(id: string, name: string, classes: readonly PlayerClass[], durability: number, data: WeaponData, visual?: ItemDefinition['visual']) {
  entries.push({ id, name, classes, durability, weapon: data, visual, slot: 'weapon', category: 'equipment', color: classes[0] === 'warrior' ? '#9da9ae' : '#7fc8ff' });
}
weapon('sword-basic', 'Espada básica', warrior, 40, { kind: 'melee', damage: 25, interval: .6, cost: 15, precision: .1, range: 2 }, { gripColor: '#ffe04b' });
weapon('sword-short', 'Espada curta', warrior, 32, { kind: 'melee', damage: 18, interval: .4, cost: 10, precision: .12, range: 1.4 }, { bladeScale: .7, gripColor: '#65d878' });
weapon('sword-heavy', 'Espada pesada', warrior, 50, { kind: 'melee', damage: 36, interval: .95, cost: 24, precision: .08, range: 2.4 }, { gripColor: '#f04f49' });
weapon('axe-battle', 'Machado de batalha', warrior, 44, { kind: 'melee', damage: 32, interval: .75, cost: 20, precision: .09, range: 2.2 }, { modelStyle: 'battle-axe', gripColor: '#b5773f' });
weapon('spear', 'Lança', warrior, 34, { kind: 'melee', damage: 30, interval: .9, cost: 18, precision: .12, range: 3 }, { modelStyle: 'spear', gripColor: '#7a5230' });
weapon('staff-basic', 'Cajado básico', mage, 32, { kind: 'projectile', damage: 30, interval: .5, cost: 20, precision: .1, range: 25, speed: 15 });
weapon('staff-fast', 'Cajado ágil', mage, 28, { kind: 'projectile', damage: 22, interval: .38, cost: 12, precision: .1, range: 25, speed: 18 }, { modelStyle: 'fast-staff' });
weapon('staff-impact', 'Cajado de impacto', mage, 40, { kind: 'projectile', damage: 42, interval: .8, cost: 28, precision: .08, range: 25, speed: 12 }, { modelStyle: 'impact-staff' });
for (const [prefix, classes, parts] of [
  ['warrior', warrior, [['head', 'Elmo', .06], ['chest', 'Peitoral', .12], ['legs', 'Calça', .08], ['boots', 'Botas', .05]]],
  ['mage', mage, [['head', 'Chapéu', .05], ['chest', 'Túnica', .14], ['boots', 'Botas', .05]]],
] as const) {
  for (const [slot, name, protection] of parts)
    for (const reinforced of [false, true])
      entries.push({
        id: `${prefix}-${slot}${reinforced ? '-reinforced' : ''}`, name: `${name} ${reinforced ? 'reforçad' : 'básic'}${name === 'Botas' ? 'as' : name === 'Calça' || name === 'Túnica' ? 'a' : 'o'}`, classes,
        category: 'equipment', slot, visual: reinforced ? { modelStyle: 'reinforced-armor' } : undefined, protection: protection * (reinforced ? 1.2 : 1), durability: reinforced ? 15 : 12, color: reinforced ? '#bca76b' : prefix === 'mage' ? '#55476f' : '#667985',
      });
}
entries.push({ id: 'shield-basic', name: 'Escudo básico', category: 'equipment', classes: warrior, slot: 'shield', block: .6, durability: 30, color: '#ad8b61' });
for (const [id, name, bonuses, protection] of [
  ['vitality', 'Vitalidade', { health: .15 }, undefined], ['strength', 'Força', { damage: .15 }, undefined],
  ['haste', 'Celeridade', { attackSpeed: .12 }, undefined], ['accuracy', 'Precisão', { precision: .3 }, undefined], ['ward', 'Proteção', {}, .08],
] as const)
  entries.push({ id: `ring-${id}`, name: `Anel de ${name}`, category: 'equipment', slot: 'ring', classes: both, bonuses, protection, color: '#c59b54', visual: id === 'vitality' ? { ringStyle: 'emerald-band' } : id === 'strength' ? { ringStyle: 'red-bull-band' } : id === 'haste' ? { ringStyle: 'purple-star-band' } : id === 'accuracy' ? { ringStyle: 'red-scope-band' } : id === 'ward' ? { ringStyle: 'green-shield-band' } : undefined });
entries.push({ id: 'necklace-wind', name: 'Colar do Vento', visual: { modelStyle: 'wind-necklace' }, category: 'equipment', slot: 'necklace', classes: mage, durability: 6, bonuses: { resource: .2 }, ability: { stat: 'movement', bonus: .5, duration: 5, cooldown: 30 }, color: '#7fc8ff' }, { id: 'necklace-power', name: 'Colar do Poder', visual: { modelStyle: 'power-necklace' }, category: 'equipment', slot: 'necklace', classes: mage, durability: 6, bonuses: { damage: .2 }, ability: { stat: 'damage', bonus: .4, duration: 4, cooldown: 35 }, color: '#d76f49' }, { id: 'potion-heal', name: 'Poção de cura', category: 'consumable', classes: both, effect: 'heal', color: '#d9463f' }, { id: 'potion-mana', name: 'Poção de mana', category: 'consumable', classes: mage, effect: 'mana', color: '#3689ed' }, { id: 'potion-speed', name: 'Poção de velocidade', category: 'consumable', classes: both, effect: 'speed', color: '#2fd18a' }, { id: 'repair-kit', name: 'Kit universal de reparo', category: 'consumable', classes: both, effect: 'repair', color: '#c59b54' });
for (const d of entries) {
  if (!d.id || !d.name || (d.durability !== undefined && (!Number.isInteger(d.durability) || d.durability <= 0)))
    throw new Error(`Item inválido: ${d.id}`);
  if (d.weapon && (!(d.weapon.damage > 0) || !(d.weapon.interval > 0) || !(d.weapon.cost > 0) || d.weapon.precision < 0 || d.weapon.precision > 1))
    throw new Error(`Arma inválida: ${d.id}`);
  if (d.protection !== undefined && (d.protection < 0 || d.protection >= 1))
    throw new Error(`Proteção inválida: ${d.id}`);
  if (d.visual?.bladeScale !== undefined && (!Number.isFinite(d.visual.bladeScale) || d.visual.bladeScale <= 0))
    throw new Error(`Escala de lâmina inválida: ${d.id}`);
  if (d.visual)
    Object.freeze(d.visual);
  if (d.bonuses)
    Object.freeze(d.bonuses);
  if (d.weapon)
    Object.freeze(d.weapon);
  if (d.ability)
    Object.freeze(d.ability);
  Object.freeze(d.classes);
  Object.freeze(d);
}
if (new Set(entries.map(d => d.id)).size !== entries.length)
  throw new Error('IDs de itens duplicados');
export const CATALOG: Readonly<Record<string, ItemDefinition>> = Object.freeze(Object.fromEntries(entries.map(d => [d.id, d])));
export function definition(id: string): ItemDefinition { const item = CATALOG[id]; if (!item)
  throw new Error(`Item desconhecido: ${id}`); return item; }
export const CLASS_SLOTS: Readonly<Record<PlayerClass, readonly EquipmentSlot[]>> = {
  warrior: ['head', 'chest', 'legs', 'boots', 'weapon', 'shield', 'ring'], mage: ['head', 'chest', 'boots', 'weapon', 'necklace', 'ring'],
};
