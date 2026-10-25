import type { Vector3 } from "three";
import type { Damageable } from "./entity";
import type { Disposable, Initializable, PlayerClass, Resettable, Updatable } from "./game";
import type { HUDData } from "./ui";

export interface PlayerModule extends Damageable, Initializable, Updatable, Resettable, Disposable {
  readonly faction: "player";
  setPlayerClass(playerClass: PlayerClass): void;
  setPosition(position: Vector3): void;
  getHUDData(): HUDData;
}
