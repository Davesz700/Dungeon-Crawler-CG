/**
 * Exporta mapas do spawn de inimigos vistos de cima (evidência para relatório e PR).
 * Uso (na pasta dungeon-crawler):
 *   node --experimental-strip-types scripts/spawn/export-spawn-maps.mjs [pasta] [seed:andar ...]
 * Padrão: ../docs/entrega-05/spawn/ (local, ignorada pelo Git) e seeds 123:1 999:1 123:3 123:10.
 *
 * Cada imagem tem dois painéis do mesmo andar: à esquerda o spawn antigo (células livres
 * ao acaso, reproduzido aqui só para comparação); à direita o EnemySpawner atual.
 * Legenda: chão de sala claro, corredor cinza, sala inicial esverdeada, Player azul,
 * saída dourada, zumbi vermelho, slime verde.
 */
import { mkdir, writeFile } from "node:fs/promises";
import { resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Group, Vector3 } from "three";
import { EventBus } from "../../src/core/EventBus.ts";
import { EntitiesManager } from "../../src/entities/EntitiesManager.ts";
import { floorComposition, DEFAULT_SPAWN_RULES } from "../../src/entities/spawn/EnemySpawner.ts";
import { CellKind, SpawnGrid } from "../../src/entities/spawn/SpawnGrid.ts";
import { DungeonWorld } from "../../src/world/DungeonWorld.ts";
import { encodePng } from "../textures/png.mjs";

const PX = 14; // pixels por célula
const GAP = 24;
const args = process.argv.slice(2);
const out = resolve(args[0] && !args[0].includes(":") ? args.shift()
  : fileURLToPath(new URL("../../../docs/entrega-05/spawn/", import.meta.url)));
const cases = (args.length ? args : ["123:1", "999:1", "123:3", "123:10"]).map((pair) => pair.split(":").map(Number));

const COLORS = {
  blocked: [24, 28, 34], corridor: [120, 124, 132], room: [214, 210, 196], start: [168, 214, 170],
  player: [40, 110, 230], exit: [235, 185, 40], zombie: [210, 50, 45], slime: [60, 190, 80], border: [0, 0, 0],
};

/** Reprodução do spawn anterior (Entrega 04): células livres embaralhadas, 2 células de folga do Player. */
function legacySpawn(map, floor) {
  let state = (floor * 7919 + 5) >>> 0;
  const random = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  const s = map.cellSize;
  const cell = (p) => ({ x: Math.floor(p.x / s), z: Math.floor(p.z / s) });
  const spawn = cell(map.getSpawnPoint());
  const exit = cell(map.getExitPoint());
  const cells = [];
  for (let x = 0; x < map.width; x++) {
    for (let z = 0; z < map.height; z++) {
      if (!map.isWalkable(x, z)) continue;
      if (Math.max(Math.abs(x - spawn.x), Math.abs(z - spawn.z)) <= 2) continue;
      if (Math.max(Math.abs(x - exit.x), Math.abs(z - exit.z)) <= 1) continue;
      cells.push(new Vector3((x + 0.5) * s, 0, (z + 0.5) * s));
    }
  }
  for (let i = cells.length - 1; i > 0; i--) {
    const j = Math.floor(random() * (i + 1));
    [cells[i], cells[j]] = [cells[j], cells[i]];
  }
  const zombies = 1 + floor;
  const slimes = 2 + floor;
  return cells.slice(0, zombies + slimes).map((position, i) => ({ kind: i < zombies ? "zombie" : "slime", position }));
}

function currentSpawn(map, floor) {
  const manager = new EntitiesManager(new Group(), new EventBus(), { textures: undefined, reinforcements: false });
  manager.spawn(map, floor);
  const result = manager.getTargets().map((enemy) => ({ kind: enemy.kind, position: enemy.getPosition() }));
  manager.dispose();
  return result;
}

