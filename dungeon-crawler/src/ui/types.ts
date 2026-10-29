import type { GameState, PlayerClass } from "../contracts/game";
import type { HUDData } from "../contracts/ui";

export interface UIState {
  screen: GameState;
  floor: number;
  playerClass: PlayerClass;
  hud: HUDData | null;
  kills: number;
}

export const initialUIState: UIState = {
  screen: "menu",
  floor: 1,
  playerClass: "warrior",
  hud: null,
  kills: 0,
};

export interface UIActions {
  startGame(playerClass: PlayerClass): void;
  pause(): void;
  resume(): void;
  restart(): void;
  mainMenu(): void;
}
