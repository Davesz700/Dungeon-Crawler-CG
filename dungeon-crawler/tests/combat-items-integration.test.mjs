/**
 * Sinais de Combat & Entities dos quais Items depende (docs/modules/items-design.md §3, §7 e §8):
 * - crítico: um sorteio por ataque, compartilhado por todos os alvos do golpe;
 * - `blocked`: distingue escudo (desgasta o escudo) de redução passiva (desgasta armadura);
 * - `enemy:defeated`: uma vez por inimigo, com `killerId`, `floor` e `position` — base do loot.
 */
import assert from "node:assert/strict";
import test from "node:test";
import { Group, Vector3 } from "three";
import { CombatManager } from "../src/combat/CombatManager.ts";
import { EventBus } from "../src/core/EventBus.ts";
import { EntitiesManager } from "../src/entities/EntitiesManager.ts";
import { FixedWorld } from "../src/world/FixedWorld.ts";

const DT = 1 / 60;
const noWalls = { sweepSphere: () => null };
const center = (x, z) => new Vector3((x + 0.5) * 2, 0, (z + 0.5) * 2);

/**
 * Alvo mínimo do contrato Damageable. `reduce` (0..1) e `blocking` simulam
 * redução passiva (armadura) e escudo erguido, como o Player real.
 */
function target(id, faction, x, z, { hp = 100, reduce = 0, blocking = false } = {}) {
  const position = new Vector3(x, 0, z);
  return {
    id, faction, hp, maxHp: hp, collider: { radius: 0.4, height: 1.8 }, reduce, blocking,
    get isAlive() { return this.hp > 0; },
    getPosition: () => position.clone(),
    takeDamage(amount) {
      const applied = Math.min(amount * (1 - this.reduce) * (this.blocking ? 0.4 : 1), this.hp);
      this.hp -= applied;
      return {
        requested: amount, applied, remainingHp: this.hp, killed: this.hp === 0,
        ...(this.blocking ? { blocked: true } : {}),
      };
    },
  };
}

function combatWithLog() {
  const events = new EventBus();
  const hits = [];
  events.on("combat:hit", (payload) => hits.push(payload));
  return { events, hits, combat: new CombatManager(events, noWalls) };
}

const melee = (attackerId, extra = {}) => ({
  kind: "melee", attackerId, origin: new Vector3(), direction: new Vector3(0, 0, 1),
  damage: 10, range: 2, arcRadians: Math.PI / 2, ...extra,
});

const shot = (attackerId, extra = {}) => ({
  kind: "projectile", attackerId, origin: new Vector3(0, 1, 0), direction: new Vector3(0, 0, 1),
  damage: 10, speed: 10, radius: 0.2, maxDistance: 10, ...extra,
});

// --- Crítico -----------------------------------------------------------------

test("crítico em área: todos os alvos do mesmo golpe compartilham o resultado", () => {
  for (const critical of [true, false]) {
    const { combat, hits } = combatWithLog();
    combat.registerTarget(target("player", "player", 0, 0));
    for (const [id, x] of [["a", -0.6], ["b", 0], ["c", 0.6]]) combat.registerTarget(target(id, "enemy", x, 1.4));
    const result = combat.attack(melee("player", critical ? { critical: true } : {}));
    assert.equal(result.hits.length, 3, "golpe em área acerta os três");
    assert.ok(result.hits.every((hit) => (hit.critical === true) === critical), "resultado da requisição");
    assert.ok(hits.every(({ hit }) => (hit.critical === true) === critical), "mesmo resultado em combat:hit");
    combat.dispose();
  }
});

test("o Combat não sorteia crítico: sem `critical` na requisição, nenhum acerto é crítico", () => {
  const { combat, hits } = combatWithLog();
  combat.registerTarget(target("player", "player", 0, 0));
  combat.registerTarget(target("enemy", "enemy", 0, 1.4));
  for (let i = 0; i < 50; i++) combat.attack(melee("player", { damage: 1 }));
  assert.equal(hits.length, 50);
  assert.ok(hits.every(({ hit }) => hit.critical === undefined));
  combat.dispose();
});

// --- Bloqueio -----------------------------------------------------------------

test("`blocked` do alvo chega ao acerto (melee e projétil); redução passiva não marca bloqueio", () => {
  const cases = [
    { name: "escudo", options: { blocking: true }, blocked: true },
    { name: "armadura", options: { reduce: 0.3 }, blocked: false },
    { name: "escudo + armadura", options: { blocking: true, reduce: 0.3 }, blocked: true },
    { name: "sem proteção", options: {}, blocked: false },
  ];
  for (const { name, options, blocked } of cases) {
    for (const kind of ["melee", "projectile"]) {
      const { combat, hits } = combatWithLog();
      const hero = target("player", "player", 0, 1.4, options);
      combat.registerTarget(hero);
      combat.registerTarget(target("enemy", "enemy", 0, 0));
      const result = combat.attack(kind === "melee" ? melee("enemy") : shot("enemy"));
      assert.equal(result.accepted, true);
      if (kind === "projectile") combat.update(0.5);
      assert.equal(hits.length, 1, `${name}/${kind}: um acerto`);
      assert.equal(hits[0].hit.blocked === true, blocked, `${name}/${kind}: blocked`);
      if (kind === "melee") assert.equal(result.hits[0].blocked === true, blocked, `${name}: resultado do melee`);
      assert.ok(hits[0].hit.damageDealt < 10 || !blocked, `${name}/${kind}: dano reduzido`);
      combat.dispose();
    }
  }
});

