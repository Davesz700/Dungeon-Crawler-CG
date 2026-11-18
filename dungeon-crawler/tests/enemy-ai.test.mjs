import assert from "node:assert/strict";
import test from "node:test";
import { Group, Vector3 } from "three";
import { CombatManager } from "../src/combat/CombatManager.ts";
import { EventBus } from "../src/core/EventBus.ts";
import { EnemyBrain } from "../src/entities/ai/EnemyBrain.ts";
import { GridPathfinder } from "../src/entities/ai/GridPathfinder.ts";
import { EntitiesManager } from "../src/entities/EntitiesManager.ts";
import { ZOMBIE_AI } from "../src/entities/Zombie.ts";
import { FixedWorld } from "../src/world/FixedWorld.ts";

const DT = 1 / 60;
const center = (x, z) => new Vector3((x + 0.5) * 2, 0, (z + 0.5) * 2);

function fixedMap() {
  const world = new FixedWorld();
  world.initialize();
  return { world, map: world.getMap() };
}

/** Corpo mínimo controlado pelo cérebro; registra as poses pedidas. */
function body(position, ai = {}, { hp = 60, radius = 0.35 } = {}) {
  return {
    id: "enemy-1",
    faction: "enemy",
    hp,
    maxHp: hp,
    get isAlive() { return this.hp > 0; },
    collider: { radius, height: 1.8 },
    ai: { ...ZOMBIE_AI, ...ai },
    worldPosition: position.clone(),
    heading: 0,
    poses: [],
    setPose(pose) { this.poses.push({ ...pose }); },
    getPosition() { return this.worldPosition.clone(); },
    takeDamage(amount) {
      const applied = Math.min(amount, this.hp);
      this.hp -= applied;
      return { requested: amount, applied, remainingHp: this.hp, killed: this.hp === 0 };
    },
  };
}

/** Alvo parado (o Player), também Damageable para o CombatManager. */
function player(position, hp = 100) {
  return {
    id: "player", faction: "player", hp, maxHp: hp, collider: { radius: 0.3, height: 1.8 },
    position: position.clone(),
    get isAlive() { return this.hp > 0; },
    getPosition() { return this.position.clone(); },
    takeDamage(amount) {
      const applied = Math.min(amount, this.hp);
      this.hp -= applied;
      return { requested: amount, applied, remainingHp: this.hp, killed: this.hp === 0 };
    },
  };
}

function context(map, pathfinder, target, combat) {
  return {
    map, pathfinder, combat,
    target: target && {
      id: target.id,
      alive: target.isAlive,
      position: target.getPosition(),
      radius: target.collider.radius,
      cell: { x: Math.floor(target.position.x / 2), z: Math.floor(target.position.z / 2) },
    },
  };
}

function run(brain, seconds, makeContext, onStep = () => {}) {
  for (let t = 0; t < seconds; t += DT) {
    brain.update(DT, makeContext());
    onStep();
  }
}

test("fica parado fora da percepção e persegue ao perceber o Player", () => {
  const { world, map } = fixedMap();
  const pathfinder = new GridPathfinder(map);
  const enemy = body(center(1, 8));
  const brain = new EnemyBrain(enemy);
  const target = player(center(8, 1));
  run(brain, 0.5, () => context(map, pathfinder, target));
  assert.equal(brain.state, "idle");
  assert.ok(enemy.worldPosition.equals(center(1, 8)), "parado não se move");
  target.position.copy(center(4, 7));
  run(brain, 0.5, () => context(map, pathfinder, target));
  assert.equal(brain.state, "chase");
  world.dispose();
});

test("linha de visão bloqueada por obstáculo impede a percepção; dano provoca perseguição", () => {
  const { world, map } = fixedMap();
  const pathfinder = new GridPathfinder(map);
  // Caixote em (4, 4) entre os dois.
  const enemy = body(center(2, 4), { perceptionRadius: 10 });
  const brain = new EnemyBrain(enemy);
  const target = player(center(6, 4));
  run(brain, 1, () => context(map, pathfinder, target));
  assert.equal(brain.state, "idle");
  enemy.takeDamage(5);
  brain.update(DT, context(map, pathfinder, target));
  assert.equal(brain.state, "chase");
  world.dispose();
});

test("navega pela grade contornando obstáculos sem entrar no cenário e alcança o alcance de ataque", () => {
  const { world, map } = fixedMap();
  const pathfinder = new GridPathfinder(map);
  const enemy = body(center(1, 8), { perceptionRadius: 30, loseRadius: 40, requiresLineOfSight: false });
  const brain = new EnemyBrain(enemy);
  const target = player(center(8, 1));
  let reached = false;
  // Caminho de ~22 u a 1,6 u/s: até ~14 s simulados.
  run(brain, 20, () => context(map, pathfinder, target), () => {
    assert.ok(map.canOccupy(enemy.worldPosition, enemy.collider.radius), "posição sempre livre");
    if (brain.state === "attack") reached = true;
  });
  assert.ok(reached, "chega ao alcance e passa a atacar");
  const distance = Math.hypot(enemy.worldPosition.x - target.position.x, enemy.worldPosition.z - target.position.z);
  assert.ok(distance <= ZOMBIE_AI.attackRange + 0.3 + 1e-6);
  world.dispose();
});

