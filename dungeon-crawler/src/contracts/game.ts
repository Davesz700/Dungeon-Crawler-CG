import type { Scene, Camera, WebGLRenderer } from "three";

export type PlayerClass = "warrior" | "mage";

export type GameState =
  | "menu"
  | "playing"
  | "paused"
  | "game-over"
  | "victory";

export interface GameContext {
  scene: Scene;
  camera: Camera;
  renderer: WebGLRenderer;
}

export interface Updatable {
  /** Tempo em segundos, limitado pelo Core. */
  update(deltaTime: number): void;
}

export interface Initializable {
  initialize(): void;
}

export interface Resettable {
  reset(): void;
}

export interface Disposable {
  dispose(): void;
}
