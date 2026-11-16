import assert from "node:assert/strict";
import test from "node:test";
import { Group, Mesh, Vector3 } from "three";
import { EventBus } from "../src/core/EventBus.ts";
import { EntitiesManager } from "../src/entities/EntitiesManager.ts";
import { Slime } from "../src/entities/Slime.ts";
import { Zombie } from "../src/entities/Zombie.ts";
import { FixedWorld } from "../src/world/FixedWorld.ts";
import { DEFAULT_SPAWN_RULES, floorComposition } from "../src/entities/spawn/EnemySpawner.ts";

/** Inimigos do andar 1 segundo a composição do Entities (balanceamento ajustável). */
const FLOOR_ONE = (({ zombies, slimes }) => zombies + slimes)(floorComposition(1, DEFAULT_SPAWN_RULES.maxEnemies));

function openMap(size = 10, cellSize = 2) {
  return {
    width: size, height: size, cellSize,
    isWalkable: (x, z) => x >= 0 && x < size && z >= 0 && z < size,
    canOccupy: () => true,
    sweepSphere: () => null,
    getSpawnPoint: () => new Vector3(1, 0, 1),
    getExitPoint: () => new Vector3(size * cellSize - 1, 0, size * cellSize - 1),
  };
}

test("takeDamage aplica dano efetivo, limita ao HP e ignora valores inválidos", () => {
  const slime = new Slime("s1");
  assert.equal(slime.faction, "enemy");
  assert.deepEqual(slime.takeDamage(-5), { requested: -5, applied: 0, remainingHp: 30, killed: false });
  assert.deepEqual(slime.takeDamage(Number.NaN).applied, 0);
  assert.deepEqual(slime.takeDamage(10), { requested: 10, applied: 10, remainingHp: 20, killed: false });
  assert.deepEqual(slime.takeDamage(50), { requested: 50, applied: 20, remainingHp: 0, killed: true });
  assert.equal(slime.isAlive, false);
  assert.deepEqual(slime.takeDamage(10), { requested: 10, applied: 0, remainingHp: 0, killed: false });
  slime.dispose();
});

test("getPosition retorna cópia na base do modelo", () => {
  const zombie = new Zombie("z1");
  zombie.setPosition(new Vector3(3, 0, 4));
  const position = zombie.getPosition();
  position.x = 99;
  assert.equal(zombie.getPosition().x, 3);
  assert.equal(zombie.object3D.position.x, 3);
  zombie.dispose();
});

test("modelos são hierarquias de várias primitivas", () => {
  for (const enemy of [new Slime("s"), new Zombie("z")]) {
    let meshes = 0;
    enemy.object3D.traverse((object) => { if (object instanceof Mesh) meshes++; });
    assert.ok(meshes >= 10, `${enemy.id} tem só ${meshes} malhas`);
    enemy.dispose();
  }
});

test("spawn posiciona inimigos em centros de células livres, longe do spawn", () => {
  const scene = new Group();
  const manager = new EntitiesManager(scene, new EventBus());
  manager.initialize();
  const map = openMap();
  manager.spawn(map, 1);
  const targets = manager.getTargets();
  assert.equal(targets.length, FLOOR_ONE);
  assert.equal(new Set(targets.map((t) => t.id)).size, FLOOR_ONE);
  for (const target of targets) {
    const p = target.getPosition();
    assert.equal(p.y, 0);
    assert.equal((p.x / map.cellSize) % 1, 0.5);
    assert.ok(Math.max(Math.floor(p.x / 2), Math.floor(p.z / 2)) > 2);
  }
  manager.dispose();
  assert.equal(scene.children.length, 0);
});

test("morte emite entity:died uma vez e remove o inimigo após a animação", () => {
  const events = new EventBus();
  const died = [];
  events.on("entity:died", ({ entityId }) => died.push(entityId));
  const manager = new EntitiesManager(new Group(), events);
  manager.spawn(openMap(), 1);
  const [first] = manager.getTargets();
  first.takeDamage(1000);
  manager.update(0.1);
  manager.update(0.1);
  assert.deepEqual(died, [first.id]);
  assert.equal(manager.getTargets().length, FLOOR_ONE - 1);
  manager.update(1);
  manager.update(0.1);
  assert.deepEqual(died, [first.id]);
  manager.dispose();
});

test("reset libera geometrias e materiais de todos os inimigos", () => {
  const manager = new EntitiesManager(new Group(), new EventBus());
  manager.spawn(openMap(), 1);
  let geometries = 0;
  for (const target of manager.getTargets()) {
    target.object3D.traverse((object) => {
      if (object instanceof Mesh) object.geometry.addEventListener("dispose", () => geometries++);
    });
  }
  assert.ok(geometries === 0);
  manager.reset();
  assert.ok(geometries > 0);
  assert.equal(manager.getTargets().length, 0);
});


test("configuração da sala cria somente um zumbi e o recria entre andares", () => {
  const scene = new Group();
  const world = new FixedWorld();
  const manager = new EntitiesManager(scene, new EventBus(), { counts: { zombies: 1, slimes: 0 } });
  world.initialize();
  manager.initialize();
  manager.spawn(world.getMap(), 1);
  const [first] = manager.getTargets();
  assert.equal(manager.getTargets().length, 1);
  assert.ok(first instanceof Zombie);
  assert.ok(world.getMap().canOccupy(first.getPosition(), first.collider.radius));
  assert.equal(scene.getObjectByName("entities").children.length, 1);
  let disposed = 0;
  first.object3D.traverse((object) => {
    if (object instanceof Mesh) object.geometry.addEventListener("dispose", () => disposed++);
  });
  world.generate();
  manager.spawn(world.getMap(), 2);
  assert.ok(disposed > 0);
  assert.equal(manager.getTargets().length, 1);
  assert.ok(manager.getTargets()[0] instanceof Zombie);
  assert.notEqual(manager.getTargets()[0], first);
  assert.equal(scene.getObjectByName("entities").children.length, 1);
  manager.dispose();
  world.dispose();
  assert.equal(scene.children.length, 0);
});

test("quantidades de inimigos inválidas são rejeitadas", () => {
  for (const count of [-1, 0.5, NaN, Infinity]) {
    assert.throws(() => new EntitiesManager(new Group(), new EventBus(), {
      counts: { zombies: count, slimes: 0 },
    }), RangeError);
  }
});
