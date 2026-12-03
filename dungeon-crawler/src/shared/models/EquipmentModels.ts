import { BoxGeometry, ConeGeometry, CylinderGeometry, ExtrudeGeometry, Shape, SphereGeometry, TorusGeometry, type Group } from 'three';
import type { EquipmentSlot } from '../../contracts/equipment';
import type { PlayerClass } from '../../contracts/game';
import { ModelBuilder } from './ModelBuilder.ts';

/** Pivô no punho: a mesma geometria e os mesmos UVs são usados na mão e no chão. */
export function createSwordModel(): Group {
  const b = new ModelBuilder();
  const blade = b.material('#e6ebf0', .3, .8, 'weapons/metal.jpg', .12, 1.8);
  const guard = b.material('#d4a73a', .4, .7, 'weapons/metal.jpg', .6, .1);
  const grip = b.material('#ffffff', .9);
  grip.name = 'sword-grip';
  const width = .035, length = .55, thickness = .012, tipLength = .10;
  const outline = new Shape()
    .moveTo(-width / 2, 0).lineTo(width / 2, 0)
    .lineTo(width / 2, length - tipLength).lineTo(0, length)
    .lineTo(-width / 2, length - tipLength).closePath();
  const geometry = new ExtrudeGeometry(outline, { depth: thickness, bevelEnabled: false, steps: 1 });
  geometry.translate(0, 0, -thickness / 2);
  // UVs normalizadas nas faces largas, na base e nas laterais da lâmina.
  const positions = geometry.getAttribute('position'), normals = geometry.getAttribute('normal'), uvs = geometry.getAttribute('uv');
  for (let i = 0; i < positions.count; i++) {
    const x = (positions.getX(i) + width / 2) / width;
    const y = positions.getY(i) / length;
    const z = (positions.getZ(i) + thickness / 2) / thickness;
    if (Math.abs(normals.getZ(i)) > .5) uvs.setXY(i, x, y);
    else if (Math.abs(normals.getY(i)) > .99) uvs.setXY(i, x, z);
    else uvs.setXY(i, z, y);
  }
  b.mesh(b.root, geometry, blade, 0, .055, 0).name = 'sword-blade';
  b.mesh(b.root, new BoxGeometry(.17, .025, .04), guard, 0, .05, 0);
  b.mesh(b.root, new CylinderGeometry(.016, .016, .1, 8), grip, 0, -.01, 0).name = 'sword-grip';
  return b.root;
}

export function createBattleAxeModel(): Group {
  const b = new ModelBuilder();
  const handle = b.material('#b5773f', .9, 0, 'weapons/wood.jpg', .25, 2.8);
  handle.name = 'axe-grip';
  const metal = b.material('#c4d2d8', .35, .65, 'weapons/metal.jpg', .8, .8);
  b.mesh(b.root, new CylinderGeometry(.018, .022, .56, 8), handle, 0, .18, 0);

  const outline = new Shape()
    .moveTo(-.07, -.04).lineTo(.04, -.04)
    .lineTo(.16, .02).lineTo(.18, .12)
    .lineTo(.13, .20).lineTo(.02, .18)
    .lineTo(-.04, .11).closePath();
  const blade = new ExtrudeGeometry(outline, { depth: .025, bevelEnabled: true, bevelSize: .006, bevelThickness: .004, bevelSegments: 1, steps: 1 });
  blade.translate(0, 0, -.0125);
  b.mesh(b.root, blade, metal, -.02, .43, 0).name = 'axe-blade';
  b.mesh(b.root, new BoxGeometry(.09, .035, .055), metal, 0, .47, 0);
  return b.root;
}

