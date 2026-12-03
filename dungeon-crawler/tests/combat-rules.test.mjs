import assert from "node:assert/strict";
import test from "node:test";
import { Group, MeshStandardMaterial, Vector3 } from "three";
import { CRITICAL_FLASH_DURATION } from "../src/entities/Enemy.ts";
import { EventBus } from "../src/core/EventBus.ts";
import { DIFFICULTY, floorMultiplier, scaledMaxHp, scaledProfile } from "../src/entities/ai/difficulty.ts";
import { EnemyBrain, NORMAL_HIT_KNOCKBACK_SCALE } from "../src/entities/ai/EnemyBrain.ts";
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

/** Distância (em X) que o slime é empurrado por um golpe, comum ou crítico, com o Player à esquerda. */
function knockbackDistance(map, pathfinder, critical) {
  const slime = new Slime(critical ? "crit" : "normal");
  const start = center(4, 7);
  slime.setPosition(start);
  const brain = new EnemyBrain(slime);
  const player = start.clone().add(new Vector3(-1, 0, 0)); // Player à esquerda
  const context = () => ({ map, pathfinder, target: snapshot(player) });
  brain.update(DT, context());
  slime.takeDamage(1);
  if (critical) brain.markCriticalHit();
  for (let t = 0; t < SLIME_AI.staggerDuration; t += DT) brain.update(DT, context());
  const moved = slime.getPosition().sub(start);
  slime.dispose();
  assert.ok(Math.abs(moved.z) < 1e-6);
  return moved.x;
}

test("golpe comum empurra metade da distância do perfil; crítico empurra a distância cheia", () => {
  const { world, map } = fixedMap();
  const pathfinder = new GridPathfinder(map);
  const normal = knockbackDistance(map, pathfinder, false);
  const critical = knockbackDistance(map, pathfinder, true);
  const half = SLIME_AI.knockback * NORMAL_HIT_KNOCKBACK_SCALE;
  assert.ok(Math.abs(normal - half) < 1e-6, `comum: ${normal.toFixed(2)} u (esperado ${half})`);
  assert.ok(Math.abs(critical - SLIME_AI.knockback) < 1e-6, `crítico: ${critical.toFixed(2)} u`);
  world.dispose();
});

test("o aviso de crítico vale só para o golpe seguinte", () => {
  const { world, map } = fixedMap();
  const pathfinder = new GridPathfinder(map);
  const slime = new Slime("s");
  const start = center(4, 7);
  slime.setPosition(start);
  const brain = new EnemyBrain(slime);
  const player = start.clone().add(new Vector3(-1, 0, 0));
  const context = () => ({ map, pathfinder, target: snapshot(player) });
  brain.markCriticalHit(); // aviso sem dano é descartado no update
  brain.update(DT, context());
  slime.takeDamage(1);
  for (let t = 0; t < SLIME_AI.staggerDuration; t += DT) brain.update(DT, context());
  const moved = slime.getPosition().x - start.x;
  assert.ok(Math.abs(moved - SLIME_AI.knockback * NORMAL_HIT_KNOCKBACK_SCALE) < 1e-6);
  slime.dispose();
  world.dispose();
});

test("EntitiesManager repassa o crítico de combat:hit ao cérebro do inimigo atingido", () => {
  const measure = (isCritical) => {
    const { world, map } = fixedMap();
    const events = new EventBus();
    const start = center(4, 7);
    const target = { id: "player", isAlive: true, collider: { radius: 0.3, height: 1.8 }, getPosition: () => start.clone().add(new Vector3(-1, 0, 0)) };
    const manager = new EntitiesManager(new Group(), events, {
      counts: { zombies: 0, slimes: 1 }, target, reinforcements: false, textures: undefined,
    });
    manager.initialize();
    manager.spawn(map, 1);
    const [slime] = manager.getTargets();
    slime.setPosition(start);
    manager.update(DT);
    const before = slime.getPosition();
    const result = slime.takeDamage(1);
    events.emit("combat:hit", {
      attackerId: "player",
      hit: { targetId: slime.id, damageDealt: result.applied, killed: false, ...(isCritical ? { critical: true } : {}) },
      position: slime.getPosition(),
    });
    for (let t = 0; t < SLIME_AI.staggerDuration; t += DT) manager.update(DT);
    const moved = slime.getPosition().x - before.x;
    manager.dispose();
    world.dispose();
    return moved;
  };
  const normal = measure(false);
  const critical = measure(true);
  assert.ok(Math.abs(normal - SLIME_AI.knockback * NORMAL_HIT_KNOCKBACK_SCALE) < 1e-6, `comum ${normal.toFixed(2)} u`);
  assert.ok(Math.abs(critical - SLIME_AI.knockback) < 1e-6, `crítico ${critical.toFixed(2)} u`);
});

/** Emissive do primeiro material padrão do modelo (o flash de dano altera todos igualmente). */
function emissiveOf(enemy) {
  let material = null;
  enemy.object3D.traverse((object) => {
    if (!material && object.isMesh && object.material instanceof MeshStandardMaterial) material = object.material;
  });
  return material.emissive.clone();
}

test("crítico troca o flash vermelho por um dourado, mais longo", () => {
  const resting = emissiveOf(new Zombie("rest"));
  const normal = new Zombie("normal");
  const critical = new Zombie("critical");
  normal.takeDamage(1);
  critical.takeDamage(1);
  critical.markCriticalHit();
  normal.update(DT);
  critical.update(DT);
  // Dourado tem bem mais verde que o vermelho do golpe comum.
  assert.ok(emissiveOf(critical).g > emissiveOf(normal).g + 0.2, "flash dourado");
  for (let t = DT; t < 0.25; t += DT) { normal.update(DT); critical.update(DT); }
  assert.ok(emissiveOf(normal).equals(resting), "flash comum já terminou");
  assert.ok(!emissiveOf(critical).equals(resting), "flash crítico ainda visível");
  for (let t = 0; t < CRITICAL_FLASH_DURATION; t += DT) critical.update(DT);
  assert.ok(emissiveOf(critical).equals(resting), "flash crítico termina");
  // Aviso de crítico sem dano recente não acende nada.
  const idle = new Zombie("idle");
  idle.markCriticalHit();
  idle.update(DT);
  assert.ok(emissiveOf(idle).equals(resting));
  for (const z of [normal, critical, idle]) z.dispose();
});

test("empurrão não atravessa paredes", () => {
  const { world, map } = fixedMap();
  const pathfinder = new GridPathfinder(map);
  const slime = new Slime("s");
  // Encostado na parede leste: o empurrão para nela.
  const nearWall = new Vector3(17.4, 0, 13); // colisor (0,45) encostado na parede x = 18
  slime.setPosition(nearWall);
  const wallBrain = new EnemyBrain(slime);
  const left = nearWall.clone().add(new Vector3(-1, 0, 0));
  const wallContext = () => ({ map, pathfinder, target: snapshot(left) });
  wallBrain.update(DT, wallContext());
  slime.takeDamage(1);
  wallBrain.markCriticalHit(); // empurrão cheio contra a parede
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
