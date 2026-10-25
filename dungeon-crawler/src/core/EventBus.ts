import type { EventBus as EventBusContract, EventHandler } from "../contracts/event-bus";
import type { GameEvents } from "../contracts/events";

export class EventBus implements EventBusContract {
  private readonly listeners = new Map<keyof GameEvents, Set<EventHandler<never>>>();

  emit<K extends keyof GameEvents>(event: K, payload: GameEvents[K]): void {
    const handlers = this.listeners.get(event);
    if (!handlers) return;

    // Inscrições feitas durante a publicação só participam da próxima emissão.
    for (const handler of [...handlers]) {
      // on() guarda cada handler apenas sob a chave do seu payload.
      if (handlers.has(handler)) (handler as EventHandler<GameEvents[K]>)(payload);
    }
  }

  on<K extends keyof GameEvents>(event: K, handler: EventHandler<GameEvents[K]>): () => void {
    const handlers = this.listeners.get(event) ?? new Set<EventHandler<never>>();
    this.listeners.set(event, handlers);
    // Cada inscrição é independente, mesmo quando usa a mesma função.
    const subscription: EventHandler<GameEvents[K]> = (payload) => handler(payload);
    handlers.add(subscription);
    return () => { handlers.delete(subscription); };
  }

  dispose(): void {
    for (const handlers of this.listeners.values()) handlers.clear();
    this.listeners.clear();
  }
}
