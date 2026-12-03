import assert from 'node:assert/strict';
import test from 'node:test';
import { Box3, Mesh } from 'three';
import { EventBus } from '../src/core/EventBus.ts';
import { Inventory } from '../src/items/Inventory.ts';
import { CATALOG } from '../src/items/catalog.ts';
import { PlayerAvatar } from '../src/player/PlayerAvatar.ts';
import { PlayerViewModel } from '../src/player/PlayerViewModel.ts';
import { applyItemAppearance, createItemModel } from '../src/shared/models/ItemModel.ts';
import { disposeModel } from '../src/shared/models/ModelBuilder.ts';

const view = (definition, durability = definition.durability ?? null) => ({
  id: definition.id, definitionId: definition.id, definition, durability, quantity: 1, cooldown: 0,
});
// Compara a malha e seus materiais, permitindo apenas o enquadramento externo de cada contexto.
function shape(root) {
  const meshes = [];
  root.traverse(part => {
    if (!(part instanceof Mesh)) return;
    meshes.push({
      geometry: part.geometry.type,
      positions: Array.from(part.geometry.getAttribute('position').array),
      uvs: Array.from(part.geometry.getAttribute('uv').array),
      position: part.position.toArray(), rotation: part.quaternion.toArray(), scale: part.scale.toArray(),
      materials: [part.material].flat().map(m => [m.color.getHex(), m.emissive.getHex(), m.roughness, m.metalness]),
    });
  });
  return { scale: root.scale.toArray(), meshes };
}

test('todo item do catálogo tem modelo com volume, UVs e materiais próprios', () => {
  for (const definition of Object.values(CATALOG)) {
    const first = createItemModel(view(definition)), second = createItemModel(view(definition));
    const bounds = new Box3().setFromObject(first);
    assert.ok(!bounds.isEmpty() && bounds.max.y > bounds.min.y, definition.id);
    assert.deepEqual(shape(first), shape(second), 'modelo reproduzível');
    const meshes = root => { const result = []; root.traverse(part => { if (part instanceof Mesh) result.push(part); }); return result; };
    const firstMeshes = meshes(first), secondMeshes = meshes(second);
    const otherGeometries = new Set(secondMeshes.map(part => part.geometry));
    const otherMaterials = new Set(secondMeshes.flatMap(part => [part.material].flat()));
    assert.ok(firstMeshes.every(part => !otherGeometries.has(part.geometry)), 'exemplares não compartilham geometria descartável');
    assert.ok(firstMeshes.every(part => [part.material].flat().every(material => !otherMaterials.has(material))), 'exemplares não compartilham aparência mutável');
    disposeModel(first); disposeModel(second);
  }
});

test('todas as armas e escudo coincidem na mão, no corpo e no modelo do pickup', () => {
  for (const definition of Object.values(CATALOG).filter(d => d.weapon || d.slot === 'shield')) {
    const inventory = new Inventory(new EventBus());
    const playerClass = definition.classes[0];
    inventory.start(playerClass, 42);
    inventory.equip(inventory.create(definition.id));
    const snapshot = inventory.snapshot(), item = snapshot.equipment[definition.slot];
    const held = new PlayerViewModel(), avatar = new PlayerAvatar();
    held.build(playerClass); held.equip(snapshot); avatar.build(playerClass); avatar.equip(snapshot);
    const inHand = held.root.getObjectByName(definition.slot === 'shield' ? 'held-shield' : 'held-weapon').children[0];
    const mount = definition.slot === 'shield' ? 'warrior-shield' : playerClass === 'warrior' ? 'warrior-sword' : 'mage-staff';
    const onBody = avatar.root.getObjectByName(mount).children[0], pickup = createItemModel(item);
    assert.deepEqual(shape(inHand), shape(pickup), `${definition.id} na mão`);
    assert.deepEqual(shape(onBody), shape(pickup), `${definition.id} no corpo`);
    assert.ok([inHand.children[0].material].flat().every(m => m.depthTest === false), 'tratamento de sobreposição só na mão');
    assert.ok([pickup.children[0].material].flat().every(m => m.depthTest === true), 'pickup respeita profundidade da cena');
    held.dispose(); avatar.dispose(); disposeModel(pickup); inventory.dispose();
  }
});

test('lança tem haste longa, ponta própria e empunhadura com a cor do catálogo', () => {
  const definition = CATALOG.spear, model = createItemModel(view(definition));
  assert.ok(model.getObjectByName('spear-blade') instanceof Mesh, 'ponta de lança nomeada');
  assert.equal(model.getObjectByName('sword-blade'), undefined, 'não reutiliza a lâmina da espada');
  const height = root => { const bounds = new Box3().setFromObject(root); return bounds.max.y - bounds.min.y; };
  const sword = createItemModel(view(CATALOG['sword-basic']));
  assert.ok(height(model) > height(sword), 'alcance maior aparece no comprimento');
  const grips = [];
  model.traverse(part => { if (part instanceof Mesh) [part.material].flat().forEach(material => material.name === 'spear-grip' && grips.push(material)); });
  assert.equal(grips.length, 1); assert.equal(grips[0].color.getHexString(), '7a5230');
  disposeModel(model); disposeModel(sword);
});

