import assert from "node:assert/strict";
import test from "node:test";
import { Color, Group, Vector3 } from "three";
import { CombatManager, segmentCylinderDistance } from "../src/combat/CombatManager.ts";
import { CRITICAL_IMPACT } from "../src/combat/ProjectileVisuals.ts";
import { EventBus } from "../src/core/EventBus.ts";
import { FixedWorld } from "../src/world/FixedWorld.ts";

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

test("projéteis são desenhados na cena, aparecem após sair da câmera e mostram o impacto", () => {
  const scene = new Group();
  const events = new EventBus();
  const combat = new CombatManager(events, wallAt(6), { scene });
  combat.registerTarget(target("player", "player", 0, 0));
  const root = scene.getObjectByName("combat-projectiles");
  assert.ok(root, "grupo próprio adicionado à cena");
  combat.attack(projectile("player", new Vector3(0, 1.6, 0), new Vector3(1, 0, 0)));
  const bolt = root.getObjectByName("projectile");
  assert.equal(bolt.visible, false, "oculto enquanto está junto da câmera");
  combat.update(0.02); // 0,2 u
  assert.equal(bolt.visible, false);
  combat.update(0.05); // 0,7 u
  assert.equal(bolt.visible, true);
  assert.ok(Math.abs(bolt.position.x - 0.7) < 1e-6, "acompanha a posição lógica");
  combat.update(1); // atinge a parede em x = 6
  assert.deepEqual(combat.visualCounts, { projectiles: 0, impacts: 1 });
  combat.update(0.3);
  assert.deepEqual(combat.visualCounts, { projectiles: 0, impacts: 0 }, "impacto some após 0,25 s");
});

test("visuais reaproveitam malhas, somem no reset e liberam recursos no dispose", () => {
  const scene = new Group();
  const combat = new CombatManager(new EventBus(), noWalls, { scene });
  const shooter = target("player", "player", 0, 0);
  combat.registerTarget(shooter);
  const fire = () => combat.attack(projectile("player", new Vector3(0, 1.6, 0), new Vector3(1, 0, 0), { maxDistance: 2 }));
  fire();
  const first = scene.getObjectByName("projectile");
  combat.update(1); // distância máxima: some sem impacto
  assert.deepEqual(combat.visualCounts, { projectiles: 0, impacts: 0 });
  fire();
  assert.equal(scene.getObjectByName("projectile"), first, "malha reaproveitada do pool");
  const disposed = [];
  scene.traverse((object) => {
    if (object.isMesh) {
      object.geometry.addEventListener("dispose", () => disposed.push("geometry"));
      object.material.addEventListener("dispose", () => disposed.push("material"));
    }
  });
  combat.reset();
  assert.deepEqual(combat.visualCounts, { projectiles: 0, impacts: 0 });
  combat.dispose();
  assert.ok(disposed.includes("geometry") && disposed.includes("material"));
  assert.equal(scene.children.length, 0, "grupo removido da cena");
});

test("projétil crítico que acerta uma entidade gera impacto dourado, maior e mais longo", () => {
  const fireAt = (critical, world = noWalls) => {
    const scene = new Group();
    const combat = new CombatManager(new EventBus(), world, { scene });
    combat.registerTarget(target("player", "player", 0, 0));
    combat.registerTarget(target("enemy", "enemy", 0, 3, { hp: 100 }));
    combat.attack(projectile("player", new Vector3(0, 1, 0), new Vector3(0, 0, 1), { critical }));
    combat.update(0.4); // acerta o alvo em z ≈ 2,4
    return { scene, combat };
  };
  const normal = fireAt(false);
  assert.ok(normal.scene.getObjectByName("impact"));
  assert.equal(normal.scene.getObjectByName("critical-impact"), undefined);
  const critical = fireAt(true);
  const impact = critical.scene.getObjectByName("critical-impact");
  assert.ok(impact, "impacto crítico na cena");
  assert.equal(impact.material.color.getHexString(), new Color(CRITICAL_IMPACT.color).getHexString());
  normal.combat.update(0.3);
  critical.combat.update(0.3);
  assert.equal(normal.combat.visualCounts.impacts, 0, "impacto comum some em 0,25 s");
  assert.equal(critical.combat.visualCounts.impacts, 1, "impacto crítico ainda visível");
  critical.combat.update(0.2);
  assert.equal(critical.combat.visualCounts.impacts, 0);
  // Crítico que bate na parede não acertou ninguém: impacto comum.
  const scene = new Group();
  const combat = new CombatManager(new EventBus(), wallAt(2), { scene });
  combat.registerTarget(target("player", "player", 0, 0));
  combat.attack(projectile("player", new Vector3(0, 1.6, 0), new Vector3(1, 0, 0), { critical: true }));
  combat.update(1);
  assert.ok(scene.getObjectByName("impact"));
  assert.equal(scene.getObjectByName("critical-impact"), undefined);
  for (const c of [normal.combat, critical.combat, combat]) c.dispose();
});

test("sem cena, o Combat continua apenas lógico", () => {
  const { combat } = setup();
  assert.equal(combat.visualCounts, null);
});

test("golpes não atravessam pilares do World real", () => {
  const world = new FixedWorld();
  world.initialize();
  const { combat, log } = setup(world.getMap());
  const player = target("player", "player", 5.5, 11);
  const enemy = target("enemy", "enemy", 8.5, 11);
  combat.registerTarget(player);
  combat.registerTarget(enemy);
  const result = combat.attack(melee(player.id, player.getPosition(), new Vector3(1, 0, 0), { range: 3.5 }));
  assert.equal(result.accepted, true);
  assert.deepEqual(result.hits, []);
  assert.equal(enemy.hp, enemy.maxHp);
  assert.equal(log.length, 0);
  combat.dispose();
  world.dispose();
});

test("magia vertical e inclinada detecta entrada pelo topo/base do cilindro", () => {
  const enemy = target("enemy", "enemy", 0, 0, { height: 1, radius: 0.5 });
  assert.equal(segmentCylinderDistance(new Vector3(0, 3, 0), new Vector3(0, -1, 0), 5, 0.2, enemy), 1.8);
  assert.equal(segmentCylinderDistance(new Vector3(0, -3, 0), new Vector3(0, 1, 0), 5, 0.2, enemy), 2.8);
  assert.equal(segmentCylinderDistance(new Vector3(2, 3, 0), new Vector3(0, -1, 0), 5, 0.2, enemy), null);
  const direction = new Vector3(1, -2, 0).normalize();
  const distance = segmentCylinderDistance(new Vector3(-1, 3, 0), direction, 5, 0.2, enemy);
  assert.ok(distance !== null, "entra no círculo acima do alvo e depois cruza o topo");
  assert.ok(Math.abs(3 + direction.y * distance - 1.2) < 1e-6);
  assert.equal(segmentCylinderDistance(new Vector3(0, 3, 0), new Vector3(0, -1, 0), 1, 0.2, enemy), null);
});

test('projétil preserva dano e crítico do disparo após mudar a requisição',()=>{
 const {combat,log}=setup();
 const player=target('player','player',0,0),enemy=target('enemy','enemy',0,3,{hp:100});
 combat.registerTarget(player);combat.registerTarget(enemy);
 const shot=projectile('player',new Vector3(0,1,0),new Vector3(0,0,1),{damage:60,critical:true});
 assert.equal(combat.attack(shot).accepted,true);
 shot.damage=1;shot.critical=false;
 combat.update(.4);
 assert.equal(enemy.hp,40);
 assert.equal(log.find(([kind])=>kind==='hit')[1].hit.critical,true);
 combat.dispose();
});
