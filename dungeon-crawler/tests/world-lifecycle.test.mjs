import assert from "node:assert/strict";
import test from "node:test";
import { InstancedMesh, Mesh } from "three";
import { DungeonWorld } from "../src/world/DungeonWorld.ts";

const FAST_CONFIG = { populationSize: 8, generations: 4, stagnationLimit: 2 };

function meshCount(root) {
  let count = 0;
  root.traverse((object) => {
    if (object instanceof Mesh || object instanceof InstancedMesh) count++;
  });
  return count;
}

test("World mantém root estável, descarta o andar e permite regenerar", () => {
  const world = new DungeonWorld(FAST_CONFIG);
  assert.throws(() => world.getMap(), /generate/);
  assert.throws(() => world.getGenerationStats(), /gerou/);

  world.initialize();
  const root = world.getRoot();
  assert.equal(root.children.length, 3);

  world.generate(123);
  assert.equal(world.getRoot(), root);
  assert.equal(world.getSeed(), 123);
  const firstMap = world.getMap();
  const stats = world.getGenerationStats();
  assert.equal(stats.seed, 123);
  assert.equal(stats.bestValid, true);
  assert.ok(stats.history.length >= 2);
  assert.ok(stats.evaluations > 0);
  assert.ok(meshCount(root) >= 3);

  let geometries = 0;
  let materials = 0;
  root.traverse((object) => {
    if (object instanceof Mesh) {
      object.geometry.addEventListener("dispose", () => geometries++);
      const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of objectMaterials) material.addEventListener("dispose", () => materials++);
    }
  });

  world.reset();
  assert.throws(() => world.getMap(), /generate/);
  assert.throws(() => world.getGenerationStats(), /gerou/);
  assert.equal(meshCount(root), 0);
  assert.equal(geometries, 3);
  assert.equal(materials, 3);

  world.generate(123);
  assert.equal(world.getRoot(), root);
  assert.equal(meshCount(root), 3);
  const secondMap = world.getMap();
  assert.deepEqual(secondMap.getSpawnPoint(), firstMap.getSpawnPoint());
  assert.deepEqual(secondMap.getExitPoint(), firstMap.getExitPoint());
});

test("dispose remove o andar e é idempotente", () => {
  const world = new DungeonWorld(FAST_CONFIG);
  world.initialize();
  world.generate(7);
  const root = world.getRoot();
  world.dispose();
  world.dispose();
  assert.equal(meshCount(root), 0);
  assert.throws(() => world.getMap(), /generate/);
});