/** Pivô na empunhadura; haste longa e ponta de folha distinguem a lança da espada. */
export function createSpearModel(): Group {
  const b = new ModelBuilder();
  const wood = b.material('#ffffff', .85, 0, 'weapons/wood.jpg', .35, 2.6);
  const metal = b.material('#e6ebf0', .32, .75, 'weapons/metal.jpg', .25, 1.1);
  const grip = b.material('#67503b', .9, 0, 'weapons/leather.avif');
  grip.name = 'spear-grip';
  b.mesh(b.root, new CylinderGeometry(.014, .017, .56, 8), wood, 0, .13, 0);
  b.mesh(b.root, new CylinderGeometry(.019, .019, .11, 8), grip, 0, .02, 0);
  b.mesh(b.root, new CylinderGeometry(.021, .018, .035, 8), metal, 0, -.155, 0);
  b.mesh(b.root, new CylinderGeometry(.023, .019, .045, 8), metal, 0, .395, 0);
  const width = .05, length = .15, thickness = .014;
  const outline = new Shape()
    .moveTo(0, 0).lineTo(width / 2, .05).lineTo(width / 2, .09)
    .lineTo(0, length).lineTo(-width / 2, .09).lineTo(-width / 2, .05).closePath();
  const geometry = new ExtrudeGeometry(outline, { depth: thickness, bevelEnabled: false, steps: 1 });
  geometry.translate(0, 0, -thickness / 2);
  // UVs normalizadas nas faces largas, na base e nas laterais da ponta.
  const positions = geometry.getAttribute('position'), normals = geometry.getAttribute('normal'), uvs = geometry.getAttribute('uv');
  for (let i = 0; i < positions.count; i++) {
    const x = (positions.getX(i) + width / 2) / width;
    const y = positions.getY(i) / length;
    const z = (positions.getZ(i) + thickness / 2) / thickness;
    if (Math.abs(normals.getZ(i)) > .5) uvs.setXY(i, x, y);
    else if (Math.abs(normals.getY(i)) > .99) uvs.setXY(i, x, z);
    else uvs.setXY(i, z, y);
  }
  b.mesh(b.root, geometry, metal, 0, .42, 0).name = 'spear-blade';
  return b.root;
}

export function createShieldModel(): Group {
  const b = new ModelBuilder();
  const rim = b.material('#ffffff', .8, 0, 'weapons/wood.jpg', 4.2, .12);
  const face = b.material('#ffffff', .8, 0, 'weapons/wood.jpg', 1.33, 1.33);
  const disk = b.mesh(b.root, new CylinderGeometry(.2, .2, .035, 20), [rim, face, face]);
  disk.rotation.x = Math.PI / 2;
  const metal = b.material('#e6ebf0', .35, .4, 'weapons/metal.jpg', .4, .4);
  const boss = b.mesh(b.root, new CylinderGeometry(.06, .06, .05, 12), metal, 0, 0, .01);
  boss.rotation.x = Math.PI / 2;
  return b.root;
}

export function createStaffModel(): Group {
  const b = new ModelBuilder();
  const wood = b.material('#ffffff', .85, 0, 'weapons/wood.jpg', .42, 3);
  const orb = b.material('#7fc8ff', .2);
  orb.name = 'item-crystal';
  orb.emissive.set('#3aa0ff');
  orb.emissiveIntensity = 1;
  b.mesh(b.root, new CylinderGeometry(.018, .022, .9, 8), wood, 0, .2, 0);
  b.mesh(b.root, new SphereGeometry(.055, 16, 12), orb, 0, .68, 0);
  return b.root;
}

