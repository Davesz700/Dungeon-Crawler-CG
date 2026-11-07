import assert from "node:assert/strict";
import test from "node:test";
import { Vector3 } from "three";
import { CombatManager } from "../src/combat/CombatManager.ts";
import { EventBus } from "../src/core/EventBus.ts";

/** Alvo mínimo com regras de HP iguais às do contrato Damageable. */
function target(id, faction, x, z, { hp = 50, radius = 0.4, height = 1.8 } = {}) {
  const position = new Vector3(x, 0, z);
  return {
    id, faction, maxHp: hp, collider: { radius, height }, hp,
    get isAlive() { return this.hp > 0; },
    getPosition: () => position.clone(),
    takeDamage(amount) {
      if (!this.isAlive) return { requested: amount, applied: 0, remainingHp: 0, killed: false };
      const applied = Math.min(amount, this.hp);
      this.hp -= applied;
      return { requested: amount, applied, remainingHp: this.hp, killed: this.hp === 0 };
    },
  };
}

const noWalls = { sweepSphere: () => null };
/** Parede plana em x = wallX, para testar o primeiro impacto. */
const wallAt = (wallX) => ({
  sweepSphere: (from, to, radius) => {
    if (to.x + radius < wallX) return null;
    const distance = Math.max(0, wallX - radius - from.x);
    return { position: new Vector3(wallX - radius, from.y, from.z), distance };
  },
});

function setup(world = noWalls) {
  const events = new EventBus();
  const log = [];
  events.on("combat:hit", (payload) => log.push(["hit", payload]));
  events.on("combat:projectile-ended", (payload) => log.push(["ended", payload]));
  return { combat: new CombatManager(events, world), log };
}

const melee = (attackerId, origin, direction, extra = {}) => ({
  kind: "melee", attackerId, origin, direction, damage: 10, range: 2, arcRadians: Math.PI / 2, ...extra,
});
const projectile = (attackerId, origin, direction, extra = {}) => ({
  kind: "projectile", attackerId, origin, direction, damage: 15, speed: 10, radius: 0.2, maxDistance: 10, ...extra,
});

test("melee atinge todos os adversários no arco e alcance, uma vez cada", () => {
  const { combat, log } = setup();
  const player = target("player", "player", 0, 0);
  const front = target("z1", "enemy", 0, 1.5);
  const diagonal = target("z2", "enemy", 0.9, 1.2);
  const behind = target("z3", "enemy", 0, -1.5);
  const far = target("z4", "enemy", 0, 4);
  for (const t of [player, front, diagonal, behind, far]) combat.registerTarget(t);
  const result = combat.attack(melee("player", new Vector3(), new Vector3(0, 0, 5)));
  assert.equal(result.accepted, true);
  assert.deepEqual(result.hits.map((h) => h.targetId).sort(), ["z1", "z2"]);
  assert.equal(front.hp, 40);
  assert.equal(behind.hp, 50);
  assert.equal(far.hp, 50);
  assert.equal(log.filter(([kind]) => kind === "hit").length, 2);
});

test("melee nunca atinge o próprio atacante nem a mesma facção", () => {
  const { combat } = setup();
  const zombie = target("z1", "enemy", 0, 0);
  const slime = target("s1", "enemy", 0, 1);
  const player = target("player", "player", 0, 1.2);
  for (const t of [zombie, slime, player]) combat.registerTarget(t);
  const result = combat.attack(melee("z1", new Vector3(), new Vector3(0, 0, 1)));
  assert.deepEqual(result.hits, [{ targetId: "player", damageDealt: 10, killed: false }]);
  assert.equal(zombie.hp, 50);
  assert.equal(slime.hp, 50);
});

test("rejeita atacante desconhecido ou morto e requisições inválidas", () => {
  const { combat } = setup();
  const dead = target("dead", "enemy", 0, 0, { hp: 0 });
  combat.registerTarget(dead);
  combat.registerTarget(target("player", "player", 0, 1));
  const origin = new Vector3();
  const forward = new Vector3(0, 0, 1);
  assert.deepEqual(combat.attack(melee("ghost", origin, forward)), { accepted: false, reason: "attacker-unavailable" });
  assert.deepEqual(combat.attack(melee("dead", origin, forward)), { accepted: false, reason: "attacker-unavailable" });
  for (const bad of [
    melee("player", origin, new Vector3()),
    melee("player", origin, forward, { damage: -1 }),
    melee("player", origin, forward, { range: Number.NaN }),
    melee("player", origin, forward, { arcRadians: 7 }),
    projectile("player", origin, forward, { speed: 0 }),
    projectile("player", new Vector3(Infinity, 0, 0), forward),
  ]) {
    assert.deepEqual(combat.attack(bad), { accepted: false, reason: "invalid-request" });
  }
});

