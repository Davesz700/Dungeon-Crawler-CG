import assert from "node:assert/strict";
import test from "node:test";
import { Group, Vector3 } from "three";
import { EventBus } from "../src/core/EventBus.ts";
import { DIFFICULTY, floorMultiplier, scaledMaxHp, scaledProfile } from "../src/entities/ai/difficulty.ts";
import { EnemyBrain } from "../src/entities/ai/EnemyBrain.ts";
import { GridPathfinder } from "../src/entities/ai/GridPathfinder.ts";
import { EntitiesManager } from "../src/entities/EntitiesManager.ts";
import { Slime, SLIME_AI } from "../src/entities/Slime.ts";
import { Zombie, ZOMBIE_AI } from "../src/entities/Zombie.ts";
import { FixedWorld } from "../src/world/FixedWorld.ts";

const DT = 1 / 60;
const center = (x, z) => new Vector3((x + 0.5) * 2, 0, (z + 0.5) * 2);

function fixedMap() {
  const world = new FixedWorld();
  world.initialize();
  return { world, map: world.getMap() };
}

function snapshot(position) {
  return { id: "player", alive: true, position: position.clone(), radius: 0.3, cell: { x: Math.floor(position.x / 2), z: Math.floor(position.z / 2) } };
}

function recordingCombat() {
  const attacks = [];
  return { attacks, attack: (request) => { attacks.push(request); return { accepted: true, kind: "melee", hits: [] }; } };
}

test("golpe do Player durante a preparação cancela o ataque do zumbi e o atordoa", () => {
  const { world, map } = fixedMap();
  const pathfinder = new GridPathfinder(map);
  const zombie = new Zombie("z");
  zombie.setPosition(center(4, 7));
  const player = center(4, 7).add(new Vector3(0, 0, 1.2));
  const brain = new EnemyBrain(zombie);
  const combat = recordingCombat();
  const context = () => ({ map, pathfinder, combat, target: snapshot(player) });
  for (let t = 0; t < 0.3; t += DT) brain.update(DT, context()); // percebe e começa a preparar
  assert.equal(brain.state, "attack");
  zombie.takeDamage(5);
  brain.update(DT, context());
  assert.ok(brain.staggered, "atordoado");
  assert.equal(brain.state, "chase", "preparação cancelada");
  for (let t = 0; t < ZOMBIE_AI.staggerDuration - 2 * DT; t += DT) brain.update(DT, context());
  assert.equal(combat.attacks.length, 0, "nenhum golpe sai durante o atordoamento");
  for (let t = 0; t < 2; t += DT) brain.update(DT, context());
  assert.ok(combat.attacks.length >= 1, "volta a atacar depois");
  zombie.dispose();
  world.dispose();
});

test("empurrão afasta do Player, respeita a distância do perfil e não atravessa paredes", () => {
  const { world, map } = fixedMap();
  const pathfinder = new GridPathfinder(map);
  const slime = new Slime("s");
  const start = center(4, 7);
  slime.setPosition(start);
  const brain = new EnemyBrain(slime);
  const player = start.clone().add(new Vector3(-1, 0, 0)); // Player à esquerda
  const context = () => ({ map, pathfinder, target: snapshot(player) });
  brain.update(DT, context());
  slime.takeDamage(1);
  for (let t = 0; t < SLIME_AI.staggerDuration; t += DT) brain.update(DT, context());
  const moved = slime.getPosition().sub(start);
  assert.ok(moved.x > SLIME_AI.knockback * 0.95, `empurrado ${moved.x.toFixed(2)} u para a direita`);
  assert.ok(Math.abs(moved.z) < 1e-6);
  // Encostado na parede leste: o empurrão para nela.
  const nearWall = new Vector3(17.4, 0, 13); // colisor (0,45) encostado na parede x = 18
  slime.setPosition(nearWall);
  const wallBrain = new EnemyBrain(slime);
  const left = nearWall.clone().add(new Vector3(-1, 0, 0));
  const wallContext = () => ({ map, pathfinder, target: snapshot(left) });
  wallBrain.update(DT, wallContext());
  slime.takeDamage(1);
  for (let t = 0; t < 1; t += DT) {
    wallBrain.update(DT, wallContext());
    assert.ok(map.canOccupy(slime.getPosition(), slime.collider.radius), "nunca dentro da parede");
  }
  slime.dispose();
  world.dispose();
});

