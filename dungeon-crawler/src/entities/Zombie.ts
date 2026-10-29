import { Enemy } from "./Enemy.ts";
import { createZombieModel, ZOMBIE_HEIGHT } from "./models/createZombieModel.ts";

/** Inimigo lento e resistente. Valores provisórios até o balanceamento (ARCHITECTURE §14). */
export class Zombie extends Enemy {
  constructor(id: string) {
    super(id, { maxHp: 60, collider: { radius: 0.35, height: ZOMBIE_HEIGHT } }, createZombieModel());
  }
}
