import { Enemy } from "./Enemy.ts";
import { createSlimeModel } from "./models/createSlimeModel.ts";

/** Inimigo fraco e baixo. Valores provisórios até o balanceamento (ARCHITECTURE §14). */
export class Slime extends Enemy {
  constructor(id: string) {
    super(id, { maxHp: 30, collider: { radius: 0.45, height: 0.7 } }, createSlimeModel());
  }
}
