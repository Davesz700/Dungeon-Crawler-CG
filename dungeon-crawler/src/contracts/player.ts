import type { InteractionRay } from "./equipment";
import type { Vector3 } from "three";
import type { Damageable } from "./entity";
import type { Disposable, Initializable, PlayerClass, Resettable, Updatable } from "./game";
import type { HUDData } from "./ui";

export interface PlayerModule extends Damageable, Initializable, Updatable, Resettable, Disposable {
  readonly faction: "player";
  setPlayerClass(playerClass: PlayerClass): void;
  setPosition(position: Vector3): void;
  /** Cura até o máximo; retorna o HP efetivamente restaurado. */
  heal(amount: number): number;
  restoreResource?(amount: number): number;
  getInteractionRay?(): InteractionRay;
  getHUDData(): HUDData;
}
