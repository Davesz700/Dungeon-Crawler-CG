import { BoxGeometry, Group } from 'three';
import { ModelBuilder } from './ModelBuilder.ts';
import { createArmorModel, createShieldModel, createSwordModel } from '../../shared/models/EquipmentModels.ts';

/** Frente em +Z, sola em Y=0; cada peça usa o mesmo modelo do item no cenário. */
export function createWarriorModel(): Group {
  const b = new ModelBuilder();
  b.root.name = 'warrior-model';
  const skin = b.material('#bd9274');
  b.mesh(b.root, new BoxGeometry(.13, .13, .14), skin, 0, 1.45, 0);
  b.mesh(b.root, new BoxGeometry(.28, .29, .27), skin, 0, 1.64, .015);
  for (const side of [-1, 1]) b.mesh(b.root, new BoxGeometry(.13, .12, .14), skin, side * .34, .75, .03);
  for (const [slot, name] of [['head', 'helmet'], ['chest', 'chestplate'], ['legs', 'leggings'], ['boots', 'boots']] as const) {
    b.group(`warrior-${name}`).add(createArmorModel('warrior', slot));
  }
  const sword = b.group('warrior-sword', b.root, -.36, .77, .19);
  sword.rotation.z = -.18;
  sword.scale.setScalar(1.4);
  sword.add(createSwordModel());
  const shield = b.group('warrior-shield', b.root, .39, .93, .18);
  shield.scale.setScalar(1.45);
  shield.add(createShieldModel());
  return b.root;
}
