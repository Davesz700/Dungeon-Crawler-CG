import { BoxGeometry, CylinderGeometry, ExtrudeGeometry, OctahedronGeometry, Shape, SphereGeometry, TorusGeometry, type Group } from 'three';
import type { ItemView } from '../../contracts/equipment';
import { ModelBuilder } from './ModelBuilder.ts';

export function createVariantStaff(impact: boolean): Group {
  const b = new ModelBuilder();
  const wood = b.material(impact ? '#514038' : '#b9a47c', .85, 0, 'weapons/wood.jpg', .42, 3);
  const gold = b.material('#d8b65e', .4, .5);
  const crystal = b.material(impact ? '#f47c42' : '#54e3b2', .22, .1);
  crystal.name = 'item-crystal';
  crystal.emissive.set(impact ? '#db4819' : '#1aa878');
  crystal.emissiveIntensity = .7;
  b.mesh(b.root, new CylinderGeometry(impact ? .025 : .014, impact ? .03 : .018, .9, 8), wood, 0, .2, 0);
  for (const y of [0, .1, .55]) b.mesh(b.root, new CylinderGeometry(impact ? .033 : .022, impact ? .033 : .022, .025, 8), gold, 0, y, 0);
  b.mesh(b.root, new OctahedronGeometry(impact ? .085 : .055), crystal, 0, .68, 0).scale.y = impact ? .85 : 1.35;
  if (impact) {
    for (const side of [-1, 1]) {
      b.mesh(b.root, new BoxGeometry(.025, .13, .035), gold, side * .075, .65, 0);
      b.mesh(b.root, new BoxGeometry(.035, .025, .035), gold, side * .06, .72, 0);
    }
    b.mesh(b.root, new BoxGeometry(.15, .025, .06), gold, 0, .59, 0);
  } else {
    const collar = b.mesh(b.root, new TorusGeometry(.055, .008, 6, 12), gold, 0, .63, 0);
    collar.rotation.x = Math.PI / 2;
    for (const side of [-1, 1]) {
      const leaf = b.mesh(b.root, new OctahedronGeometry(.025), crystal, side * .045, .60, 0);
      leaf.scale.set(.6, 1.6, .6); leaf.rotation.z = -side * .55;
    }
  }
  return b.root;
}

export function createPotionModel(item: ItemView): Group {
  const b = new ModelBuilder(), mana = item.definition.effect === 'mana', speed = item.definition.effect === 'speed';
  const liquid = b.material(item.definition.color, .45, 0, 'items/liquid.png');
  const neck = b.material('#a8c3bb', .35, .1), cork = b.material('#886440', .95);
  if (mana) {
    const body = b.mesh(b.root, new OctahedronGeometry(.21), liquid, 0, .24, 0);
    body.scale.set(.8, 1.1, .8);
  } else b.mesh(b.root, new SphereGeometry(.18, 12, 8), liquid, 0, .23, 0).scale.y = 1.1;
  b.mesh(b.root, new CylinderGeometry(.055, .065, .15, 8), neck, 0, .46, 0);
  b.mesh(b.root, new CylinderGeometry(.06, .06, .04, 8), cork, 0, .55, 0);
  const label = b.material(mana ? '#ebd16d' : speed ? '#ffe8a3' : '#fff0db', .65);
  if (mana) {
    const bolt = new Shape().moveTo(.015, .07).lineTo(-.04, -.005).lineTo(-.005, -.005)
      .lineTo(-.02, -.07).lineTo(.04, .015).lineTo(.005, .015).closePath();
    b.mesh(b.root, new ExtrudeGeometry(bolt, { depth: .008, bevelEnabled: false }), label, 0, .25, .15);
  } else if (speed) {
    const boot = new Shape().moveTo(-.045, .062).lineTo(.012, .062).lineTo(.012, -.002)
      .lineTo(.058, -.018).lineTo(.062, -.045).lineTo(-.004, -.045)
      .lineTo(-.010, -.034).lineTo(-.022, -.034).lineTo(-.024, -.045).lineTo(-.048, -.045).closePath();
    b.mesh(b.root, new ExtrudeGeometry(boot, { depth: .012, bevelEnabled: false }), label, 0, .24, .175).name = 'speed-boot-emblem';
  } else {
    b.mesh(b.root, new BoxGeometry(.035, .13, .012), label, 0, .25, .177);
    b.mesh(b.root, new BoxGeometry(.11, .035, .012), label, 0, .25, .177);
  }
  return b.root;
}

