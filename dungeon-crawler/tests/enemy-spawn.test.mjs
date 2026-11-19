import assert from "node:assert/strict";
import test from "node:test";
import { Group, Vector3 } from "three";
import { EventBus } from "../src/core/EventBus.ts";
import { EntitiesManager } from "../src/entities/EntitiesManager.ts";
import {
  DEFAULT_SPAWN_RULES, eligibleCells, floorComposition, planSpawns, seededRandom,
} from "../src/entities/spawn/EnemySpawner.ts";
import { CellKind, SpawnGrid } from "../src/entities/spawn/SpawnGrid.ts";
import { DungeonWorld } from "../src/world/DungeonWorld.ts";

/** Mapa a partir de texto (linhas = Z): `#` parede, `.` chão, `P` spawn do Player, `E` saída. */
function textMap(rows, cellSize = 2) {
  const find = (ch) => {
    for (let z = 0; z < rows.length; z++) {
      const x = rows[z].indexOf(ch);
      if (x >= 0) return new Vector3((x + 0.5) * cellSize, 0, (z + 0.5) * cellSize);
    }
    throw new Error(`sem ${ch}`);
  };
  const walk = (x, z) => rows[z] !== undefined && rows[z][x] !== undefined && rows[z][x] !== "#";
  return {
    width: rows[0].length, height: rows.length, cellSize, exitRadius: cellSize * 0.4,
    isWalkable: walk,
    canOccupy: (p, r) => walk(Math.floor(p.x / cellSize), Math.floor(p.z / cellSize)) && r < cellSize,
    sweepSphere: () => null,
    getSpawnPoint: () => find("P"),
    getExitPoint: () => find("E"),
  };
}

// Três salas: a inicial (esquerda), uma do meio e a da saída, ligadas por corredores de 1 célula.
const ROWS = [
  "#####################",
  "#....#######....#####",
  "#.P..........E..#####",
  "#....###.###....#####",
  "#....###.###....#####",
  "########.###.....####",
  "#####......#.....####",
  "#####......#######..#",
  "#####...............#",
  "#....###.###....#####",
];

test("seed injetada muda o spawn no mesmo mapa e pode ser reproduzida", () => {
  let seed = 42;
  const manager = new EntitiesManager(new Group(), new EventBus(), {
    counts: { zombies: 2, slimes: 2 },
    seedForFloor: () => seed,
    reinforcements: false,
  });
  const map = textMap(ROWS);
  const snapshot = () => {
    manager.spawn(map, 1);
    return manager.getTargets().map((enemy) => enemy.getPosition().toArray());
  };
  const first = snapshot();
  assert.ok(first.length > 0);
  assert.deepEqual(snapshot(), first);
  seed = 99;
  assert.notDeepEqual(snapshot(), first);
  seed = 42;
  assert.deepEqual(snapshot(), first);
  manager.dispose();
});

test("SpawnGrid separa salas de corredores, acha a sala inicial e a distância por caminho", () => {
  const grid = new SpawnGrid(textMap(ROWS));
  const at = (x, z) => z * grid.width + x;
  assert.equal(grid.kinds[at(0, 0)], CellKind.Blocked);
  assert.equal(grid.kinds[at(1, 1)], CellKind.Room);
  assert.equal(grid.kinds[at(6, 2)], CellKind.Corridor, "corredor de 1 célula");
  assert.equal(grid.kinds[at(8, 5)], CellKind.Corridor);
  assert.ok(grid.rooms.length >= 3);
  assert.equal(grid.roomOf[at(1, 1)], grid.startRoom);
  assert.notEqual(grid.roomOf[at(13, 2)], grid.startRoom);
  assert.equal(grid.pathDistance[grid.spawnCell], 0);
  assert.equal(grid.pathDistance[at(6, 2)], 4);
});

test("células elegíveis excluem sala inicial, área da saída e células inalcançáveis", () => {
  const rows = [...ROWS];
  rows[4] = "#....###.###....###.#"; // bolsão isolado em (19, 4)
  const grid = new SpawnGrid(textMap(rows));
  const cells = new Set(eligibleCells(grid, DEFAULT_SPAWN_RULES));
  const at = (x, z) => z * grid.width + x;
  for (const index of cells) {
    assert.notEqual(grid.roomOf[index], grid.startRoom, "nunca na sala inicial");
    assert.ok(grid.chebyshev(index, grid.exitCell) > DEFAULT_SPAWN_RULES.exitClearance, "longe da saída");
  }
  assert.ok(!cells.has(at(19, 4)), "célula inalcançável");
  assert.ok(cells.has(at(7, 7)), "sala do meio é elegível");
});

