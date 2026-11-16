import assert from "node:assert/strict";
import test from "node:test";
import { Group, Vector3 } from "three";
import { CombatManager } from "../src/combat/CombatManager.ts";
import { EventBus } from "../src/core/EventBus.ts";
import { EntitiesManager } from "../src/entities/EntitiesManager.ts";
import { SLIME_POINTS } from "../src/entities/Slime.ts";
import { ZOMBIE_POINTS } from "../src/entities/Zombie.ts";
import { FixedWorld } from "../src/world/FixedWorld.ts";

const DT = 1 / 60;

/** Player mínimo e Damageable, parado fora do alcance dos inimigos. */
function player(position) {
  return {
    id: "player", faction: "player", hp: 999, maxHp: 999, collider: { radius: 0.3, height: 1.8 },
    position: position.clone(),
    get isAlive() { return this.hp > 0; },
    getPosition() { return this.position.clone(); },
    takeDamage(amount) { this.hp -= amount; return { requested: amount, applied: amount, remainingHp: this.hp, killed: false }; },
  };
}

function setup(counts = { zombies: 1, slimes: 1 }) {
  const world = new FixedWorld();
  world.initialize();
  const map = world.getMap();
  const events = new EventBus();
  const combat = new CombatManager(events, map);
  const hero = player(map.getSpawnPoint());
  const manager = new EntitiesManager(new Group(), events, {
    counts, target: hero, combat, reinforcements: false, textures: undefined,
  });
  manager.initialize();
  manager.spawn(map, 2);
  combat.registerTarget(hero);
  for (const enemy of manager.getTargets()) combat.registerTarget(enemy);
  const log = [];
  for (const name of ["entity:died", "enemy:defeated", "enemies:floor-cleared"]) {
    events.on(name, (payload) => log.push([name, payload]));
  }
  const cleanup = () => { manager.dispose(); world.dispose(); };
  return { world, map, events, combat, hero, manager, log, cleanup };
}

/** Golpe melee do Player encostado no inimigo. */
function strike(combat, hero, enemy, damage = 1000) {
  const position = enemy.getPosition();
  hero.position.copy(position).add(new Vector3(-0.5, 0, 0));
  return combat.attack({
    kind: "melee", attackerId: hero.id, origin: hero.getPosition(), direction: new Vector3(1, 0, 0),
    damage, range: 1.5, arcRadians: Math.PI,
  });
}

test("enemy:defeated sai uma vez, com tipo, pontos, autor, andar e posição", () => {
  const { combat, hero, manager, log, cleanup } = setup();
  const [zombie] = manager.getTargets();
  const where = zombie.getPosition();
  assert.equal(strike(combat, hero, zombie).hits[0].killed, true);
  manager.update(DT);
  manager.update(DT);
  const defeated = log.filter(([name]) => name === "enemy:defeated");
  assert.equal(defeated.length, 1);
  const [, payload] = defeated[0];
  assert.deepEqual({ ...payload, position: undefined }, {
    entityId: zombie.id, kind: "zombie", points: ZOMBIE_POINTS, killerId: "player", floor: 2, position: undefined,
  });
  assert.ok(payload.position.equals(where));
  payload.position.x = 999;
  assert.ok(zombie.getPosition().x !== 999, "posição publicada é cópia");
  assert.equal(log.filter(([name]) => name === "entity:died").length, 1, "entity:died preservado");
  cleanup();
});

test("morte por projétil também credita o autor; morte fora do Combat publica killerId null", () => {
  const { combat, hero, manager, log, cleanup } = setup();
  const [zombie, slime] = manager.getTargets();
  // Linha 7 da sala fixa é toda livre: nada bloqueia o projétil.
  slime.setPosition(new Vector3(13, 0, 15));
  hero.position.set(9, 0, 15);
  combat.attack({
    kind: "projectile", attackerId: hero.id, origin: hero.getPosition().setY(0.3), direction: new Vector3(1, 0, 0),
    damage: 1000, speed: 20, radius: 0.2, maxDistance: 10,
  });
  combat.update(0.5);
  manager.update(DT);
  zombie.takeDamage(1000);
  manager.update(DT);
  const byId = Object.fromEntries(log.filter(([n]) => n === "enemy:defeated").map(([, p]) => [p.entityId, p]));
  assert.equal(byId[slime.id].killerId, "player");
  assert.equal(byId[slime.id].points, SLIME_POINTS);
  assert.equal(byId[zombie.id].killerId, null);
  cleanup();
});

test("enemies:floor-cleared sai uma vez quando todos os inimigos do andar caem", () => {
  const { combat, hero, manager, log, cleanup } = setup({ zombies: 1, slimes: 1 });
  const [zombie, slime] = manager.getTargets();
  strike(combat, hero, zombie);
  manager.update(DT);
  assert.equal(log.filter(([n]) => n === "enemies:floor-cleared").length, 0, "ainda há inimigo vivo");
  strike(combat, hero, slime);
  for (let t = 0; t < 2; t += DT) manager.update(DT);
  const cleared = log.filter(([n]) => n === "enemies:floor-cleared");
  assert.deepEqual(cleared.map(([, p]) => p), [{ floor: 2, defeated: 2 }]);
  assert.equal(manager.isFloorCleared, true);
  cleanup();
});

test("troca de andar e reinício não publicam derrotas nem andar limpo", () => {
  const { map, manager, log, cleanup } = setup();
  manager.spawn(map, 3);
  manager.reset();
  manager.update(DT);
  assert.deepEqual(log, []);
  // Andar sem inimigos (counts zerados) não é "limpo" por vacuidade.
  const bus = new EventBus();
  const events = [];
  bus.on("enemies:floor-cleared", (payload) => events.push(payload));
  const empty = new EntitiesManager(new Group(), bus, { counts: { zombies: 0, slimes: 0 }, textures: undefined });
  empty.spawn(map, 1);
  empty.update(DT);
  assert.equal(empty.isFloorCleared, false);
  assert.deepEqual(events, []);
  empty.dispose();
  cleanup();
});

test("andar limpo encerra os reforços do andar", () => {
  const world = new FixedWorld();
  world.initialize();
  const map = world.getMap();
  const events = new EventBus();
  const hero = player(new Vector3(3, 0, 3));
  // Sweep sempre bloqueado: qualquer célula distante conta como escondida.
  const hiddenMap = { ...map, sweepSphere: (from) => ({ position: from.clone(), distance: 0 }) };
  const manager = new EntitiesManager(new Group(), events, {
    counts: { zombies: 1, slimes: 0 }, target: hero, textures: undefined, reinforcements: { interval: 1 },
  });
  manager.spawn(hiddenMap, 1);
  manager.getTargets()[0].takeDamage(1000);
  for (let t = 0; t < 5; t += 0.1) manager.update(0.1);
  assert.equal(manager.isFloorCleared, true);
  assert.equal(manager.reinforcementsThisFloor, 0);
  manager.dispose();
  world.dispose();
});

test("dispose cancela a escuta de combat:hit", () => {
  const { events, manager, cleanup } = setup();
  cleanup();
  assert.doesNotThrow(() => events.emit("combat:hit", {
    attackerId: "player", hit: { targetId: "x", damageDealt: 1, killed: true }, position: new Vector3(),
  }));
  void manager;
});
