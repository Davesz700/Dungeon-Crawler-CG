import { BoxGeometry, CylinderGeometry, Group } from "three";
import { ModelBuilder } from "./ModelBuilder.ts";

/** Frente em +Z, sola em Y=0; peças separadas para futura representação dos equipamentos. */
export function createWarriorModel(): Group {
  const b = new ModelBuilder();
  b.root.name = "warrior-model";
  const steel = b.material("#9da9ae", 0.45, 0.65, "weapons/metal.jpg");
  const darkSteel = b.material("#43545e", 0.6, 0.45);
  const leather = b.material("#67503b", 0.9, 0, "weapons/leather.avif");
  const cloth = b.material("#715347", 0.95, 0, "enemies/zombie-cloth.png");
  const skin = b.material("#bd9274");
  const gold = b.material("#c59b54", 0.45, 0.55);
  const black = b.material("#18232b");

  const legs = b.group("warrior-leggings");
  const boots = b.group("warrior-boots");
  for (const side of [-1, 1]) {
    b.mesh(legs, new BoxGeometry(0.19, 0.57, 0.22), cloth, side * 0.135, 0.59, 0);
    b.mesh(legs, new BoxGeometry(0.20, 0.17, 0.09), steel, side * 0.135, 0.58, 0.12);
    b.mesh(boots, new BoxGeometry(0.22, 0.28, 0.29), leather, side * 0.135, 0.14, 0.035);
    b.mesh(boots, new BoxGeometry(0.23, 0.10, 0.34), darkSteel, side * 0.135, 0.05, 0.06);
  }
  const chest = b.group("warrior-chestplate");
  b.mesh(chest, new BoxGeometry(0.49, 0.55, 0.30), steel, 0, 1.13, 0);
  b.mesh(chest, new BoxGeometry(0.055, 0.39, 0.025), gold, 0, 1.16, 0.165);
  b.mesh(chest, new BoxGeometry(0.48, 0.09, 0.33), leather, 0, 0.89, 0);
  b.mesh(chest, new BoxGeometry(0.10, 0.10, 0.025), gold, 0, 0.89, 0.18);
  for (const side of [-1, 1]) {
    b.mesh(chest, new BoxGeometry(0.21, 0.17, 0.34), darkSteel, side * 0.33, 1.33, 0);
    b.mesh(chest, new BoxGeometry(0.15, 0.40, 0.18), cloth, side * 0.34, 1.04, 0);
    b.mesh(chest, new BoxGeometry(0.17, 0.17, 0.20), steel, side * 0.34, 0.88, 0.01);
    b.mesh(chest, new BoxGeometry(0.13, 0.12, 0.14), skin, side * 0.34, 0.75, 0.03);
  }
  b.mesh(b.root, new BoxGeometry(0.13, 0.13, 0.14), skin, 0, 1.45, 0);
  b.mesh(b.root, new BoxGeometry(0.28, 0.29, 0.27), skin, 0, 1.64, 0.015);
  const helmet = b.group("warrior-helmet");
  b.mesh(helmet, new BoxGeometry(0.34, 0.12, 0.33), steel, 0, 1.80, 0);
  for (const side of [-1, 1]) b.mesh(helmet, new BoxGeometry(0.055, 0.27, 0.30), steel, side * 0.155, 1.66, 0);
  b.mesh(helmet, new BoxGeometry(0.29, 0.055, 0.025), black, 0, 1.70, 0.164);
  b.mesh(helmet, new BoxGeometry(0.04, 0.20, 0.04), steel, 0, 1.66, 0.18);

  const sword = b.group("warrior-sword", b.root, -0.36, 0.77, 0.19);
  sword.rotation.z = -0.18;
  b.mesh(sword, new CylinderGeometry(0.025, 0.025, 0.14, 8), leather);
  b.mesh(sword, new BoxGeometry(0.25, 0.04, 0.06), gold, 0, 0.10, 0);
  b.mesh(sword, new BoxGeometry(0.065, 0.60, 0.025), steel, 0, 0.42, 0);
  const tip = b.mesh(sword, new CylinderGeometry(0, 0.046, 0.12, 4), steel, 0, 0.78, 0);
  tip.rotation.y = Math.PI / 4;
  const shield = b.group("warrior-shield", b.root, 0.39, 0.93, 0.18);
  const wood = b.material("#ad8b61", 0.9, 0, "weapons/wood.jpg");
  for (const [radius, depth, material, z] of [[0.29, 0.065, darkSteel, 0], [0.25, 0.075, wood, 0.02], [0.07, 0.11, steel, 0.06]] as const) {
    const disk = b.mesh(shield, new CylinderGeometry(radius, radius, depth, 12), material, 0, 0, z);
    disk.rotation.x = Math.PI / 2;
  }
  return b.root;
}
