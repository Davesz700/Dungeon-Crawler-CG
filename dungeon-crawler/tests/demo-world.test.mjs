import assert from "node:assert/strict";
import test from "node:test";
import { Mesh } from "three";
import { DemoWorld } from "../src/demo/DemoWorld.ts";

test("demo mantém root estável, retorna cópias e libera geometrias e materiais", () => {
  const world = new DemoWorld();
  world.initialize();
  const root = world.getRoot();
  const map = world.getMap();
  const spawn = map.getSpawnPoint();
  spawn.x = 500;
  assert.equal(map.getSpawnPoint().x, 10);
  let geometries = 0;
  let materials = 0;
  root.traverse((object) => {
    if (object instanceof Mesh) {
      object.geometry.addEventListener("dispose", () => geometries++);
      object.material.addEventListener("dispose", () => materials++);
    }
  });
  world.reset();
  assert.equal(geometries, 2);
  assert.equal(materials, 2);
  assert.equal(root.children.length, 0);
  assert.throws(() => world.getMap(), /generate/);
  world.generate();
  assert.equal(world.getRoot(), root);
  assert.equal(root.children.length, 4);
  world.dispose();
  assert.equal(root.children.length, 0);
});
