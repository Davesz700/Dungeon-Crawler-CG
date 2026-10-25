import assert from "node:assert/strict";
import test from "node:test";
import { EventBus } from "../src/core/EventBus.ts";

test("publica de forma síncrona, em ordem e apenas para o evento correto", () => {
  const events = new EventBus();
  const calls = [];
  events.on("game:floor-changed", ({ floor }) => calls.push(`a:${floor}`));
  events.on("game:floor-changed", ({ floor }) => calls.push(`b:${floor}`));
  events.on("ui:pause", () => calls.push("pause"));
  events.emit("game:floor-changed", { floor: 2 });
  assert.deepEqual(calls, ["a:2", "b:2"]);
});

test("desinscreve de forma idempotente e mantém inscrições independentes", () => {
  const events = new EventBus();
  let calls = 0;
  const handler = () => calls++;
  const off = events.on("ui:pause", handler);
  events.on("ui:pause", handler);
  off();
  off();
  events.emit("ui:pause", undefined);
  assert.equal(calls, 1);
  events.dispose();
  events.emit("ui:pause", undefined);
  assert.equal(calls, 1);
});

test("lida com inscrição e remoção de listeners durante a publicação", () => {
  const events = new EventBus();
  const calls = [];
  let offSecond = () => {};
  const offFirst = events.on("ui:pause", () => {
    calls.push("first");
    offSecond();
    events.on("ui:pause", () => calls.push("new"));
  });
  offSecond = events.on("ui:pause", () => calls.push("second"));
  events.emit("ui:pause", undefined);
  assert.deepEqual(calls, ["first"]);
  offFirst();
  events.emit("ui:pause", undefined);
  assert.deepEqual(calls, ["first", "new"]);
});
