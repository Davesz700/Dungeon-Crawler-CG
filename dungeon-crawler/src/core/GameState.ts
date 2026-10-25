import type { EventBus } from "../contracts/event-bus";
import type { GameState } from "../contracts/game";

const transitions: Record<GameState, readonly GameState[]> = {
  menu: ["playing"],
  playing: ["paused", "game-over", "victory", "menu"],
  paused: ["playing", "game-over", "menu"],
  "game-over": ["playing", "menu"],
  victory: ["playing", "menu"],
};

export class GameStateManager {
  private current: GameState = "menu";
  private readonly events: EventBus;

  constructor(events: EventBus) {
    this.events = events;
  }

  get state(): GameState {
    return this.current;
  }

  transition(next: GameState): boolean {
    if (!transitions[this.current].includes(next)) return false;
    this.current = next;
    this.events.emit("game:state-changed", { state: next });
    return true;
  }
}
