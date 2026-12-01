import type { EnemyKind } from "../contracts/entities";
import type { Enemy } from "./Enemy.ts";
import type { EnemyTextures } from "./models/EnemyTextures.ts";
import { Slime } from "./Slime.ts";
import { Zombie } from "./Zombie.ts";

type EnemyConstructor = new (id: string, textures?: EnemyTextures, floor?: number) => Enemy;

/**
 * Classe de cada tipo do catálogo. A classe só liga a definição de `catalog.ts`
 * ao modelo 3D; regras e números ficam no catálogo. `Record<EnemyKind, …>` exige
 * uma classe para cada tipo do contrato.
 */
const ENEMY_CLASSES: Readonly<Record<EnemyKind, EnemyConstructor>> = { zombie: Zombie, slime: Slime };

/** Cria um inimigo do tipo `kind` com a dificuldade do andar `floor`. */
export function createEnemy(kind: EnemyKind, id: string, textures?: EnemyTextures, floor = 1): Enemy {
  return new ENEMY_CLASSES[kind](id, textures, floor);
}