/** Adornos pertencem ao próprio modelo e seguem sua limpeza e aparência de quebra. */
export function addItemDetails(model: Group, item: ItemView): void {
  const d = item.definition, style = d.visual?.modelStyle;
  if (!style || style === 'spear' || style === 'fast-staff' || style === 'impact-staff') return;
  const b = new ModelBuilder();
  b.root.name = 'item-details';
  const gold = b.material('#dfc371', .4, .5);
  const steel = () => b.material('#a8bdc7', .45, .6, 'weapons/metal.jpg');
  if (style === 'reinforced-armor') {
    const mage = d.classes.includes('mage');
    if (d.slot === 'head') {
      if (mage) {
        for (const side of [-1, 1]) b.mesh(b.root, new OctahedronGeometry(.03), gold, side * .12, 1.85, .20);
        b.mesh(b.root, new OctahedronGeometry(.045), b.material('#94d9ff', .25), 0, 1.89, .23);
      } else {
        b.mesh(b.root, new BoxGeometry(.055, .10, .35), gold, 0, 1.88, 0);
        for (const side of [-1, 1]) b.mesh(b.root, new BoxGeometry(.045, .14, .04), steel(), side * .11, 1.65, .18);
      }
    } else if (d.slot === 'chest') {
      if (mage) {
        for (const side of [-1, 1]) {
          b.mesh(b.root, new BoxGeometry(.035, .38, .025), gold, side * .15, 1.18, .165);
          b.mesh(b.root, new OctahedronGeometry(.035), b.material('#94d9ff', .25), side * .15, .42, .30);
        }
      } else {
        b.mesh(b.root, new BoxGeometry(.36, .28, .045), steel(), 0, 1.15, .18);
        for (const side of [-1, 1]) b.mesh(b.root, new BoxGeometry(.24, .045, .37), gold, side * .33, 1.43, 0);
      }
    } else if (d.slot === 'legs') {
      for (const side of [-1, 1]) {
        b.mesh(b.root, new BoxGeometry(.21, .23, .04), steel(), side * .135, .73, .135);
        b.mesh(b.root, new BoxGeometry(.22, .04, .04), gold, side * .135, .58, .18);
      }
    } else if (d.slot === 'boots') {
      for (const side of [-1, 1]) {
        b.mesh(b.root, new BoxGeometry(.23, .065, .32), mage ? gold : steel(), side * .13, .07, .055);
        b.mesh(b.root, new BoxGeometry(.24, .035, .32), gold, side * .13, mage ? .21 : .27, .035);
      }
    }
  } else if (style === 'wind-necklace') {
    for (const side of [-1, 1]) {
      const wing = new Shape().moveTo(0, 0).lineTo(side * .10, .07).lineTo(side * .08, .015)
        .lineTo(side * .04, -.015).closePath();
      b.mesh(b.root, new ExtrudeGeometry(wing, { depth: .012, bevelEnabled: false }), gold, side * .025, 1.17, .20);
    }
  } else if (style === 'power-necklace') {
    const frame = b.mesh(b.root, new TorusGeometry(.066, .012, 6, 4), gold, 0, 1.16, .21);
    frame.rotation.z = Math.PI / 4;
    const gem = b.material('#ed653c', .25, .1); gem.name = 'item-crystal';
    b.mesh(b.root, new OctahedronGeometry(.06), gem, 0, 1.16, .23);
  }
  model.add(b.root);
}
