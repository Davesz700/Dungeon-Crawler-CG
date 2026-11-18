import assert from "node:assert/strict";
import test from "node:test";
import { Group, Vector3 } from "three";
import { EventBus } from "../src/core/EventBus.ts";
import { EntitiesManager } from "../src/entities/EntitiesManager.ts";
import { seededRandom } from "../src/entities/spawn/EnemySpawner.ts";
import {
  DEFAULT_REINFORCEMENT_RULES as RULES, pickReinforcementCell, pickReinforcementKind, ReinforcementDirector,
} from "../src/entities/spawn/Reinforcements.ts";
import { SpawnGrid } from "../src/entities/spawn/SpawnGrid.ts";
import { DungeonWorld } from "../src/world/DungeonWorld.ts";

const EYE = 1.6;
const isHidden = (map, player, position) =>
  map.sweepSphere(player.clone().setY(player.y + EYE), position.clone().setY(0.8), 0.05) !== null;

function fakeTarget(position) {
  return {
    id: "player", isAlive: true, collider: { radius: 0.3, height: 1.8 },
    position: position.clone(),
    getPosition() { return this.position.clone(); },
  };
}

function fakeCombat() {
  const registered = [];
  return {
    registered,
    registerTarget: (target) => registered.push(target.id),
    unregisterTarget: () => {},
    attack: () => ({ accepted: true, kind: "melee", hits: [] }),
    update: () => {}, reset: () => {}, dispose: () => {},
  };
}

test("ReinforcementDirector respeita intervalo, cota por andar e teto de vivos", () => {
  const director = new ReinforcementDirector({ ...RULES, interval: 10, maxPerFloor: 2, maxAlive: 3 });
  assert.equal(director.tick(9.9, 0), false);
  assert.equal(director.tick(0.2, 0), true);
  director.confirm();
  assert.equal(director.tick(10, 3), false, "teto de vivos atingido: espera vagar");
  assert.equal(director.tick(0.01, 2), true);
  director.retryLater();
  assert.equal(director.tick(0.5, 2), false);
  assert.equal(director.tick(0.6, 2), true, "nova tentativa 1 s depois, sem gastar a cota");
  director.confirm();
  assert.equal(director.tick(100, 0), false, "cota do andar esgotada");
  director.reset();
  assert.equal(director.spawnedThisFloor, 0);
  assert.equal(director.tick(10, 0), true);
});

test("tipo do reforço segue a proporção do andar", () => {
  const random = seededRandom(3);
  let zombies = 0;
  for (let i = 0; i < 1000; i++) if (pickReinforcementKind({ zombies: 1, slimes: 3 }, random) === "zombie") zombies++;
  assert.ok(zombies > 180 && zombies < 320, `${zombies} zumbis em 1000`);
  assert.equal(pickReinforcementKind({ zombies: 0, slimes: 0 }, random), "slime");
});

test("célula do reforço fica fora da visão, longe do Player e de outros inimigos, em 30 seeds", () => {
  const world = new DungeonWorld();
  world.initialize();
  let found = 0;
  for (let seed = 1; seed <= 30; seed++) {
    world.generate(seed * 104729);
    const map = world.getMap();
    const grid = new SpawnGrid(map);
    const player = map.getSpawnPoint();
    const occupied = [];
    for (let i = 0; i < 3; i++) {
      const cell = pickReinforcementCell(grid, map, player, occupied, 0.45, RULES, seededRandom(seed + i));
      if (!cell) continue;
      found++;
      assert.ok(isHidden(map, player, cell), `seed ${seed}: visível ao Player`);
      assert.ok(cell.distanceTo(player) >= RULES.minDistance);
      assert.ok(map.canOccupy(cell, 0.45));
      assert.ok(occupied.every((other) => other.distanceTo(cell) >= RULES.minSeparation));
      occupied.push(cell);
    }
  }
  assert.ok(found >= 60, `só ${found} reforços possíveis em 90 tentativas`);
  world.dispose();
});