test('armaduras e colares básicos/reforçados usam as mesmas peças no corpo e no chão', () => {
  const names = { head: ['helmet', 'hat'], chest: ['chestplate', 'tunic'], legs: ['leggings', ''], boots: ['boots', 'boots'], necklace: ['', 'necklace'] };
  for (const definition of Object.values(CATALOG).filter(d => d.slot in names)) {
    const inventory = new Inventory(new EventBus()), playerClass = definition.classes[0];
    inventory.start(playerClass, 42); inventory.equip(inventory.create(definition.id));
    const avatar = new PlayerAvatar(); avatar.build(playerClass); avatar.equip(inventory.snapshot());
    const mount = `${playerClass}-${names[definition.slot][playerClass === 'warrior' ? 0 : 1]}`;
    const pickup = createItemModel(inventory.snapshot().equipment[definition.slot]);
    assert.deepEqual(shape(avatar.root.getObjectByName(mount).children[0]), shape(pickup), definition.id);
    avatar.dispose(); disposeModel(pickup); inventory.dispose();
  }
});

test('quebrar e reparar atualiza a aparência sem acumular escurecimento nem recriar a cada frame', () => {
  const inventory = new Inventory(new EventBus()); inventory.start('warrior', 42);
  const held = new PlayerViewModel(); held.build('warrior'); held.equip(inventory.snapshot());
  const mount = held.root.getObjectByName('held-weapon'), first = mount.children[0];
  const intact = first.children[0].material.color.clone();
  const weapon = inventory.snapshot().equipment.weapon;
  let disposed = 0; first.children[0].geometry.addEventListener('dispose', () => disposed++);
  inventory.wearWeapon(weapon.id); held.equip(inventory.snapshot());
  assert.equal(mount.children[0], first, 'desgaste sem quebra reaproveita o modelo');
  for (let n = 0; n < 39; n++) inventory.wearWeapon(weapon.id);
  held.equip(inventory.snapshot());
  assert.equal(disposed, 1); assert.notEqual(mount.children[0], first);
  const broken = mount.children[0], item = inventory.snapshot().equipment.weapon;
  assert.deepEqual(broken.children[0].material.color.toArray(), intact.clone().multiplyScalar(.5).toArray());
  applyItemAppearance(broken, item); applyItemAppearance(broken, item);
  assert.deepEqual(broken.children[0].material.color.toArray(), intact.clone().multiplyScalar(.5).toArray());
  inventory.repair(1, 'weapon'); held.equip(inventory.snapshot());
  assert.deepEqual(mount.children[0].children[0].material.color.toArray(), intact.toArray());
  held.dispose(); held.dispose(); inventory.dispose();
});

test('trocar variantes no mesmo corpo substitui detalhes e preserva a camada elevada', () => {
  const inventory = new Inventory(new EventBus()); inventory.start('mage', 42);
  const avatar = new PlayerAvatar(); avatar.build('mage');
  for (const id of ['staff-fast', 'staff-impact', 'staff-basic', 'mage-chest-reinforced', 'mage-chest', 'necklace-wind', 'necklace-power']) {
    inventory.equip(inventory.create(id)); avatar.equip(inventory.snapshot());
    const definition = CATALOG[id];
    const names = { weapon: 'mage-staff', chest: 'mage-tunic', necklace: 'mage-necklace' };
    const visual = avatar.root.getObjectByName(names[definition.slot]).children[0];
    const expected = createItemModel(inventory.snapshot().equipment[definition.slot]);
    assert.deepEqual(shape(visual), shape(expected), id);
    visual.traverse(node => assert.equal(node.layers.mask, 2, 'detalhes só na câmera elevada'));
    assert.equal(avatar.root.getObjectByName(names[definition.slot]).children.length, 1, 'não acumula peças anteriores');
    disposeModel(expected);
  }
  avatar.dispose(); inventory.dispose();
});

test('machado de batalha usa lâmina metálica e cabo próprio em todas as representações', () => {
  const model = createItemModel(view(CATALOG['axe-battle']));
  assert.ok(model.getObjectByName('axe-blade') instanceof Mesh);
  let hasWoodGrip = false;
  model.traverse(part => {
    if (!(part instanceof Mesh)) return;
    for (const material of [part.material].flat())
      if (material.name === 'axe-grip') hasWoodGrip = true;
  });
  assert.ok(hasWoodGrip, 'o cabo usa sua identidade visual própria');
  disposeModel(model);
});

test('poção de velocidade cria frasco com emblema de bota isolado', () => {
  const model = createItemModel(view(CATALOG['potion-speed']));
  assert.ok(model.getObjectByName('speed-boot-emblem') instanceof Mesh);
  disposeModel(model);
});
