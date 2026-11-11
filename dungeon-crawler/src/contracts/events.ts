import type { Vector3 } from "three";
import type { HitResult } from "./combat";
import type { GameState, PlayerClass } from "./game";
import type { ItemType } from "./items";
import type { CameraMode, LightId, LightingState } from "./presentation";

export type ProjectileEndReason = "entity-hit" | "world-hit" | "max-distance";

/** Emissores devem copiar Vector3; ouvintes tratam os payloads como leitura. */
export interface GameEvents {
  "ui:start-game": { playerClass: PlayerClass };
  "ui:pause": undefined;
  "ui:resume": undefined;
  "ui:restart": undefined;
  "ui:main-menu": undefined;
  "ui:toggle-camera": undefined;
  "ui:set-light": { id: LightId; enabled: boolean };
  "ui:reset-lights": undefined;
  "view:camera-changed": { mode: CameraMode };
  "world:lighting-changed": LightingState;
  "combat:hit": {
    attackerId: string;
    projectileId?: string;
    hit: HitResult;
    position: Vector3;
  };
  "combat:projectile-ended": {
    projectileId: string;
    reason: ProjectileEndReason;
    position: Vector3;
    targetId?: string;
  };
  "entity:died": { entityId: string };
  "player:health-changed": { hp: number; maxHp: number };
  "item:collected": { itemId: string; name: string; type: ItemType };
  "game:state-changed": { state: GameState };
  /** seed é a semente usada para gerar o andar; null quando não há World. */
  "game:floor-changed": { floor: number; seed: number | null };
}
