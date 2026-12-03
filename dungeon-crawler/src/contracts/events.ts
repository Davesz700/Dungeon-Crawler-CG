import type { InventoryAction, InventorySnapshot, InventoryOverlay } from "./equipment";
import type { Vector3 } from "three";
import type { HitResult } from "./combat";
import type { EnemyKind } from "./entities";
import type { GameState, PlayerClass } from "./game";
import type { ItemType } from "./items";
import type { CameraMode, LightId, LightingState } from "./presentation";

export type ProjectileEndReason = "entity-hit" | "world-hit" | "max-distance";

/** Emissores devem copiar Vector3; ouvintes tratam os payloads como leitura. */
export interface GameEvents {
  "ui:inventory-action": InventoryAction;
  "inventory:changed": InventorySnapshot;
  "inventory:overlay": InventoryOverlay;
  "item:focus": { name: string | null; };
  "game:notice": { message: string; };
  "ui:start-game": { playerClass: PlayerClass; };
  "ui:set-music-volume": { volume: number; };
  "audio:music-volume-changed": { volume: number; };
  "ui:pause": undefined;
  "ui:resume": undefined;
  "ui:restart": undefined;
  "ui:main-menu": undefined;
  "ui:toggle-camera": undefined;
  "ui:set-light": { id: LightId; enabled: boolean; };
  "ui:reset-lights": undefined;
  "view:camera-changed": { mode: CameraMode; };
  "player:attack": { kind: "melee" | "projectile"; };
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
  "entity:died": { entityId: string; };
  /**
   * Inimigo derrotado, uma vez por inimigo (emitido por Entities, junto de entity:died).
   * `killerId` vem do combat:hit fatal; null se a morte não veio do Combat.
   * Pontuação: quem soma é Progression/Core; quem exibe é a UI.
   */
  "enemy:defeated": {
    entityId: string;
    kind: EnemyKind;
    points: number;
    killerId: string | null;
    floor: number;
    position: Vector3;
  };
  /**
   * Ataque inimigo: `windup` quando começa a preparação (aviso) e `strike` quando o golpe sai.
   * Emitido por Entities; útil para sons e feedback visual.
   */
  "enemy:attack": { entityId: string; kind: EnemyKind; phase: "windup" | "strike"; position: Vector3; };
  /** Golpe inimigo defendido pelo escudo: o inimigo recua atordoado (emitido por Entities). */
  "enemy:blocked": { entityId: string; kind: EnemyKind; targetId: string; position: Vector3; };
  /** Reforço surgindo do chão durante o andar (emitido por Entities). */
  "enemy:reinforcement": { entityId: string; kind: EnemyKind; position: Vector3; };
  /** Andar sem inimigos vivos, uma vez por andar (emitido por Entities). */
  "enemies:floor-cleared": { floor: number; defeated: number; };
  "player:health-changed": { hp: number; maxHp: number; };
  "item:collected": { itemId: string; name: string; type: ItemType; };
  "game:state-changed": { state: GameState; };
  "game:score-changed": { score: number; };
  /** seed é a semente usada para gerar o andar; null quando não há World. */
  "game:floor-changed": { floor: number; seed: number | null; };
}
