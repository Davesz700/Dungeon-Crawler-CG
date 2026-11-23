import { BoxGeometry, ConeGeometry, CylinderGeometry, Group, SphereGeometry, TorusGeometry } from "three";
import { ModelBuilder } from "./ModelBuilder.ts";

/** Mago com túnica, chapéu, botas, cajado e colar; frente em +Z e base em Y=0. */
export function createMageModel(): Group {
  const b = new ModelBuilder();
  b.root.name = "mage-model";
  const robe = b.material("#55476f", 0.95, 0, "enemies/zombie-cloth.png");
  const trim = b.material("#bc9859", 0.55, 0.35);
  const leather = b.material("#44382f", 0.95, 0, "weapons/leather.avif");
  const skin = b.material("#c19a7b");
  const dark = b.material("#293039");
  const hair = b.material("#cec9bd");
  const crystal = b.material("#7fc8ff", 0.3);
  crystal.emissive.set("#3aa0ff");
  crystal.emissiveIntensity = 0.8;

  const boots = b.group("mage-boots");
  for (const side of [-1, 1]) b.mesh(boots, new BoxGeometry(0.20, 0.22, 0.30), leather, side * 0.13, 0.11, 0.035);
  const tunic = b.group("mage-tunic");
  b.mesh(tunic, new CylinderGeometry(0.22, 0.37, 0.78, 8), robe, 0, 0.60, 0);
  b.mesh(tunic, new CylinderGeometry(0.35, 0.37, 0.055, 8), trim, 0, 0.24, 0);
  b.mesh(tunic, new BoxGeometry(0.44, 0.48, 0.29), robe, 0, 1.17, 0);
  b.mesh(tunic, new BoxGeometry(0.05, 0.80, 0.025), trim, 0, 0.96, 0.18);
  b.mesh(tunic, new BoxGeometry(0.46, 0.075, 0.32), leather, 0, 0.96, 0);
  for (const side of [-1, 1]) {
    const sleeve = b.mesh(tunic, new CylinderGeometry(0.11, 0.15, 0.48, 8), robe, side * 0.31, 1.12, 0);
    sleeve.rotation.z = side * 0.14;
    b.mesh(tunic, new BoxGeometry(0.12, 0.13, 0.13), skin, side * 0.35, 0.83, 0.03);
  }
  b.mesh(b.root, new BoxGeometry(0.13, 0.12, 0.14), skin, 0, 1.45, 0);
  b.mesh(b.root, new BoxGeometry(0.28, 0.28, 0.27), skin, 0, 1.63, 0);
  for (const side of [-1, 1]) b.mesh(b.root, new BoxGeometry(0.035, 0.035, 0.02), dark, side * 0.065, 1.66, 0.143);
  const beard = b.mesh(b.root, new ConeGeometry(0.12, 0.24, 4), hair, 0, 1.45, 0.14);
  beard.rotation.z = Math.PI;
  const hat = b.group("mage-hat");
  b.mesh(hat, new CylinderGeometry(0.34, 0.34, 0.055, 12), robe, 0, 1.79, 0);
  const crown = b.mesh(hat, new ConeGeometry(0.24, 0.43, 8), robe, 0.025, 2.02, 0);
  crown.rotation.z = -0.12;
  b.mesh(hat, new CylinderGeometry(0.225, 0.24, 0.06, 8), trim, 0, 1.84, 0);
  const necklace = b.group("mage-necklace");
  const chain = b.mesh(necklace, new TorusGeometry(0.12, 0.012, 6, 12), trim, 0, 1.31, 0.17);
  chain.scale.y = 1.25;
  const pendant = b.mesh(necklace, new SphereGeometry(0.045, 6, 4), crystal, 0, 1.16, 0.19);
  pendant.scale.y = 1.3;
  const staff = b.group("mage-staff", b.root, -0.37, 0.80, 0.15);
  const wood = b.material("#a3825e", 0.9, 0, "weapons/wood.jpg");
  b.mesh(staff, new CylinderGeometry(0.025, 0.035, 1.45, 8), wood, 0, 0.02, 0);
  b.mesh(staff, new CylinderGeometry(0.06, 0.035, 0.13, 8), trim, 0, 0.76, 0);
  b.mesh(staff, new SphereGeometry(0.105, 8, 6), crystal, 0, 0.89, 0);
  return b.root;
}
