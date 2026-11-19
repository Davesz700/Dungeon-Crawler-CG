import type { GameState, PlayerClass } from "../contracts/game";
import type { HUDData } from "../contracts/ui";
import type { CameraMode, LightId, LightingState } from "../contracts/presentation";

export interface UIState {
  screen: GameState;
  floor: number;
  /** Semente do andar atual; null fora de uma partida com World. */
  seed: number | null;
  playerClass: PlayerClass;
  hud: HUDData | null;
  kills: number;
  score: number;
  cameraMode: CameraMode;
  lighting: LightingState;
  floorBanner: number | null;
  notification: string | null;
}

export const initialUIState: UIState = {
  screen: "menu",
  floor: 1,
  seed: null,
  playerClass: "warrior",
  hud: null,
  kills: 0,
  score: 0,
  cameraMode: "first-person",
  lighting: { hemisphere: true, directional: true, point: true },
  floorBanner: null,
  notification: null,
};

export interface UIActions {
  startGame(playerClass: PlayerClass): void;
  pause(): void;
  resume(): void;
  restart(): void;
  mainMenu(): void;
  toggleCamera(): void;
  setLight(id: LightId, enabled: boolean): void;
  resetLights(): void;
}
