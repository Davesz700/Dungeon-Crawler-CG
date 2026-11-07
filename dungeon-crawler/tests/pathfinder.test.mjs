import assert from "node:assert/strict";
import test from "node:test";
import { GridPathfinder } from "../src/entities/ai/GridPathfinder.ts";
import { FixedWorld } from "../src/world/FixedWorld.ts";

/** Grade a partir de texto: linhas = Z, colunas = X, `#` bloqueado. */
function grid(rows) {
  return {
    width: rows[0].length,
    height: rows.length,
    isWalkable: (x, z) => rows[z]?.[x] === ".",
  };
}

function assertValidPath(finder, path, start, goal) {
  assert.deepEqual(path[0], start);
  assert.deepEqual(path.at(-1), goal);
  for (let i = 1; i < path.length; i++) {
    const a = path[i - 1];
    const b = path[i];
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    assert.ok(Math.max(Math.abs(dx), Math.abs(dz)) === 1, "passos entre células vizinhas");
    assert.ok(finder.isWalkable(b.x, b.z), "somente células caminháveis");
    if (dx !== 0 && dz !== 0) {
      assert.ok(finder.isWalkable(a.x + dx, a.z) && finder.isWalkable(a.x, a.z + dz), "sem cortar quinas");
    }
  }
}

test("caminho em linha reta e diagonal em área aberta", () => {
  const finder = new GridPathfinder(grid(["....", "....", "...."]));
  assert.deepEqual(finder.findPath({ x: 0, z: 0 }, { x: 3, z: 0 }).length, 4);
  const diagonal = finder.findPath({ x: 0, z: 0 }, { x: 2, z: 2 });
  assert.deepEqual(diagonal, [{ x: 0, z: 0 }, { x: 1, z: 1 }, { x: 2, z: 2 }]);
});

test("contorna obstáculos e atravessa corredores entre salas", () => {
  const rows = [
    "...#.....",
    "...#.....",
    "...#..#..",
    ".......#.",
    "...#...#.",
  ];
  const finder = new GridPathfinder(grid(rows));
  const start = { x: 0, z: 0 };
  const goal = { x: 8, z: 4 };
  const path = finder.findPath(start, goal);
  assertValidPath(finder, path, start, goal);
  assert.ok(path.some((cell) => cell.x === 3 && cell.z === 3), "passa pela única porta do corredor");
});

test("não corta quinas entre dois blocos diagonais", () => {
  const finder = new GridPathfinder(grid([".#", "#."]));
  assert.equal(finder.findPath({ x: 0, z: 0 }, { x: 1, z: 1 }), null);
});

test("retorna null para destino inalcançável ou bloqueado", () => {
  const finder = new GridPathfinder(grid(["..#..", "..#..", "..#.."]));
  assert.equal(finder.findPath({ x: 0, z: 0 }, { x: 4, z: 2 }), null);
  assert.equal(finder.findPath({ x: 0, z: 0 }, { x: 2, z: 0 }), null);
  assert.equal(finder.findPath({ x: -1, z: 0 }, { x: 1, z: 0 }), null);
  assert.deepEqual(finder.findPath({ x: 1, z: 1 }, { x: 1, z: 1 }), [{ x: 1, z: 1 }]);
});

test("encontra o caminho de custo mínimo e reaproveita buffers entre buscas", () => {
  const finder = new GridPathfinder(grid(["........", ".######.", "........"]));
  const cost = (path) => path.slice(1).reduce((sum, cell, i) => {
    const prev = path[i];
    return sum + (cell.x !== prev.x && cell.z !== prev.z ? Math.SQRT2 : 1);
  }, 0);
  const first = finder.findPath({ x: 0, z: 1 }, { x: 7, z: 1 });
  // Sem cortar quinas, as diagonais junto à parede são proibidas: 1 + 7 + 1.
  assert.ok(Math.abs(cost(first) - 9) < 1e-9);
  for (let i = 0; i < 50; i++) assert.deepEqual(finder.findPath({ x: 0, z: 1 }, { x: 7, z: 1 }), first);
});

test("navega na sala fixa do World contornando caixotes e pilares", () => {
  const world = new FixedWorld();
  world.initialize();
  const map = world.getMap();
  const finder = new GridPathfinder(map);
  const start = { x: 5, z: 7 }; // spawn do jogador
  const goal = { x: 5, z: 2 }; // saída
  const path = finder.findPath(start, goal);
  assertValidPath(finder, path, start, goal);
  for (const cell of path) assert.ok(map.isWalkable(cell.x, cell.z));
  world.dispose();
});
