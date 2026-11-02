import assert from "node:assert/strict";
import test from "node:test";
import { Mesh, Vector3 } from "three";
import { FixedWorld } from "../src/world/FixedWorld.ts";

test("luzes independentes preservam estado na geração e restauram valores iniciais", () => {
  const world = new FixedWorld();
  world.initialize();
  const ids = ["hemisphere", "directional", "point"];
  for (const id of ids) {
    world.setLightEnabled(id, false);
    assert.equal(world.getRoot().getObjectByName(`light-${id}`).visible, false);
    assert.equal(world.getLightingState()[id], false);
  }
  world.setLightEnabled("point", true);
  world.generate();
  assert.deepEqual(world.getLightingState(), { hemisphere: false, directional: false, point: true });
  for (const id of ids) assert.equal(world.getRoot().getObjectByName(`light-${id}`).visible, id === "point");
  world.resetLighting();
  for (const id of ids) assert.equal(world.getRoot().getObjectByName(`light-${id}`).visible, true);
  const copy = world.getLightingState();
  copy.point = false;
  assert.equal(world.getLightingState().point, true);
  const near = world.getRoot().getObjectByName("crate-4-4");
  const far = world.getRoot().getObjectByName("crate-4-1");
  assert.equal(near.geometry, far.geometry);
  assert.equal(near.material, far.material);
  assert.equal(near.rotation.y, far.rotation.y);
  world.dispose();
});

test("World fixo mantém root estável, retorna cópias e libera geometrias e materiais", () => {
  const world = new FixedWorld();
  world.initialize();
  const root = world.getRoot();
  const map = world.getMap();
  const spawn = map.getSpawnPoint();
  spawn.x = 500;
  assert.equal(map.getSpawnPoint().x, 11);
  const resources = new Set();
  const disposed = new Set();
  root.traverse((object) => {
    if (object instanceof Mesh) {
      for (const resource of [object.geometry, object.material]) {
        if (resources.has(resource)) continue;
        resources.add(resource);
        resource.addEventListener("dispose", () => disposed.add(resource));
      }
    }
  });
  const children = root.children.length;
  world.reset();
  assert.ok(resources.size > 0);
  assert.equal(disposed.size, resources.size);
  assert.equal(root.children.length, 0);
  assert.throws(() => world.getMap(), /generate/);
  world.generate();
  assert.equal(world.getRoot(), root);
  assert.equal(root.children.length, children);
  world.dispose();
  assert.equal(root.children.length, 0);
});

test("World fixo bloqueia paredes e obstáculos e mantém spawn e saída caminháveis", () => {
  const world = new FixedWorld();
  world.initialize();
  const map = world.getMap();
  const cell = (point) => [Math.floor(point.x / map.cellSize), Math.floor(point.z / map.cellSize)];
  assert.ok(map.isWalkable(...cell(map.getSpawnPoint())));
  assert.ok(map.isWalkable(...cell(map.getExitPoint())));
  assert.equal(map.isWalkable(0, 0), false);
  assert.equal(map.isWalkable(2, 3), false);
  assert.equal(map.isWalkable(-1, 4), false);
  assert.equal(map.isWalkable(1.5, 1), false);
  assert.ok(map.canOccupy(new Vector3(3, 0, 3), 0.4));
  assert.equal(map.canOccupy(new Vector3(2.2, 0, 3), 0.4), false);
  world.dispose();
});

test("sweepSphere do World fixo encontra a parede no segmento e ignora caminho livre", () => {
  const world = new FixedWorld();
  world.initialize();
  const map = world.getMap();
  const hit = map.sweepSphere(new Vector3(11, 1, 15), new Vector3(11, 1, -5), 0.2);
  assert.ok(hit);
  assert.ok(hit.distance > 12 && hit.distance < 13.5);
  assert.equal(map.sweepSphere(new Vector3(9, 1, 15), new Vector3(9, 1, 13), 0.2), null);
  world.dispose();
});
