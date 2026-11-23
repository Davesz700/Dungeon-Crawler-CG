import assert from "node:assert/strict";
import test from "node:test";
import { Group, Vector3 } from "three";
import { CombatManager } from "../src/combat/CombatManager.ts";
import { EventBus } from "../src/core/EventBus.ts";
import { EntitiesManager } from "../src/entities/EntitiesManager.ts";
import { ZOMBIE_AI } from "../src/entities/Zombie.ts";
import { FixedWorld } from "../src/world/FixedWorld.ts";

const DT = 1 / 60;
const center = (x, z) => new Vector3((x + 0.5) * 2, 0, (z + 0.5) * 2);

/** Player mínimo: com `blocking`, absorve 60% do dano (como o escudo do Guerreiro). */
function player(position, hp = 500) {
  return {
    id: "player", faction: "player", hp, maxHp: hp, collider: { radius: 0.3, height: 1.8 },
    blocking: false, position: position.clone(),
    get isAlive() { return this.hp > 0; },
    getPosition() { return this.position.clone(); },
    takeDamage(amount) {
      const reduced = this.blocking ? amount * 0.4 : amount;
      const applied = Math.min(reduced, this.hp);
      this.hp -= applied;
      return { requested: amount, applied, remainingHp: this.hp, killed: this.hp === 0, blocked: this.blocking };
    },
  };
}

/** Um zumbi encarando o Player a 1,2 u, numa linha livre da sala fixa. */
function duel(hp) {
  const world = new FixedWorld();
  world.initialize();
  const map = world.getMap();
  const events = new EventBus();
  const combat = new CombatManager(events, map);
  const hero = player(center(4, 7).add(new Vector3(0, 0, 1.2)), hp);
  const manager = new EntitiesManager(new Group(), events, {
    counts: { zombies: 1, slimes: 0 }, target: hero, combat, reinforcements: false, textures: undefined,
  });
  manager.initialize();
  manager.spawn(map, 1);
  const [zombie] = manager.getTargets();
  zombie.setPosition(center(4, 7));
  combat.registerTarget(hero);
  combat.registerTarget(zombie);
  const log = [];
  for (const name of ["enemy:attack", "enemy:blocked"]) events.on(name, (payload) => log.push([name, payload]));
  const runUntil = (predicate, seconds = 3) => {
    for (let t = 0; t < seconds && !predicate(); t += DT) manager.update(DT);
  };
  return { world, map, hero, zombie, manager, log, runUntil, cleanup: () => { manager.dispose(); world.dispose(); } };
}

test("golpe no escudo: inimigo recua atordoado por mais tempo e publica enemy:blocked", () => {
  const { hero, zombie, manager, log, runUntil, cleanup } = duel();
  hero.blocking = true;
  const start = zombie.getPosition();
  runUntil(() => log.some(([name]) => name === "enemy:blocked"));
  const blocked = log.filter(([name]) => name === "enemy:blocked");
  assert.equal(blocked.length, 1);
  assert.equal(blocked[0][1].targetId, "player");
  assert.equal(blocked[0][1].kind, "zombie");
  assert.equal(hero.hp, 500 - ZOMBIE_AI.damage * 0.4, "escudo absorveu parte do dano");
  // O empurrão ocupa a primeira metade do atordoamento do bloqueio.
  for (let t = 0; t < ZOMBIE_AI.blockedStagger * 0.55; t += DT) manager.update(DT);
  const pushed = zombie.getPosition().distanceTo(start);
  assert.ok(pushed >= ZOMBIE_AI.blockedKnockback * 0.9, `recuou ${pushed.toFixed(2)} u`);
  // Atordoamento do bloqueio dura mais que o de um golpe comum: ainda sem novo ataque.
  for (let t = 0; t < ZOMBIE_AI.blockedStagger * 0.4; t += DT) manager.update(DT);
  assert.ok(ZOMBIE_AI.blockedStagger > ZOMBIE_AI.staggerDuration);
  assert.equal(log.filter(([name, p]) => name === "enemy:attack" && p.phase === "windup").length, 1, "ainda desequilibrado: não prepara outro golpe");
  cleanup();
});

test("sem escudo não há recuo nem enemy:blocked", () => {
  const { zombie, log, runUntil, manager, cleanup } = duel();
  runUntil(() => log.some(([name, p]) => name === "enemy:attack" && p.phase === "strike"));
  manager.update(DT);
  assert.equal(log.filter(([name]) => name === "enemy:blocked").length, 0);
  assert.ok(zombie.getPosition().distanceTo(center(4, 7)) < 0.05, "não foi empurrado");
  cleanup();
});

test("golpe fatal com escudo erguido não conta como defesa", () => {
  const { hero, log, runUntil, cleanup } = duel(3); // menos HP que o dano reduzido (16 × 0,4)
  hero.blocking = true;
  runUntil(() => !hero.isAlive);
  assert.equal(hero.isAlive, false);
  assert.equal(log.filter(([name]) => name === "enemy:blocked").length, 0);
  cleanup();
});

test("enemy:attack publica a preparação e depois o golpe, uma vez cada, com posição copiada", () => {
  const { zombie, log, runUntil, cleanup } = duel();
  runUntil(() => log.some(([name, p]) => name === "enemy:attack" && p.phase === "strike"));
  const attacks = log.filter(([name]) => name === "enemy:attack").map(([, p]) => p);
  assert.deepEqual(attacks.map((p) => p.phase), ["windup", "strike"]);
  assert.ok(attacks.every((p) => p.entityId === zombie.id && p.kind === "zombie"));
  attacks[0].position.x = 999;
  assert.notEqual(zombie.getPosition().x, 999);
  cleanup();
});

test("enemy:reinforcement sai uma vez por reforço, com o id do novo inimigo", () => {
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
  const spawned = [];
  events.on("enemy:reinforcement", (payload) => spawned.push(payload));
  manager.spawn(hiddenMap, 1);
  const initial = new Set(manager.getTargets().map((e) => e.id));
  for (let t = 0; t < 1.5; t += 0.1) manager.update(0.1);
  assert.equal(spawned.length, 1);
  assert.ok(!initial.has(spawned[0].entityId));
  assert.ok(manager.getTargets().some((e) => e.id === spawned[0].entityId));
  manager.dispose();
  world.dispose();
});

test("armadura passiva reduz dano sem provocar reação de escudo", () => {
 const {hero,log,runUntil,cleanup}=duel();
 hero.takeDamage=function(amount){const applied=amount*.7;this.hp-=applied;return {requested:amount,applied,remainingHp:this.hp,killed:false};};
 runUntil(()=>log.some(([name,p])=>name==='enemy:attack'&&p.phase==='strike'));
 assert.ok(hero.hp<500);assert.equal(log.filter(([name])=>name==='enemy:blocked').length,0);cleanup();
});
