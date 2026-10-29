import type { Vector3 } from "three";
import type { HitResult } from "./combat";
import type { GameState, PlayerClass } from "./game";

export type ProjectileEndReason = "entity-hit" | "world-hit" | "max-distance";

/** Emissores devem copiar Vector3; ouvintes tratam os payloads como leitura. */
export interface GameEvents {
  "ui:start-game": { playerClass: PlayerClass };
  "ui:pause": undefined;
  "ui:resume": undefined;
  "ui:restart": undefined;
  "ui:main-menu": undefined;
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
  "game:state-changed": { state: GameState };
  "game:floor-changed": { floor: number };
}
