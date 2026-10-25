import assert from "node:assert/strict";
import test from "node:test";
import { InputManager } from "../src/core/InputManager.ts";

test("entrada tem borda de pressão, limpa no blur e remove listeners no dispose", () => {
  const target = new EventTarget();
  const input = new InputManager(target);
  const send = (type, code, repeat = false) => {
    const event = new Event(type);
    Object.defineProperty(event, "code", { value: code });
    Object.defineProperty(event, "repeat", { value: repeat });
    target.dispatchEvent(event);
  };
  send("keydown", "KeyW");
  input.update();
  assert.equal(input.isKeyDown("KeyW"), true);
  assert.equal(input.wasKeyPressed("KeyW"), true);
  send("keydown", "KeyW");
  input.update();
  assert.equal(input.wasKeyPressed("KeyW"), false);
  send("keyup", "KeyW");
  assert.equal(input.isKeyDown("KeyW"), false);
  send("keydown", "KeyW");
  target.dispatchEvent(new Event("blur"));
  input.update();
  assert.equal(input.isKeyDown("KeyW"), false);
  assert.equal(input.wasKeyPressed("KeyW"), false);
  send("keydown", "Escape");
  input.update();
  input.reset();
  send("keydown", "Escape", true);
  input.update();
  assert.equal(input.wasKeyPressed("Escape"), false, "Escape mantido não pode alternar pausa repetidamente");
  input.dispose();
  send("keydown", "KeyW");
  input.update();
  assert.equal(input.isKeyDown("KeyW"), false);
});
