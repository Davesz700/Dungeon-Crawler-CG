import type { CombatSystem } from "../src/contracts/combat";
import type { EventBus } from "../src/contracts/event-bus";
import type { Vector3 } from "three";

/** Compilação somente: comprova que chamadas inválidas não passam pela API pública. */
export function checkContracts(
  events: EventBus, combat: CombatSystem, origin: Vector3, direction: Vector3,
): void {
  events.emit("ui:start-game", { playerClass: "mage" });
  events.emit("ui:pause", undefined);
  // @ts-expect-error Nome fora do catálogo.
  events.emit("ui:unknown", undefined);
  // @ts-expect-error Classe fora das duas opções do jogo.
  events.emit("ui:start-game", { playerClass: "archer" });
  // @ts-expect-error Payload de andar não pode ser usado como vida.
  events.emit("player:health-changed", { floor: 2 });
  events.on("game:floor-changed", (payload) => {
    payload.floor.toFixed();
    // @ts-expect-error A inferência deve respeitar o evento assinado.
    payload.hp.toFixed();
  });

  const result = combat.attack({
    kind: "melee", attackerId: "player", origin, direction,
    damage: 5, range: 2, arcRadians: Math.PI / 2,
  });
  if (result.accepted && result.kind === "projectile") {
    result.projectileId.toUpperCase();
    // @ts-expect-error Disparo não possui impactos imediatos.
    result.hits;
  }
}
