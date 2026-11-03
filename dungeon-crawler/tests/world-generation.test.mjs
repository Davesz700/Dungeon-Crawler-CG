import assert from "node:assert/strict";
import test from "node:test";
import { DEFAULT_WORLD_CONFIG } from "../src/world/config.ts";
import { decodeGenome } from "../src/world/decodeGenome.ts";
import { generateDungeon } from "../src/world/GeneticDungeonGenerator.ts";
import {
  createFallbackGenome,
  createHeuristicGenome,
  crossoverGenomes,
  mutateGenome,
  sanitizeGenome,
} from "../src/world/genome.ts";
import { SeededRandom } from "../src/world/SeededRandom.ts";

function reachableCount(layout) {
  const { width, height, cells, spawn } = layout;
  const start = spawn.y * width + spawn.x;
  if (cells[start] !== 1) return 0;
  const seen = new Uint8Array(width * height);
  const queue = new Int32Array(width * height);
  let head = 0;
  let tail = 0;
  queue[tail++] = start;
  seen[start] = 1;
  let count = 0;
  while (head < tail) {
    const index = queue[head++];
    count++;
    const x = index % width;
    const y = Math.floor(index / width);
    if (x > 0 && cells[index - 1] === 1 && seen[index - 1] === 0) {
      seen[index - 1] = 1;
      queue[tail++] = index - 1;
    }
    if (x + 1 < width && cells[index + 1] === 1 && seen[index + 1] === 0) {
      seen[index + 1] = 1;
      queue[tail++] = index + 1;
    }
    if (y > 0 && cells[index - width] === 1 && seen[index - width] === 0) {
      seen[index - width] = 1;
      queue[tail++] = index - width;
    }
    if (y + 1 < height && cells[index + width] === 1 && seen[index + width] === 0) {
      seen[index + width] = 1;
      queue[tail++] = index + width;
    }
  }
  return count;
}

test("geração é determinística para a mesma seed e varia entre seeds", () => {
  const first = generateDungeon(DEFAULT_WORLD_CONFIG, 42);
  const second = generateDungeon(DEFAULT_WORLD_CONFIG, 42);
  assert.deepEqual(Array.from(first.layout.cells), Array.from(second.layout.cells));
  assert.deepEqual(first.layout.spawn, second.layout.spawn);
  assert.deepEqual(first.layout.exit, second.layout.exit);
  assert.deepEqual(first.stats.history, second.stats.history);
  assert.equal(first.stats.bestFitness, second.stats.bestFitness);

  const other = generateDungeon(DEFAULT_WORLD_CONFIG, 43);
  assert.notDeepEqual(Array.from(first.layout.cells), Array.from(other.layout.cells));
});

test("100 seeds produzem layouts válidos, conectados e com histórico monotônico", () => {
  for (let seed = 1; seed <= 100; seed++) {
    const { layout, stats } = generateDungeon(DEFAULT_WORLD_CONFIG, seed);
    assert.equal(layout.valid, true, `seed ${seed}: ${layout.violations.join(", ")}`);
    assert.equal(stats.bestValid, true, `seed ${seed}`);
    assert.ok(stats.evaluations > 0, `seed ${seed}`);
    assert.ok(stats.generations > 0, `seed ${seed}`);

    const spawnIndex = layout.spawn.y * layout.width + layout.spawn.x;
    const exitIndex = layout.exit.y * layout.width + layout.exit.x;
    assert.equal(layout.cells[spawnIndex], 1, `seed ${seed}: spawn`);
    assert.equal(layout.cells[exitIndex], 1, `seed ${seed}: saída`);
    assert.notDeepEqual(layout.spawn, layout.exit, `seed ${seed}: spawn/exit`);
    assert.equal(reachableCount(layout), layout.metrics.walkable, `seed ${seed}: conectividade`);

    for (let index = 1; index < stats.history.length; index++) {
      assert.ok(
        stats.history[index] >= stats.history[index - 1],
        `seed ${seed}: fitness piorou na geração ${index}`,
      );
    }
  }
});

test("fallback é sempre válido e o crossover/mutação mantêm genes dentro dos limites", () => {
  const fallback = decodeGenome(createFallbackGenome(DEFAULT_WORLD_CONFIG), DEFAULT_WORLD_CONFIG);
  assert.equal(fallback.valid, true);
  assert.ok(fallback.metrics.roomCount >= DEFAULT_WORLD_CONFIG.minRooms);

  for (let index = 0; index < 50; index++) {
    const rng = new SeededRandom(index + 1);
    const first = createHeuristicGenome(DEFAULT_WORLD_CONFIG, new SeededRandom(index * 2 + 1));
    const second = createHeuristicGenome(DEFAULT_WORLD_CONFIG, new SeededRandom(index * 2 + 2));
    sanitizeGenome(first, DEFAULT_WORLD_CONFIG);
    sanitizeGenome(second, DEFAULT_WORLD_CONFIG);
    const child = crossoverGenomes(first, second, DEFAULT_WORLD_CONFIG, rng);
    mutateGenome(child, DEFAULT_WORLD_CONFIG, rng, 1);
    sanitizeGenome(child, DEFAULT_WORLD_CONFIG);

    assert.ok(child.rooms.length >= 1);
    assert.ok(child.rooms.length <= DEFAULT_WORLD_CONFIG.maxRooms);
    const ids = new Set();
    for (const room of child.rooms) {
      assert.equal(ids.has(room.id), false, `id duplicado ${room.id}`);
      ids.add(room.id);
      assert.ok(room.x >= 1 && room.y >= 1);
      assert.ok(room.x + room.w <= DEFAULT_WORLD_CONFIG.width - 1);
      assert.ok(room.y + room.h <= DEFAULT_WORLD_CONFIG.height - 1);
      assert.ok(room.w >= DEFAULT_WORLD_CONFIG.minRoomSize);
      assert.ok(room.h >= DEFAULT_WORLD_CONFIG.minRoomSize);
      assert.ok(room.w <= DEFAULT_WORLD_CONFIG.maxRoomSize);
      assert.ok(room.h <= DEFAULT_WORLD_CONFIG.maxRoomSize);
    }
    const edgeKeys = new Set();
    for (const edge of child.edges) {
      assert.ok(ids.has(edge.a) && ids.has(edge.b));
      assert.notEqual(edge.a, edge.b);
      const key = `${Math.min(edge.a, edge.b)}:${Math.max(edge.a, edge.b)}`;
      assert.equal(edgeKeys.has(key), false, `aresta duplicada ${key}`);
      edgeKeys.add(key);
    }
  }
});