function drawPanel(pixels, width, offsetX, grid, map, enemies) {
  const plot = (x, y, color) => {
    if (x < 0 || y < 0 || x >= width) return;
    const i = (y * width + x) * 4;
    pixels[i] = color[0]; pixels[i + 1] = color[1]; pixels[i + 2] = color[2]; pixels[i + 3] = 255;
  };
  for (let z = 0; z < grid.height; z++) {
    for (let x = 0; x < grid.width; x++) {
      const index = z * grid.width + x;
      const kind = grid.kinds[index];
      let color = kind === CellKind.Blocked ? COLORS.blocked : kind === CellKind.Corridor ? COLORS.corridor : COLORS.room;
      if (kind !== CellKind.Blocked && grid.roomOf[index] >= 0 && grid.roomOf[index] === grid.startRoom) color = COLORS.start;
      for (let py = 0; py < PX; py++) {
        for (let px = 0; px < PX; px++) {
          const edge = (px === 0 || py === 0) && kind !== CellKind.Blocked;
          plot(offsetX + x * PX + px, z * PX + py, edge ? color.map((c) => c * 0.88) : color);
        }
      }
    }
  }
  const disc = (world, color, radius) => {
    const cx = offsetX + (world.x / map.cellSize) * PX;
    const cy = (world.z / map.cellSize) * PX;
    for (let y = Math.floor(cy - radius - 1); y <= cy + radius + 1; y++) {
      for (let x = Math.floor(cx - radius - 1); x <= cx + radius + 1; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= radius) plot(x, y, d > radius - 1.5 ? COLORS.border : color);
      }
    }
  };
  disc(map.getExitPoint(), COLORS.exit, PX * 0.55);
  disc(map.getSpawnPoint(), COLORS.player, PX * 0.55);
  for (const enemy of enemies) disc(enemy.position, COLORS[enemy.kind], PX * 0.42);
}

function summary(grid, enemies) {
  const cells = enemies.map((e) => grid.cellIndex(e.position.x, e.position.z));
  let minPair = Infinity;
  for (let i = 0; i < enemies.length; i++) {
    for (let j = i + 1; j < enemies.length; j++) minPair = Math.min(minPair, enemies[i].position.distanceTo(enemies[j].position));
  }
  return {
    total: enemies.length,
    corridor: cells.filter((c) => grid.roomOf[c] < 0).length,
    startRoom: cells.filter((c) => grid.roomOf[c] >= 0 && grid.roomOf[c] === grid.startRoom).length,
    minPair: Number.isFinite(minPair) ? minPair.toFixed(1) : "-",
  };
}

await mkdir(out, { recursive: true });
const world = new DungeonWorld();
world.initialize();
for (const [seed, floor] of cases) {
  world.generate(seed);
  const map = world.getMap();
  const grid = new SpawnGrid(map);
  const before = legacySpawn(map, floor);
  const after = currentSpawn(map, floor);
  const panel = grid.width * PX;
  const width = panel * 2 + GAP;
  const height = grid.height * PX;
  const pixels = new Uint8ClampedArray(width * height * 4).fill(255);
  drawPanel(pixels, width, 0, grid, map, before);
  drawPanel(pixels, width, panel + GAP, grid, map, after);
  const name = `spawn-seed-${seed}-andar-${floor}.png`;
  await writeFile(resolve(out, name), encodePng(width, height, pixels));
  const a = summary(grid, before);
  const b = summary(grid, after);
  console.log(`${name} | antes: ${a.total} inimigos, ${a.corridor} em corredor, ${a.startRoom} na sala inicial, menor par ${a.minPair} u`
    + ` | depois: ${b.total}, ${b.corridor}, ${b.startRoom}, ${b.minPair} u (teto ${floorComposition(floor, DEFAULT_SPAWN_RULES.maxEnemies).zombies + floorComposition(floor, DEFAULT_SPAWN_RULES.maxEnemies).slimes})`);
}
world.dispose();
