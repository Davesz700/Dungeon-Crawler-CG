import assert from "node:assert/strict";
import test from "node:test";
import { PlayerVitals } from "../src/player/PlayerVitals.ts";
import { CLASS_STATS } from "../src/player/PlayerClass.ts";

test("cura aplica apenas o necessário, limita ao máximo e ignora valores inválidos", () => {
  const vitals = new PlayerVitals();
  vitals.refill(CLASS_STATS.warrior);
  vitals.takeDamage(100);
  assert.equal(vitals.hp, 20);

  assert.equal(vitals.heal(25), 25);
  assert.equal(vitals.hp, 45);
  assert.equal(vitals.heal(1000), 75);
  assert.equal(vitals.hp, 120);
  assert.equal(vitals.heal(10), 0);
  assert.equal(vitals.heal(Number.NaN), 0);
  assert.equal(vitals.heal(-5), 0);
});

test("cura não ressuscita um Player morto", () => {
  const vitals = new PlayerVitals();
  vitals.refill(CLASS_STATS.mage);
  vitals.takeDamage(1000);
  assert.equal(vitals.isAlive, false);
  assert.equal(vitals.heal(50), 0);
  assert.equal(vitals.hp, 0);
});