// --- enemy:defeated -----------------------------------------------------------

/** Andar fixo com um zumbi, Player registrado no Combat e log de eventos de morte. */
function floorWithZombie({ floor = 1, reinforcements = false, map: mapOverride } = {}) {
  const world = new FixedWorld();
  world.initialize();
  const map = mapOverride?.(world.getMap()) ?? world.getMap();
  const events = new EventBus();
  const combat = new CombatManager(events, noWalls);
  const hero = target("player", "player", 3, 3, { hp: 10_000 }); // dentro da sala fixa
  const manager = new EntitiesManager(new Group(), events, {
    counts: { zombies: 1, slimes: 0 }, target: hero, combat, reinforcements, textures: undefined,
  });
  manager.initialize();
  manager.spawn(map, floor);
  combat.registerTarget(hero);
  for (const enemy of manager.getTargets()) combat.registerTarget(enemy);
  const log = [];
  for (const name of ["entity:died", "enemy:defeated", "enemy:reinforcement"]) {
    events.on(name, (payload) => log.push([name, payload]));
  }
  /** Golpe fatal do Player a partir de 1 u do inimigo, mirando nele. */
  const kill = (enemy) => {
    const position = enemy.getPosition();
    const origin = position.clone().add(new Vector3(0, 0, -1));
    return combat.attack({
      kind: "melee", attackerId: "player", origin, direction: new Vector3(0, 0, 1),
      damage: 100_000, range: 2, arcRadians: Math.PI / 2,
    });
  };
  const named = (name) => log.filter(([event]) => event === name).map(([, payload]) => payload);
  return {
    world, map, combat, hero, manager, log, kill, named,
    cleanup: () => { manager.dispose(); combat.dispose(); world.dispose(); },
  };
}

test("enemy:defeated sai uma vez por inimigo morto pelo Player, com killerId, andar e posição", () => {
  const { manager, kill, named, cleanup } = floorWithZombie({ floor: 3 });
  const [zombie] = manager.getTargets();
  zombie.setPosition(center(4, 7));
  const where = zombie.getPosition();
  const result = kill(zombie);
  assert.ok(result.accepted && result.hits[0]?.killed, "golpe fatal do Player");
  for (let t = 0; t < 1.5; t += DT) manager.update(DT); // além da animação de morte e da remoção
  const defeated = named("enemy:defeated");
  assert.equal(defeated.length, 1, "uma vez, mesmo após vários frames e a remoção do corpo");
  assert.equal(named("entity:died").length, 1);
  const [event] = defeated;
  assert.equal(event.entityId, zombie.id);
  assert.equal(event.killerId, "player", "Items só sorteia drop para derrotas do Player");
  assert.equal(event.floor, 3, "Items ignora derrotas de outro andar");
  assert.equal(event.kind, "zombie");
  assert.ok(event.points > 0);
  assert.ok(event.position.distanceTo(where) < 1e-6, "drop nasce onde o inimigo caiu");
  event.position.x = 999;
  assert.notEqual(zombie.getPosition().x, 999, "posição publicada é cópia");
  cleanup();
});

test("morte fora do Combat publica killerId null (sem drop)", () => {
  const { manager, named, cleanup } = floorWithZombie();
  const [zombie] = manager.getTargets();
  zombie.takeDamage(100_000); // dano que não veio de combat:hit
  manager.update(DT);
  const [event] = named("enemy:defeated");
  assert.equal(event.entityId, zombie.id);
  assert.equal(event.killerId, null);
  cleanup();
});

test("o morto sai do Combat: golpes seguintes não geram novos acertos nem nova derrota", () => {
  const { manager, kill, named, cleanup } = floorWithZombie();
  const [zombie] = manager.getTargets();
  zombie.setPosition(center(4, 7));
  kill(zombie);
  manager.update(DT);
  const again = kill(zombie);
  assert.equal(again.accepted, true);
  assert.equal(again.hits.length, 0, "alvo removido do Combat");
  for (let t = 0; t < 0.5; t += DT) manager.update(DT);
  assert.equal(named("enemy:defeated").length, 1);
  cleanup();
});

test("reforço morto pelo Player também publica enemy:defeated com killerId", () => {
  const { manager, kill, named, cleanup } = floorWithZombie({
    reinforcements: { interval: 1 },
    // Sweep sempre bloqueado: qualquer célula distante conta como escondida do Player.
    map: (map) => ({ ...map, sweepSphere: (from) => ({ position: from.clone(), distance: 0 }) }),
  });
  for (let t = 0; t < 1.5 && named("enemy:reinforcement").length === 0; t += 0.1) manager.update(0.1);
  const [spawned] = named("enemy:reinforcement");
  assert.ok(spawned, "reforço surgiu");
  const reinforcement = manager.getTargets().find((enemy) => enemy.id === spawned.entityId);
  const result = kill(reinforcement);
  assert.ok(result.hits.some((hit) => hit.targetId === spawned.entityId && hit.killed), "registrado no Combat pelo Entities");
  manager.update(DT);
  const defeated = named("enemy:defeated").filter((event) => event.entityId === spawned.entityId);
  assert.equal(defeated.length, 1);
  assert.equal(defeated[0].killerId, "player");
  cleanup();
});