test("ataca pelo CombatSystem após a preparação e respeita o cooldown", () => {
  const { world, map } = fixedMap();
  const pathfinder = new GridPathfinder(map);
  const events = new EventBus();
  const combat = new CombatManager(events, map);
  const enemy = body(center(4, 7));
  const target = player(center(4, 7).add(new Vector3(0, 0, 1.2)));
  combat.registerTarget(enemy);
  combat.registerTarget(target);
  const hits = [];
  events.on("combat:hit", ({ attackerId, hit }) => hits.push([attackerId, hit.damageDealt]));
  const brain = new EnemyBrain(enemy);
  // Já ao alcance: percebe, gira, prepara e golpeia.
  run(brain, ZOMBIE_AI.windup * 0.9, () => context(map, pathfinder, target, combat));
  assert.equal(target.hp, 100, "sem dano durante a preparação");
  run(brain, 0.2, () => context(map, pathfinder, target, combat));
  assert.equal(target.hp, 100 - ZOMBIE_AI.damage);
  assert.ok(enemy.poses.some((pose) => pose.windup > 0 && pose.windup < 1 && pose.strike === 0), "pose de preparação");
  assert.ok(enemy.poses.some((pose) => pose.strike === 1 && pose.windup === 0), "pose de golpe");
  // Em 3 s cabem no máximo 1 + floor(3 / (cooldown)) golpes.
  run(brain, 3, () => context(map, pathfinder, target, combat));
  const total = hits.length;
  assert.ok(total >= 2 && total <= 1 + Math.floor(3.2 / ZOMBIE_AI.cooldown), `golpes: ${total}`);
  assert.ok(hits.every(([attacker, damage]) => attacker === "enemy-1" && damage === ZOMBIE_AI.damage));
  world.dispose();
});

test("desiste quando o alvo morre ou se afasta; morto não se move nem ataca", () => {
  const { world, map } = fixedMap();
  const pathfinder = new GridPathfinder(map);
  const enemy = body(center(4, 7), { requiresLineOfSight: false });
  const target = player(center(4, 8));
  let attacks = 0;
  const combat = { attack: () => { attacks++; return { accepted: true, kind: "melee", hits: [] }; } };
  const brain = new EnemyBrain(enemy);
  brain.update(DT, context(map, pathfinder, target, combat));
  assert.equal(brain.state, "chase");
  target.hp = 0;
  brain.update(DT, context(map, pathfinder, target, combat));
  assert.equal(brain.state, "idle");
  target.hp = 100;
  run(brain, 0.2, () => context(map, pathfinder, target, combat));
  target.position.copy(center(4, 7).add(new Vector3(0, 0, ZOMBIE_AI.loseRadius + 1)));
  brain.update(DT, context(map, pathfinder, target, combat));
  assert.equal(brain.state, "idle");
  target.position.copy(center(4, 8));
  enemy.hp = 0;
  const before = enemy.worldPosition.clone();
  const attacksBefore = attacks;
  run(brain, 2, () => context(map, pathfinder, target, combat));
  assert.equal(brain.state, "dead");
  assert.ok(enemy.worldPosition.equals(before));
  assert.equal(attacks, attacksBefore);
  world.dispose();
});

test("EntitiesManager integra IA, Combat e alvo; desregistra mortos e limpa o andar", () => {
  const { world, map } = fixedMap();
  const events = new EventBus();
  const combat = new CombatManager(events, map);
  const target = player(map.getSpawnPoint(), 1000);
  const manager = new EntitiesManager(new Group(), events, {
    counts: { zombies: 1, slimes: 1 }, target, combat,
  });
  manager.initialize();
  manager.spawn(map, 1);
  combat.registerTarget(target);
  for (const enemy of manager.getTargets()) combat.registerTarget(enemy);
  const [zombie, slime] = manager.getTargets();
  assert.equal(manager.getAIState(zombie.id), "idle");
  // Aproxima o Player dos dois e simula alguns segundos.
  for (let t = 0; t < 8; t += DT) {
    target.position.copy(zombie.getPosition()).add(new Vector3(0.8, 0, 0));
    manager.update(DT);
  }
  assert.ok(target.hp < 1000, "inimigos causaram dano pelo Combat");
  assert.ok(["chase", "attack"].includes(manager.getAIState(zombie.id)));
  slime.takeDamage(1000);
  manager.update(DT);
  assert.deepEqual(
    combat.attack({ kind: "melee", attackerId: slime.id, origin: new Vector3(), direction: new Vector3(1, 0, 0), damage: 1, range: 1, arcRadians: 1 }),
    { accepted: false, reason: "attacker-unavailable" },
  );
  manager.reset();
  assert.equal(manager.getAIState(zombie.id), undefined);
  manager.update(DT); // sem andar: não lê mapa descartado
  manager.dispose();
  world.dispose();
});