test("a requisição não é modificada ao normalizar a direção", () => {
  const { combat } = setup();
  combat.registerTarget(target("player", "player", 0, 0));
  const direction = new Vector3(0, 0, 5);
  combat.attack(melee("player", new Vector3(), direction));
  assert.equal(direction.z, 5);
});

test("projétil retorna ID, percorre a trajetória e acerta apenas o primeiro alvo", () => {
  const { combat, log } = setup();
  combat.registerTarget(target("player", "player", 0, 0));
  const near = target("z1", "enemy", 4, 0);
  const behind = target("z2", "enemy", 6, 0);
  combat.registerTarget(near);
  combat.registerTarget(behind);
  const result = combat.attack(projectile("player", new Vector3(0, 1, 0), new Vector3(1, 0, 0)));
  assert.equal(result.kind, "projectile");
  assert.match(result.projectileId, /^projectile-/);
  assert.equal(combat.activeProjectiles, 1);
  // Um único frame longo cobre os dois alvos: o sweep escolhe o mais próximo.
  combat.update(1);
  assert.equal(near.hp, 35);
  assert.equal(behind.hp, 50);
  assert.equal(combat.activeProjectiles, 0);
  const [hit, ended] = log;
  assert.equal(hit[0], "hit");
  assert.equal(hit[1].projectileId, result.projectileId);
  assert.equal(ended[1].reason, "entity-hit");
  assert.equal(ended[1].targetId, "z1");
  assert.ok(Math.abs(ended[1].position.x - (4 - 0.4 - 0.2)) < 1e-6);
});

test("parede antes do alvo encerra o projétil sem dano", () => {
  const { combat, log } = setup(wallAt(3));
  combat.registerTarget(target("player", "player", 0, 0));
  const enemy = target("z1", "enemy", 5, 0);
  combat.registerTarget(enemy);
  combat.attack(projectile("player", new Vector3(0, 1, 0), new Vector3(1, 0, 0)));
  combat.update(1);
  assert.equal(enemy.hp, 50);
  assert.deepEqual(log.map(([kind, payload]) => [kind, payload.reason]), [["ended", "world-hit"]]);
});

test("projétil termina na distância máxima e ignora alvos acima dele", () => {
  const { combat, log } = setup();
  combat.registerTarget(target("player", "player", 0, 0));
  const low = target("s1", "enemy", 3, 0, { height: 0.5 });
  combat.registerTarget(low);
  combat.attack(projectile("player", new Vector3(0, 1.6, 0), new Vector3(1, 0, 0), { maxDistance: 5 }));
  for (let i = 0; i < 4; i++) combat.update(0.2);
  assert.equal(low.hp, 50);
  assert.equal(combat.activeProjectiles, 0);
  assert.equal(log.at(-1)[1].reason, "max-distance");
  assert.ok(Math.abs(log.at(-1)[1].position.x - 5) < 1e-6);
});

test("projétil disparado continua válido se o atacante morrer; reset limpa tudo", () => {
  const { combat } = setup();
  const zombie = target("z1", "enemy", 0, 0);
  const player = target("player", "player", 3, 0);
  combat.registerTarget(zombie);
  combat.registerTarget(player);
  combat.attack(projectile("z1", new Vector3(0, 1, 0), new Vector3(1, 0, 0)));
  zombie.takeDamage(1000);
  combat.update(1);
  assert.equal(player.hp, 35);
  combat.attack(projectile("player", new Vector3(3, 1, 0), new Vector3(-1, 0, 0)));
  combat.reset();
  assert.equal(combat.activeProjectiles, 0);
  assert.deepEqual(combat.attack(melee("player", new Vector3(), new Vector3(1, 0, 0))), {
    accepted: false, reason: "attacker-unavailable",
  });
});
