import type { Damageable } from "./entity";
import type { Disposable, Initializable, Resettable, Updatable } from "./game";
import type { WorldMap } from "./world";

export interface EntitiesModule extends Initializable, Updatable, Resettable, Disposable {
  spawn(map: WorldMap, floor: number): void;
  /** Inimigos iniciais do andar. Spawns posteriores usam o CombatSystem injetado. */
  getTargets(): readonly Damageable[];
}