test("inimigos vivos não se sobrepõem; o morto não é empurrado", () => {
  const { world, map } = fixedMap();
  const manager = new EntitiesManager(new Group(), new EventBus(), {
    counts: { zombies: 2, slimes: 1 }, reinforcements: false, textures: undefined,
  });
  manager.spawn(map, 1);
  const [a, b, c] = manager.getTargets();
  const spot = center(4, 7);
  for (const enemy of [a, b, c]) enemy.setPosition(spot);
  c.takeDamage(1000);
  for (let t = 0; t < 0.5; t += DT) manager.update(DT);
  const minimum = a.collider.radius + b.collider.radius;
  assert.ok(a.getPosition().distanceTo(b.getPosition()) >= minimum, "zumbis separados");
  for (const enemy of [a, b]) assert.ok(map.canOccupy(enemy.getPosition(), enemy.collider.radius));
  manager.dispose();
  world.dispose();
});

test("alerta acorda vizinhos que veem o inimigo, sem cascata e sem atravessar paredes", () => {
  const { world, map } = fixedMap();
  const target = { id: "player", isAlive: true, collider: { radius: 0.3, height: 1.8 }, getPosition: () => center(1, 8) };
  const manager = new EntitiesManager(new Group(), new EventBus(), {
    counts: { zombies: 4, slimes: 0 }, target, reinforcements: false, textures: undefined,
  });
  manager.spawn(map, 1);
  const [scout, near, chain, far] = manager.getTargets();
  scout.setPosition(center(2, 8)); // perto do Player: percebe
  near.setPosition(center(5, 8)); // a 6 u do scout, com visão livre
  chain.setPosition(center(8, 8)); // a 6 u do near, mas a 12 u do scout
  far.setPosition(center(8, 1)); // longe
  for (let t = 0; t < 0.6; t += DT) manager.update(DT);
  assert.notEqual(manager.getAIState(scout.id), "idle", "batedor percebeu o Player");
  assert.notEqual(manager.getAIState(near.id), "idle", "vizinho acordado pelo alerta");
  assert.equal(manager.getAIState(chain.id), "idle", "alertado não repassa o alerta");
  assert.equal(manager.getAIState(far.id), "idle");
  manager.dispose();
  world.dispose();
});

test("dificuldade por andar: andar 1 idêntico, crescimento limitado e determinístico", () => {
  assert.deepEqual(scaledProfile(ZOMBIE_AI, 1), ZOMBIE_AI);
  assert.equal(scaledMaxHp(60, 1), 60);
  const floor3 = scaledProfile(ZOMBIE_AI, 3);
  assert.ok(floor3.damage > ZOMBIE_AI.damage && floor3.speed > ZOMBIE_AI.speed);
  assert.ok(floor3.perceptionRadius > ZOMBIE_AI.perceptionRadius && floor3.loseRadius > floor3.perceptionRadius);
  assert.equal(scaledMaxHp(60, 3), 78);
  const huge = scaledProfile(ZOMBIE_AI, 1000);
  assert.equal(huge.speed, ZOMBIE_AI.speed * DIFFICULTY.speed.max);
  assert.equal(scaledMaxHp(60, 1000), 60 * DIFFICULTY.hp.max);
  assert.equal(floorMultiplier(DIFFICULTY.hp, -5), 1);
  assert.equal(new Zombie("z1", undefined, 3).maxHp, 78);
  assert.equal(new Slime("s1", undefined, 1).maxHp, 30);
});

test("inimigos ficam mais rápidos e atacam mais vezes a cada andar, sem encurtar a preparação", () => {
  const floor6 = scaledProfile(SLIME_AI, 6);
  assert.ok(Math.abs(floor6.speed - SLIME_AI.speed * 1.5) < 1e-9, "andar 6 = ×1,5");
  assert.ok(Math.abs(floor6.turnSpeed - SLIME_AI.turnSpeed * 1.5) < 1e-9);
  assert.ok(Math.abs(floor6.cooldown - SLIME_AI.cooldown / 1.5) < 1e-9, "ataca com mais frequência");
  assert.equal(floor6.windup, SLIME_AI.windup, "janela de reação do Player preservada");
  let previous = 0;
  for (let floor = 1; floor <= 10; floor++) {
    const speed = scaledProfile(ZOMBIE_AI, floor).speed;
    assert.ok(speed >= previous, "nunca fica mais lento");
    previous = speed;
  }
  // No teto, o slime (mais rápido) continua abaixo da caminhada do Player (4 u/s).
  assert.ok(scaledProfile(SLIME_AI, 1000).speed < 4);
  assert.ok(scaledProfile(ZOMBIE_AI, 3).damage > ZOMBIE_AI.damage);
});
