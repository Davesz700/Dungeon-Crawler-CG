import assert from "node:assert/strict";
import test from "node:test";
import { EventBus } from "../src/core/EventBus.ts";
import { GameStateManager } from "../src/core/GameState.ts";

test("transições válidas emitem uma vez; transições inválidas não alteram o estado", () => {
  const events = new EventBus();
  const states = new GameStateManager(events);
  const seen = [];
  events.on("game:state-changed", ({ state }) => {
    assert.equal(states.state, state);
    seen.push(state);
  });
  assert.equal(states.state, "menu");
  assert.equal(states.transition("paused"), false);
  assert.equal(states.transition("playing"), true);
  assert.equal(states.transition("playing"), false);
  assert.equal(states.transition("paused"), true);
  assert.equal(states.transition("playing"), true);
  assert.equal(states.transition("game-over"), true);
  assert.equal(states.transition("paused"), false);
  assert.equal(states.transition("playing"), true);
  assert.equal(states.transition("victory"), true);
  assert.equal(states.transition("playing"), true);
  assert.deepEqual(seen, ["playing", "paused", "playing", "game-over", "playing", "victory", "playing"]);
});
