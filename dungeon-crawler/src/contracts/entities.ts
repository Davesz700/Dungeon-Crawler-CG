import type { Damageable } from "./entity";
import type { Disposable, Initializable, Resettable, Updatable } from "./game";
import type { WorldMap } from "./world";

/** Tipos de inimigo comuns; usado em eventos de pontuação. */
export type EnemyKind = "zombie" | "slime";

export interface EntitiesModule extends Initializable, Updatable, Resettable, Disposable {
  spawn(map: WorldMap, floor: number): void;
  /** Inimigos iniciais do andar. Spawns posteriores usam o CombatSystem injetado. */
  getTargets(): readonly Damageable[];
}