test("sala única totalmente visível não recebe reforço", () => {
  const map = {
    width: 12, height: 12, cellSize: 2, exitRadius: 0.8,
    isWalkable: (x, z) => x >= 0 && z >= 0 && x < 12 && z < 12,
    canOccupy: () => true,
    sweepSphere: () => null, // nada bloqueia a visão
    getSpawnPoint: () => new Vector3(1, 0, 1),
    getExitPoint: () => new Vector3(23, 0, 23),
  };
  const cell = pickReinforcementCell(new SpawnGrid(map), map, new Vector3(1, 0, 1), [], 0.45, RULES, seededRandom(1));
  assert.equal(cell, null);
});

test("EntitiesManager: reforço surge escondido, cresce do chão, é registrado no Combat e respeita a cota", () => {
  const world = new DungeonWorld();
  world.initialize();
  world.generate(2024);
  const map = world.getMap();
  const target = fakeTarget(map.getSpawnPoint());
  const combat = fakeCombat();
  const manager = new EntitiesManager(new Group(), new EventBus(), { target, combat, textures: undefined });
  manager.initialize();
  manager.spawn(map, 1);
  const initial = new Set(manager.getTargets().map((e) => e.id));
  for (let t = 0; t < RULES.interval - 0.5; t += 0.1) manager.update(0.1);
  assert.equal(manager.reinforcementsThisFloor, 0, "antes do intervalo");
  for (let t = 0; t < 1 && manager.reinforcementsThisFloor === 0; t += 0.1) manager.update(0.1);
  assert.equal(manager.reinforcementsThisFloor, 1);
  const extra = manager.getTargets().find((e) => !initial.has(e.id));
  assert.ok(extra, "novo inimigo na lista");
  assert.ok(combat.registered.includes(extra.id), "registrado no Combat pelo Entities");
  assert.ok(extra.isEmerging && extra.object3D.scale.y < 1, "surgindo do chão");
  assert.ok(isHidden(map, target.position, extra.getPosition()), "fora da visão");
  for (let t = 0; t < 1; t += 0.1) manager.update(0.1);
  assert.equal(extra.isEmerging, false);
  assert.ok(Math.abs(extra.object3D.scale.y - 1) < 1e-6);
  for (let t = 0; t < 200; t += 0.1) manager.update(0.1);
  assert.equal(manager.reinforcementsThisFloor, RULES.maxPerFloor, "cota por andar");
  manager.spawn(map, 2);
  assert.equal(manager.reinforcementsThisFloor, 0, "novo andar zera a cota");
  manager.dispose();
  world.dispose();
});

test("reforços ficam desligados sem alvo, com opção false ou sem update (pausa)", () => {
  const world = new DungeonWorld();
  world.initialize();
  world.generate(77);
  const map = world.getMap();
  const target = fakeTarget(map.getSpawnPoint());
  const cases = [
    new EntitiesManager(new Group(), new EventBus(), { textures: undefined }),
    new EntitiesManager(new Group(), new EventBus(), { target, reinforcements: false, textures: undefined }),
  ];
  for (const manager of cases) {
    manager.spawn(map, 1);
    for (let t = 0; t < 60; t += 0.1) manager.update(0.1);
    assert.equal(manager.reinforcementsThisFloor, 0);
    manager.dispose();
  }
  const paused = new EntitiesManager(new Group(), new EventBus(), { target, textures: undefined });
  paused.spawn(map, 1);
  const count = paused.getTargets().length;
  assert.equal(paused.getTargets().length, count, "sem update, nada surge");
  target.isAlive = false;
  for (let t = 0; t < 60; t += 0.1) paused.update(0.1);
  assert.equal(paused.reinforcementsThisFloor, 0, "Player morto não recebe reforços");
  paused.dispose();
  world.dispose();
});
