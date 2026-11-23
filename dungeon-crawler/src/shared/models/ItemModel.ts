import { BoxGeometry, Color, CylinderGeometry, Mesh, MeshStandardMaterial, SphereGeometry, TorusGeometry, type Group } from 'three';
import type { ItemView } from '../../contracts/equipment';
import { createArmorModel, createNecklaceModel, createShieldModel, createStaffModel, createSwordModel } from './EquipmentModels.ts';
import { ModelBuilder } from './ModelBuilder.ts';

/** Aplica o estado do exemplar sem alterar os dados nem compartilhar recursos com outro item. */
export function applyItemAppearance(model: Group, item: ItemView): void {
  const d = item.definition, broken = item.durability === 0;
  model.userData.definitionId = d.id;
  model.scale.y = d.weapon?.kind === 'melee' ? d.weapon.range / 2 : d.id === 'staff-impact' ? 1.1 : d.id === 'staff-fast' ? .9 : 1;
  model.traverse(object => {
    if (!(object instanceof Mesh)) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!(material instanceof MeshStandardMaterial)) continue;
      material.userData.itemBaseColor ??= material.color.getHex();
      material.userData.itemBaseEmissive ??= material.emissive.getHex();
      material.color.setHex(material.userData.itemBaseColor);
      material.emissive.setHex(material.userData.itemBaseEmissive);
      if (material.name === 'item-crystal' && d.slot === 'necklace') {
        material.color.set(d.color);
        material.emissive.set(d.color);
      }
      if (broken) {
        material.color.multiplyScalar(.5);
        material.emissive.multiplyScalar(.5);
      } else if (d.id.endsWith('-reinforced')) {
        material.color.lerp(new Color('#d3b96f'), .25);
      }
    }
  });
}

function createConsumableModel(item: ItemView): Group {
  const b = new ModelBuilder(), d = item.definition;
  if (d.effect === 'repair') {
    const wood = b.material('#67503b', .9, 0, 'weapons/leather.avif');
    const gold = b.material(d.color, .5, .5);
    b.mesh(b.root, new BoxGeometry(.38, .24, .25), wood, 0, .15, 0);
    b.mesh(b.root, new BoxGeometry(.4, .055, .27), gold, 0, .29, 0);
    b.mesh(b.root, new BoxGeometry(.06, .085, .02), gold, 0, .24, .145);
    for (const side of [-1, 1]) b.mesh(b.root, new BoxGeometry(.025, .09, .025), gold, side * .075, .36, 0);
    b.mesh(b.root, new BoxGeometry(.175, .025, .025), gold, 0, .405, 0);
  } else {
    const liquid = b.material(d.color, .5, 0, 'items/liquid.png');
    const neck = b.material('#a8c3bb', .35, .1);
    const cork = b.material('#886440', .95);
    b.mesh(b.root, new CylinderGeometry(.14, .19, .4, 10), liquid, 0, .23, 0);
    b.mesh(b.root, new CylinderGeometry(.06, .07, .15, 8), neck, 0, .49, 0);
    b.mesh(b.root, new CylinderGeometry(.065, .065, .04, 8), cork, 0, .585, 0);
  }
  return b.root;
}

function createRingModel(): Group {
  const b = new ModelBuilder();
  b.mesh(b.root, new TorusGeometry(.085, .018, 6, 12), b.material('#c59b54', .4, .6));
  b.mesh(b.root, new SphereGeometry(.035, 6, 4), b.material('#92c9b6', .25, .2), 0, .09, 0);
  return b.root;
}

/** Fonte visual única: usados pelo pickup, pela arma em primeira pessoa e pelo corpo. */
export function createItemModel(item: ItemView): Group {
  const d = item.definition;
  let model: Group;
  if (d.category === 'consumable') model = createConsumableModel(item);
  else if (d.weapon) model = d.weapon.kind === 'melee' ? createSwordModel() : createStaffModel();
  else if (d.slot === 'shield') model = createShieldModel();
  else if (d.slot === 'ring') model = createRingModel();
  else if (d.slot === 'necklace') model = createNecklaceModel();
  else if (d.slot) model = createArmorModel(d.classes.includes('warrior') ? 'warrior' : 'mage', d.slot);
  else throw new Error(`Item sem modelo: ${d.id}`);
  model.name = `${d.id}-model`;
  applyItemAppearance(model, item);
  return model;
}
