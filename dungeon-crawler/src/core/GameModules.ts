import type { InventoryModule } from "../contracts/equipment";
import type { CombatSystem } from "../contracts/combat";
import type { EntitiesModule } from "../contracts/entities";
import type { EventBus } from "../contracts/event-bus";
import type { GameContext } from "../contracts/game";
import type { InputSource } from "../contracts/input";
import type { ItemsModule, Progression } from "../contracts/items";
import type { PlayerModule } from "../contracts/player";
import type { UIModule } from "../contracts/ui";
import type { WorldModule } from "../contracts/world";
import type { LightingControls } from "../contracts/presentation";

/** Todos são opcionais para permitir integração incremental e demonstrações. */
export interface GameModules {
  inventory?: InventoryModule;
  world?: WorldModule;
  player?: PlayerModule;
  enemies?: EntitiesModule;
  combat?: CombatSystem;
  items?: ItemsModule;
  progression?: Progression;
  ui?: UIModule;
  lighting?: LightingControls;
  /** Libera recursos exclusivos da composição, após o descarte dos módulos. */
  dispose?: () => void;
}

export interface GameServices extends GameContext {
  events: EventBus;
  input: InputSource;
  /** Enfileira a transição para depois das coletas; nunca troca o andar no meio do update. */
  requestNextFloor(): void;
  finishRun(outcome: "game-over" | "victory"): void;
}

/** Executada uma vez pelo Game. Aqui são construídas e injetadas as dependências. */
export type ComposeModules = (services: GameServices) => GameModules;