/** Peças em coordenadas locais do corpo; o pickup apenas centraliza a peça. */
export function createArmorModel(playerClass: PlayerClass, slot: EquipmentSlot): Group {
  const b = new ModelBuilder();
  if (playerClass === 'warrior') {
    const steel = () => b.material('#9da9ae', .45, .65, 'weapons/metal.jpg');
    const darkSteel = () => b.material('#43545e', .6, .45);
    const leather = () => b.material('#67503b', .9, 0, 'weapons/leather.avif');
    const cloth = () => b.material('#715347', .95, 0, 'enemies/zombie-cloth.png');
    const gold = () => b.material('#c59b54', .45, .55);
    if (slot === 'head') {
      b.mesh(b.root, new BoxGeometry(.34, .12, .33), steel(), 0, 1.80, 0);
      for (const side of [-1, 1]) b.mesh(b.root, new BoxGeometry(.055, .27, .30), steel(), side * .155, 1.66, 0);
      b.mesh(b.root, new BoxGeometry(.29, .055, .025), b.material('#18232b'), 0, 1.70, .164);
      b.mesh(b.root, new BoxGeometry(.04, .20, .04), steel(), 0, 1.66, .18);
    } else if (slot === 'chest') {
      b.mesh(b.root, new BoxGeometry(.49, .55, .30), steel(), 0, 1.13, 0);
      b.mesh(b.root, new BoxGeometry(.055, .39, .025), gold(), 0, 1.16, .165);
      b.mesh(b.root, new BoxGeometry(.48, .09, .33), leather(), 0, .89, 0);
      b.mesh(b.root, new BoxGeometry(.10, .10, .025), gold(), 0, .89, .18);
      for (const side of [-1, 1]) {
        b.mesh(b.root, new BoxGeometry(.21, .17, .34), darkSteel(), side * .33, 1.33, 0);
        b.mesh(b.root, new BoxGeometry(.15, .40, .18), cloth(), side * .34, 1.04, 0);
        b.mesh(b.root, new BoxGeometry(.17, .17, .20), steel(), side * .34, .88, .01);
      }
    } else for (const side of [-1, 1]) {
      if (slot === 'legs') {
        b.mesh(b.root, new BoxGeometry(.19, .57, .22), cloth(), side * .135, .59, 0);
        b.mesh(b.root, new BoxGeometry(.20, .17, .09), steel(), side * .135, .58, .12);
      } else if (slot === 'boots') {
        b.mesh(b.root, new BoxGeometry(.22, .28, .29), leather(), side * .135, .14, .035);
        b.mesh(b.root, new BoxGeometry(.23, .10, .34), darkSteel(), side * .135, .05, .06);
      }
    }
  } else {
    const robe = () => b.material('#55476f', .95, 0, 'enemies/zombie-cloth.png');
    const trim = () => b.material('#bc9859', .55, .35);
    const leather = () => b.material('#44382f', .95, 0, 'weapons/leather.avif');
    if (slot === 'head') {
      b.mesh(b.root, new CylinderGeometry(.34, .34, .055, 12), robe(), 0, 1.79, 0);
      const crown = b.mesh(b.root, new ConeGeometry(.24, .43, 8), robe(), .025, 2.02, 0);
      crown.rotation.z = -.12;
      b.mesh(b.root, new CylinderGeometry(.225, .24, .06, 8), trim(), 0, 1.84, 0);
    } else if (slot === 'chest') {
      b.mesh(b.root, new CylinderGeometry(.22, .37, .78, 8), robe(), 0, .60, 0);
      b.mesh(b.root, new CylinderGeometry(.35, .37, .055, 8), trim(), 0, .24, 0);
      b.mesh(b.root, new BoxGeometry(.44, .48, .29), robe(), 0, 1.17, 0);
      b.mesh(b.root, new BoxGeometry(.05, .80, .025), trim(), 0, .96, .18);
      b.mesh(b.root, new BoxGeometry(.46, .075, .32), leather(), 0, .96, 0);
      for (const side of [-1, 1]) {
        const sleeve = b.mesh(b.root, new CylinderGeometry(.11, .15, .48, 8), robe(), side * .31, 1.12, 0);
        sleeve.rotation.z = side * .14;
      }
    } else if (slot === 'boots') {
      for (const side of [-1, 1]) b.mesh(b.root, new BoxGeometry(.20, .22, .30), leather(), side * .13, .11, .035);
    }
  }
  return b.root;
}

export function createNecklaceModel(): Group {
  const b = new ModelBuilder();
  const gold = b.material('#bc9859', .55, .35);
  const crystal = b.material('#7fc8ff', .3);
  crystal.name = 'item-crystal';
  crystal.emissive.set('#3aa0ff');
  crystal.emissiveIntensity = .8;
  const chain = b.mesh(b.root, new TorusGeometry(.12, .012, 6, 12), gold, 0, 1.31, .17);
  chain.scale.y = 1.25;
  const pendant = b.mesh(b.root, new SphereGeometry(.045, 6, 4), crystal, 0, 1.16, .19);
  pendant.scale.y = 1.3;
  return b.root;
}