test("planSpawns espalha por salas, respeita separação e só usa corredor sem alternativa", () => {
  const map = textMap(ROWS);
  const grid = new SpawnGrid(map);
  const requests = Array.from({ length: 4 }, () => ({ kind: "slime", radius: 0.45 }));
  const placed = planSpawns(grid, map, requests, DEFAULT_SPAWN_RULES, seededRandom(7));
  assert.equal(placed.length, 4);
  assert.ok(placed.every((p) => p.room >= 0), "todos em salas");
  assert.ok(new Set(placed.map((p) => p.room)).size >= 2, "mais de uma sala");
  for (let i = 0; i < placed.length; i++) {
    for (let j = i + 1; j < placed.length; j++) {
      assert.ok(placed[i].position.distanceTo(placed[j].position) >= DEFAULT_SPAWN_RULES.minSeparation);
    }
  }
  // Sem salas fora da inicial, restam só corredores.
  const corridorOnly = textMap(["#########", "#..#....#", "#.P.....E", "#..#....#", "#########"]);
  const onlyGrid = new SpawnGrid(corridorOnly);
  const fallback = planSpawns(onlyGrid, corridorOnly, [{ kind: "zombie", radius: 0.35 }], {
    ...DEFAULT_SPAWN_RULES, minPathCells: 2, safeCells: 1, exitClearance: 0,
  }, seededRandom(1));
  assert.ok(fallback.length <= 1);
});

test("composição por andar mantém a progressão e respeita o teto", () => {
  assert.deepEqual(floorComposition(1, 24), { zombies: 5, slimes: 7 });
  assert.deepEqual(floorComposition(3, 24), { zombies: 9, slimes: 11 });
  for (const floor of [4, 10, 50]) {
    const { zombies, slimes } = floorComposition(floor, 24);
    assert.equal(zombies + slimes, 24);
    assert.ok(zombies >= 1 && slimes >= 1);
  }
  assert.deepEqual(floorComposition(-3, 24), floorComposition(1, 24));
});

test("no mapa procedural, em 40 seeds: regras do spawn valem para todos os inimigos", () => {
  const world = new DungeonWorld();
  world.initialize();
  let total = 0;
  let inCorridor = 0;
  for (let seed = 1; seed <= 40; seed++) {
    const floor = 1 + (seed % 4);
    world.generate(seed * 7919);
    const map = world.getMap();
    const grid = new SpawnGrid(map);
    const manager = new EntitiesManager(new Group(), new EventBus(), { textures: undefined });
    manager.spawn(map, floor);
    const enemies = manager.getTargets();
    const expected = floorComposition(floor, DEFAULT_SPAWN_RULES.maxEnemies);
    assert.ok(enemies.length <= expected.zombies + expected.slimes);
    assert.ok(enemies.length >= Math.min(5, expected.zombies + expected.slimes) - 1, `seed ${seed}: só ${enemies.length}`);
    const positions = enemies.map((e) => e.getPosition());
    for (const [i, p] of positions.entries()) {
      const cell = grid.cellIndex(p.x, p.z);
      assert.ok(map.canOccupy(p, enemies[i].collider.radius), `seed ${seed}: posição livre`);
      assert.ok(grid.pathDistance[cell] >= DEFAULT_SPAWN_RULES.minPathCells, `seed ${seed}: alcançável e longe`);
      if (grid.rooms.length > 1) assert.notEqual(grid.roomOf[cell], grid.startRoom, `seed ${seed}: fora da sala inicial`);
      assert.ok(grid.chebyshev(cell, grid.exitCell) > DEFAULT_SPAWN_RULES.exitClearance, `seed ${seed}: longe da saída`);
      for (const q of positions.slice(i + 1)) assert.ok(p.distanceTo(q) >= DEFAULT_SPAWN_RULES.minSeparation - 1e-9);
      if (grid.roomOf[cell] < 0) inCorridor++;
    }
    total += enemies.length;
    manager.dispose();
  }
  assert.ok(inCorridor / total <= 0.1, `${inCorridor}/${total} inimigos em corredores`);
  world.dispose();
});

test("spawn é determinístico para o mesmo mapa e andar e varia entre andares", () => {
  const world = new DungeonWorld();
  world.initialize();
  world.generate(4242);
  const map = world.getMap();
  const positions = (floor) => {
    const manager = new EntitiesManager(new Group(), new EventBus(), { textures: undefined });
    manager.spawn(map, floor);
    const result = manager.getTargets().map((e) => e.getPosition().toArray().join(","));
    manager.dispose();
    return result;
  };
  assert.deepEqual(positions(2), positions(2));
  assert.notDeepEqual(positions(1), positions(2));
  world.dispose();
});
