import type { Disposable, GameState, Initializable, Updatable } from "./game";

export interface HUDData {
  hp: number;
  maxHp: number;
  resource: number;
  maxResource: number;
  equippedItem: string;
}

export interface UIModule extends Initializable, Updatable, Disposable {
  showMenu(): void;
  updateHUD(data: HUDData): void;
  setGameState(state: GameState): void;
  dispose(): void;
}
