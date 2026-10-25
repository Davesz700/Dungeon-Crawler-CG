import type { GameEvents } from "./events";

export type EventHandler<T> = (payload: T) => void;

export interface EventBus {
  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void;
  on<K extends keyof GameEvents>(
    event: K,
    handler: EventHandler<GameEvents[K]>,
  ): () => void;
}
