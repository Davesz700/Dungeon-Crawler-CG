import { BoxGeometry, ConeGeometry, Group } from 'three';
import { ModelBuilder } from './ModelBuilder.ts';
import { createArmorModel, createNecklaceModel, createStaffModel } from '../../shared/models/EquipmentModels.ts';

/** Frente em +Z e base em Y=0; equipamentos compartilham suas malhas com os pickups. */
export function createMageModel(): Group {
  const b = new ModelBuilder();
  b.root.name = 'mage-model';
  const skin = b.material('#c19a7b');
  const dark = b.material('#293039');
  b.mesh(b.root, new BoxGeometry(.13, .12, .14), skin, 0, 1.45, 0);
  b.mesh(b.root, new BoxGeometry(.28, .28, .27), skin, 0, 1.63, 0);
  for (const side of [-1, 1]) {
    b.mesh(b.root, new BoxGeometry(.035, .035, .02), dark, side * .065, 1.66, .143);
    b.mesh(b.root, new BoxGeometry(.12, .13, .13), skin, side * .35, .83, .03);
  }
  const beard = b.mesh(b.root, new ConeGeometry(.12, .24, 4), b.material('#cec9bd'), 0, 1.45, .14);
  beard.rotation.z = Math.PI;
  for (const [slot, name] of [['head', 'hat'], ['chest', 'tunic'], ['boots', 'boots']] as const) {
    b.group(`mage-${name}`).add(createArmorModel('mage', slot));
  }
  b.group('mage-necklace').add(createNecklaceModel());
  const staff = b.group('mage-staff', b.root, -.37, .5325, .15);
  staff.scale.setScalar(1.75);
  staff.add(createStaffModel());
  return b.root;
}
