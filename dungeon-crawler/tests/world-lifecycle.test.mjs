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
  const firstMeshCount = meshCount(root);

  const disposed = new Map();
  const track = (resource) => {
    if (disposed.has(resource)) return;
    disposed.set(resource, 0);
    resource.addEventListener('dispose', () => disposed.set(resource, disposed.get(resource) + 1));
  };
  root.traverse((object) => {
    if (object instanceof Mesh) {
      track(object.geometry);
      const objectMaterials = Array.isArray(object.material) ? object.material : [object.material];
      for (const material of objectMaterials) {
        track(material);
        if (material.uniforms?.noiseVolume) track(material.uniforms.noiseVolume.value);
      }
    }
  });

  world.reset();
  assert.throws(() => world.getMap(), /generate/);
  assert.throws(() => world.getGenerationStats(), /gerou/);
  assert.equal(meshCount(root), 0);
  assert.ok(disposed.size >= 6);
  for (const count of disposed.values()) assert.equal(count, 1, 'cada recurso é liberado uma vez');

  world.generate(123);
  assert.equal(world.getRoot(), root);
  assert.equal(meshCount(root), firstMeshCount);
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
