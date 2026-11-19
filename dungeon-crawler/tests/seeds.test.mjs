import assert from "node:assert/strict";
import test from "node:test";
import { createRunSeed, deriveFloorSeed, deriveContentSeed } from "../src/core/seeds.ts";

test("a mesma partida e o mesmo andar produzem a mesma semente", () => {
  assert.equal(deriveFloorSeed(42, 1), deriveFloorSeed(42, 1));
  assert.equal(deriveFloorSeed(0xffff_ffff, 7), deriveFloorSeed(0xffff_ffff, 7));
});

test("andares e partidas diferentes produzem sementes diferentes", () => {
  assert.notEqual(deriveFloorSeed(42, 1), deriveFloorSeed(42, 2));
  assert.notEqual(deriveFloorSeed(42, 1), deriveFloorSeed(43, 1));
  assert.notEqual(deriveFloorSeed(42, 1), deriveFloorSeed(42, 9));
});

test("sementes são uint32 e entradas inválidas são normalizadas", () => {
  for (const seed of [deriveFloorSeed(0, 1), deriveFloorSeed(-1, 3), deriveFloorSeed(Number.NaN, 2)]) {
    assert.ok(Number.isInteger(seed));
    assert.ok(seed >= 0 && seed <= 0xffff_ffff);
  }
  assert.equal(deriveFloorSeed(7, 0), deriveFloorSeed(7, 1));
  assert.equal(deriveFloorSeed(7, -3), deriveFloorSeed(7, 1));
});

test("createRunSeed retorna uint32", () => {
  const seed = createRunSeed();
  assert.ok(Number.isInteger(seed));
  assert.ok(seed >= 0 && seed <= 0xffff_ffff);
});

test("conteúdos têm fluxos reproduzíveis e independentes derivados da partida", () => {
  const first = deriveFloorSeed(42, 1);
  const second = deriveFloorSeed(43, 1);
  assert.equal(deriveContentSeed(first, "items"), deriveContentSeed(first, "items"));
  assert.notEqual(deriveContentSeed(first, "items"), deriveContentSeed(first, "enemies"));
  for (const content of ["items", "enemies"]) {
    assert.notEqual(deriveContentSeed(first, content), deriveContentSeed(second, content));
    assert.notEqual(deriveContentSeed(first, content), deriveContentSeed(deriveFloorSeed(42, 2), content));
  }
});
