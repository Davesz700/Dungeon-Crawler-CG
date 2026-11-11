import assert from "node:assert/strict";
import test from "node:test";
import { Vector3 } from "three";
import { DungeonMap } from "../src/world/DungeonMap.ts";

const WIDTH = 8;
const HEIGHT = 8;
const CELL = 2;

function wallLayout() {
  const cells = new Uint8Array(WIDTH * HEIGHT).fill(1);
  for (let z = 0; z < HEIGHT; z++) cells[z * WIDTH + 3] = 0;
  return {
    width: WIDTH,
    height: HEIGHT,
    cellSize: CELL,
    cells,
    rooms: [],
    edges: [],
    spawn: { x: 1, y: 1 },
    exit: { x: 6, y: 6 },
    valid: true,
    violations: [],
    metrics: {
      walkable: 0,
      reachable: 0,
      connectivity: 1,
      coverage: 0.35,
      roomCount: 1,
      spawnExitDistance: 10,
      maxDistance: 10,
      distanceRatio: 1,
      extraEdges: 0,
      compactness: 1,
      roomSizeDeviation: 0,
    },
  };
}

test("isWalkable respeita limites, índices inteiros e células de parede", () => {
  const map = new DungeonMap(wallLayout(), 3);
  assert.equal(map.isWalkable(0, 0), true);
  assert.equal(map.isWalkable(3, 4), false);
  assert.equal(map.isWalkable(-1, 0), false);
  assert.equal(map.isWalkable(0, -1), false);
  assert.equal(map.isWalkable(WIDTH, 0), false);
  assert.equal(map.isWalkable(0, HEIGHT), false);
  assert.equal(map.isWalkable(0.5, 0), false);
  assert.equal(map.isWalkable(0, 1.5), false);
});

test("canOccupy trata paredes, bordas e raio zero", () => {
  const map = new DungeonMap(wallLayout(), 3);
  assert.equal(map.canOccupy(new Vector3(3, 0, 3), 0.4), true);
  assert.equal(map.canOccupy(new Vector3(7, 0, 4), 0.4), false);
  assert.equal(map.canOccupy(new Vector3(5.7, 0, 4), 0.4), false);
  assert.equal(map.canOccupy(new Vector3(5.5, 0, 4), 0.4), true);
  assert.equal(map.canOccupy(new Vector3(0.2, 0, 4), 0.4), false);
  assert.equal(map.canOccupy(new Vector3(0, 0, 0), 0), true);
  assert.equal(map.canOccupy(new Vector3(7, 0, 4), 0), false);
  assert.equal(map.canOccupy(new Vector3(3, 0, 3), -1), false);
  assert.equal(map.canOccupy(new Vector3(Number.NaN, 0, 3), 0.4), false);
});

test("sweepSphere encontra o primeiro impacto e não atravessa paredes", () => {
  const map = new DungeonMap(wallLayout(), 3);
  const hit = map.sweepSphere(new Vector3(2, 1.5, 4), new Vector3(10, 1.5, 4), 0.3);
  assert.ok(hit);
  assert.ok(Math.abs(hit.distance - 3.7) < 1e-6, `distância ${hit.distance}`);
  assert.ok(Math.abs(hit.position.x - 5.7) < 1e-6);
  assert.equal(Math.abs(hit.position.z - 4) < 1e-6, true);

  assert.equal(map.sweepSphere(new Vector3(2, 1.5, 2), new Vector3(2, 1.5, 10), 0.3), null);
  assert.equal(map.sweepSphere(new Vector3(2, 10, 4), new Vector3(10, 10, 4), 0.3), null);

  const longHit = map.sweepSphere(new Vector3(1, 1.5, 4), new Vector3(15, 1.5, 4), 0.3);
  assert.ok(longHit);
  assert.ok(longHit.distance > 4 && longHit.distance < 5.5);

  const inside = map.sweepSphere(new Vector3(7, 1.5, 4), new Vector3(7, 1.5, 4), 0);
  assert.ok(inside);
  assert.equal(inside.distance, 0);
});

test("spawn e saída são cópias independentes", () => {
  const map = new DungeonMap(wallLayout(), 3);
  const spawn = map.getSpawnPoint();
  spawn.x = 999;
  assert.equal(map.getSpawnPoint().x, 3);
  const exit = map.getExitPoint();
  exit.z = 999;
  assert.equal(map.getExitPoint().z, 13);
});

test("raio da saída acompanha o tamanho da célula", () => {
  const map = new DungeonMap(wallLayout(), 3);
  assert.equal(map.exitRadius, CELL * 0.4);
});
