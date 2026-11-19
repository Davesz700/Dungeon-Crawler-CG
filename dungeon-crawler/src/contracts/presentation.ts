/** Visualização da entrega de câmeras e iluminação; não altera GameState. */
export type CameraMode = "first-person" | "overview";
export type LightId = "hemisphere" | "directional" | "point";
export type LightingState = Readonly<Record<LightId, boolean>>;

export const OVERVIEW_LAYER = 1;

export interface LightingControls {
  getLightingState(): LightingState;
  setLightEnabled(id: LightId, enabled: boolean): void;
  resetLighting(): void;
}
