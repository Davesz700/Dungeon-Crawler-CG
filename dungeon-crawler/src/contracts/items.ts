import type { InteractionRay, ItemInteraction } from "./equipment";
import type { Disposable, Initializable, Resettable, Updatable } from "./game";
import type { WorldMap } from "./world";

export type ItemType = "weapon" | "potion" | "armor" | "accessory" | "repair";

export interface Item {
  readonly id: string;
  readonly name: string;
  readonly type: ItemType;
}

export interface ItemCollector {
  collect(item: Item): boolean;
}

export interface Progression extends Resettable {
  getCurrentFloor(): number;
  advanceFloor(): void;
}
/** A coleta usa ItemCollector injetado e solicita a troca de andar ao Core. */
export interface ItemsModule extends Initializable, Updatable, Resettable, Disposable {
  populate(map: WorldMap, floor: number): void;
  interact?(ray: InteractionRay): ItemInteraction | null;
  confirmSwap?(id: string): boolean;
  dropStack?(index: number): boolean;
}
