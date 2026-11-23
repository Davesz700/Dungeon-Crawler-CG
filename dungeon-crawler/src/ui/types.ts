import type { InventoryAction, InventorySnapshot, InventoryOverlay } from "../contracts/equipment";
import type { GameState, PlayerClass } from "../contracts/game";
import type { HUDData } from "../contracts/ui";
import type { CameraMode, LightId, LightingState } from "../contracts/presentation";

export interface UIState {
  inventory: InventorySnapshot | null;
  overlay: InventoryOverlay;
  focus: string | null;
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
  inventory: null, overlay: { mode: null }, focus: null,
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
  inventory(action: InventoryAction): void;
  startGame(playerClass: PlayerClass): void;
  pause(): void;
  resume(): void;
  restart(): void;
  mainMenu(): void;
  toggleCamera(): void;
  setLight(id: LightId, enabled: boolean): void;
  resetLights(): void;
}
