import { BoxGeometry, Color, CylinderGeometry, ExtrudeGeometry, LatheGeometry, Mesh, MeshStandardMaterial, Shape, SphereGeometry, TorusGeometry, Vector2, type Group } from 'three';
import type { ItemView } from '../../contracts/equipment';
import { createArmorModel, createBattleAxeModel, createNecklaceModel, createShieldModel, createSpearModel, createStaffModel, createSwordModel } from './EquipmentModels.ts';
import { ModelBuilder } from './ModelBuilder.ts';
import { addItemDetails, createPotionModel, createVariantStaff } from './VariantModels.ts';

/** Aplica o estado do exemplar sem alterar os dados nem compartilhar recursos com outro item. */
export function applyItemAppearance(model: Group, item: ItemView): void {
  const d = item.definition, broken = item.durability === 0;
  model.userData.definitionId = d.id;
  model.scale.y = d.weapon?.kind === 'melee' && d.visual?.bladeScale === undefined ? d.weapon.range / 2 : d.id === 'staff-impact' ? 1.1 : d.id === 'staff-fast' ? .9 : 1;
  const blade = model.getObjectByName('sword-blade');
  if (blade) blade.scale.y = d.visual?.bladeScale ?? 1;
  model.traverse(object => {
    if (!(object instanceof Mesh)) return;
    for (const material of Array.isArray(object.material) ? object.material : [object.material]) {
      if (!(material instanceof MeshStandardMaterial)) continue;
      material.userData.itemBaseColor ??= material.color.getHex();
      material.userData.itemBaseEmissive ??= material.emissive.getHex();
      material.color.setHex(material.userData.itemBaseColor);
      material.emissive.setHex(material.userData.itemBaseEmissive);
      if ((material.name === 'sword-grip' || material.name === 'spear-grip') && d.visual?.gripColor) material.color.set(d.visual.gripColor);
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
    b.mesh(b.root, new BoxGeometry(.045, .075, .02), gold, .145, .24, .145);
    for (const side of [-1, 1]) b.mesh(b.root, new BoxGeometry(.025, .09, .025), gold, side * .075, .36, 0);
    b.mesh(b.root, new BoxGeometry(.175, .025, .025), gold, 0, .405, 0);
    const metal = b.material('#c4d2d8', .4, .65, 'weapons/metal.jpg');
    const toolGrip = b.material('#b5773f', .9, 0, 'weapons/wood.jpg');
    // Ferramentas cruzadas na frente da caixa, em planos próximos para manter o volume.
    const hammer = b.group('repair-hammer', b.root, 0, .25, .18);
    hammer.rotation.z = -.65;
    b.mesh(hammer, new CylinderGeometry(.014, .017, .30, 8), toolGrip);
    b.mesh(hammer, new BoxGeometry(.17, .065, .065), metal, 0, .145, 0);
    b.mesh(hammer, new BoxGeometry(.045, .08, .08), metal, -.075, .145, 0);
    const saw = b.group('repair-saw', b.root, 0, .25, .225);
    saw.rotation.z = .65;
    const outline = new Shape().moveTo(-.045, -.025).lineTo(.045, -.025).lineTo(.025, .23).lineTo(-.025, .23);
    for (let i = 0; i < 7; i++) {
      const y = .22 - i * .033, x = -.025 - (.23 - y) * .075;
      outline.lineTo(x - .014, y).lineTo(x, y - .016);
    }
    outline.lineTo(-.045, -.025).closePath();
    const blade = new ExtrudeGeometry(outline, { depth: .012, bevelEnabled: false, steps: 1 });
    blade.translate(0, 0, -.006);
    b.mesh(saw, blade, metal);
    // Cabo vazado do serrote.
    for (const side of [-1, 1]) b.mesh(saw, new BoxGeometry(.022, .105, .035), toolGrip, side * .043, -.08, 0);
    b.mesh(saw, new BoxGeometry(.10, .022, .035), toolGrip, 0, -.13, 0);
    b.mesh(saw, new BoxGeometry(.10, .022, .035), toolGrip, 0, -.03, 0);
  } else return createPotionModel(item);
  return b.root;
}

function createRingModel(item: ItemView): Group {
  const b = new ModelBuilder();
  const style = item.definition.visual?.ringStyle;
  if (style === 'emerald-band' || style === 'red-bull-band' || style === 'purple-star-band' || style === 'red-scope-band' || style === 'green-shield-band') {
    const strength = style === 'red-bull-band';
    const haste = style === 'purple-star-band';
    const accuracy = style === 'red-scope-band';
    const ward = style === 'green-shield-band';
    const band = b.group(strength ? 'strength-band' : haste ? 'haste-band' : accuracy ? 'accuracy-band' : ward ? 'ward-band' : 'vitality-band');
    band.rotation.x = .55;
    const profile = [[.069, -.025], [.083, -.025], [.087, -.021], [.087, .021], [.083, .025], [.069, .025], [.065, .021], [.065, -.021], [.069, -.025]];
    b.mesh(band, new LatheGeometry(profile.map(([r, y]) => new Vector2(r, y)), 32), b.material('#efbf42', .28, .75));
    const stripe = b.material(strength || accuracy ? '#c71926' : haste ? '#782ab7' : '#079b63', .2, .1);
    const stripeProfile = [[.0865, -.010], [.0885, -.010], [.089, -.008], [.089, .008], [.0885, .010], [.0865, .010], [.0865, -.010]];
    b.mesh(band, new LatheGeometry(stripeProfile.map(([r, y]) => new Vector2(r, y)), 32), stripe).name = strength || accuracy ? 'red-stripe' : haste ? 'purple-stripe' : 'emerald-stripe';
    if (strength) {
      // Silhueta frontal de touro: chifres erguidos, orelhas e focinho largo.
      const bull = new Shape().moveTo(-.012, .010)
        .lineTo(-.023, .014).lineTo(-.026, .024).lineTo(-.019, .019)
        .lineTo(-.014, .017).lineTo(-.009, .011).lineTo(.009, .011)
        .lineTo(.014, .017).lineTo(.019, .019).lineTo(.026, .024)
        .lineTo(.023, .014).lineTo(.012, .010).lineTo(.021, .005)
        .lineTo(.013, -.001).lineTo(.010, -.018).lineTo(.006, -.023)
        .lineTo(-.006, -.023).lineTo(-.010, -.018).lineTo(-.013, -.001)
        .lineTo(-.021, .005).closePath();
      const emblem = new ExtrudeGeometry(bull, { depth: .0025, bevelEnabled: true, bevelSize: .0005, bevelThickness: .0005, bevelSegments: 1, steps: 1 });
      b.mesh(band, emblem, b.material('#08090b', .65), 0, 0, .090).name = 'black-bull-emblem';
    }
    if (haste) {
      const star = new Shape().moveTo(0, .024)
        .quadraticCurveTo(.004, .004, .024, 0)
        .quadraticCurveTo(.004, -.004, 0, -.024)
        .quadraticCurveTo(-.004, -.004, -.024, 0)
        .quadraticCurveTo(-.004, .004, 0, .024).closePath();
      const emblem = new ExtrudeGeometry(star, { depth: .0025, bevelEnabled: true, bevelSize: .0005, bevelThickness: .0005, bevelSegments: 1, steps: 1, curveSegments: 8 });
      b.mesh(band, emblem, b.material('#f35cb4', .25, .15), 0, 0, .090).name = 'pink-star-emblem';
    }
    if (accuracy) {
      const reticle = b.group('scope-reticle', band, 0, 0, .091);
      const black = b.material('#08090b', .65);
      b.mesh(reticle, new TorusGeometry(.022, .0015, 6, 32), black);
      b.mesh(reticle, new BoxGeometry(.058, .002, .002), black);
      b.mesh(reticle, new BoxGeometry(.002, .058, .002), black);
      for (const offset of [-.015, -.010, .010, .015]) {
        b.mesh(reticle, new BoxGeometry(.006, .001, .002), black, 0, offset, .0005);
        b.mesh(reticle, new BoxGeometry(.001, .006, .002), black, offset, 0, .0005);
      }
    }
    if (ward) {
      const shield = new Shape().moveTo(0, .026).lineTo(.022, .018)
        .lineTo(.020, -.005).quadraticCurveTo(.014, -.020, 0, -.029)
        .quadraticCurveTo(-.014, -.020, -.020, -.005).lineTo(-.022, .018).closePath();
      const rim = new ExtrudeGeometry(shield, { depth: .003, bevelEnabled: true, bevelSize: .001, bevelThickness: .001, bevelSegments: 1, steps: 1, curveSegments: 5 });
      b.mesh(band, rim, b.material('#079b63', .55), 0, 0, .090).name = 'shield-emblem';
    }
    return b.root;
  }
  b.mesh(b.root, new TorusGeometry(.085, .018, 6, 12), b.material('#c59b54', .4, .6));
  b.mesh(b.root, new SphereGeometry(.035, 6, 4), b.material('#92c9b6', .25, .2), 0, .09, 0);
  return b.root;
}

/** Fonte visual única: usados pelo pickup, pela arma em primeira pessoa e pelo corpo. */
export function createItemModel(item: ItemView): Group {
  const d = item.definition;
  let model: Group;
  if (d.category === 'consumable') model = createConsumableModel(item);
  else if (d.visual?.modelStyle === 'fast-staff' || d.visual?.modelStyle === 'impact-staff') model = createVariantStaff(d.visual.modelStyle === 'impact-staff');
  else if (d.visual?.modelStyle === 'battle-axe') model = createBattleAxeModel();
  else if (d.visual?.modelStyle === 'spear') model = createSpearModel();
  else if (d.weapon) model = d.weapon.kind === 'melee' ? createSwordModel() : createStaffModel();
  else if (d.slot === 'shield') model = createShieldModel();
  else if (d.slot === 'ring') model = createRingModel(item);
  else if (d.slot === 'necklace') model = createNecklaceModel();
  else if (d.slot) model = createArmorModel(d.classes.includes('warrior') ? 'warrior' : 'mage', d.slot);
  else throw new Error(`Item sem modelo: ${d.id}`);
  model.name = `${d.id}-model`;
  addItemDetails(model, item);
  applyItemAppearance(model, item);
  return model;
}
