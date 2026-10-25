import assert from "node:assert/strict";
import test from "node:test";
import { GameLoop } from "../src/core/GameLoop.ts";

function scheduler() {
  let id = 0;
  const callbacks = new Map();
  return {
    callbacks,
    request(callback) { callbacks.set(++id, callback); return id; },
    cancel(frameId) { callbacks.delete(frameId); },
    tick(timestamp) {
      assert.equal(callbacks.size, 1, "deve existir apenas um frame agendado");
      const [frameId, callback] = [...callbacks][0];
      callbacks.delete(frameId);
      callback(timestamp);
    },
  };
}

test("loop único, delta em segundos e limitação após aba inativa", () => {
  const frames = scheduler();
  const deltas = [];
  const loop = new GameLoop((dt) => deltas.push(dt), frames);
  loop.start();
  loop.start();
  frames.tick(1000);
  frames.tick(1016);
  frames.tick(9016);
  assert.deepEqual(deltas, [0, 0.016, 0.1]);
  loop.stop();
  assert.equal(frames.callbacks.size, 0);
  loop.start();
  frames.tick(20000);
  assert.equal(deltas.at(-1), 0);
  loop.dispose();
  assert.equal(frames.callbacks.size, 0);
});

test("parada dentro do callback e erro não deixam frames pendentes", () => {
  const frames = scheduler();
  const loop = new GameLoop(() => loop.stop(), frames);
  loop.start();
  frames.tick(0);
  assert.equal(frames.callbacks.size, 0);

  const broken = new GameLoop(() => { throw new Error("falha do módulo"); }, frames);
  broken.start();
  assert.throws(() => frames.tick(1), /falha do módulo/);
  assert.equal(frames.callbacks.size, 0);
});
