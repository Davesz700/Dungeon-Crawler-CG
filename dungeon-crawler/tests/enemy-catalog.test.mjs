import assert from "node:assert/strict";
import test from "node:test";
import { scaledMaxHp, scaledProfile } from "../src/entities/ai/difficulty.ts";
import { ENEMY_CATALOG, ENEMY_KINDS, enemyStats, validateEnemyDefinition } from "../src/entities/catalog.ts";
import { createEnemy } from "../src/entities/EnemyFactory.ts";
import { ZOMBIE_HEIGHT } from "../src/entities/models/createZombieModel.ts";
import { Slime, SLIME_AI, SLIME_COLLIDER, SLIME_POINTS } from "../src/entities/Slime.ts";
import { Zombie, ZOMBIE_AI, ZOMBIE_COLLIDER, ZOMBIE_POINTS } from "../src/entities/Zombie.ts";

test("catálogo preserva os valores de antes da refatoração (andar 1)", () => {
  const { zombie, slime } = ENEMY_CATALOG;
  assert.deepEqual(
    { points: zombie.points, baseHp: zombie.baseHp, collider: { ...zombie.collider } },
    { points: 25, baseHp: 60, collider: { radius: 0.35, height: ZOMBIE_HEIGHT } },
  );
  assert.deepEqual(
    { points: slime.points, baseHp: slime.baseHp, collider: { ...slime.collider } },
    { points: 10, baseHp: 30, collider: { radius: 0.45, height: 0.7 } },
  );
  assert.deepEqual({ ...zombie.ai }, {
    perceptionRadius: 8, loseRadius: 12, requiresLineOfSight: true, speed: 1.6, turnSpeed: 4,
    attackRange: 1.2, attackArc: Math.PI / 2, damage: 16, windup: 0.45, cooldown: 1.2,
    staggerDuration: 0.3, knockback: 1.9, blockedStagger: 0.9, blockedKnockback: 0.9,
  });
  assert.deepEqual({ ...slime.ai }, {
    perceptionRadius: 6, loseRadius: 12, requiresLineOfSight: true, speed: 2.2, turnSpeed: 6,
    attackRange: 0.9, attackArc: Math.PI / 2, damage: 10, windup: 0.35, cooldown: 1,
    staggerDuration: 0.45, knockback: 3.2, blockedStagger: 1.1, blockedKnockback: 1.6,
  });
});

test("atalhos antigos apontam para o catálogo", () => {
  assert.equal(ZOMBIE_AI, ENEMY_CATALOG.zombie.ai);
  assert.equal(ZOMBIE_COLLIDER, ENEMY_CATALOG.zombie.collider);
  assert.equal(ZOMBIE_POINTS, ENEMY_CATALOG.zombie.points);
  assert.equal(SLIME_AI, ENEMY_CATALOG.slime.ai);
  assert.equal(SLIME_COLLIDER, ENEMY_CATALOG.slime.collider);
  assert.equal(SLIME_POINTS, ENEMY_CATALOG.slime.points);
});

test("catálogo é imutável e indexado pelo próprio tipo", () => {
  assert.deepEqual([...ENEMY_KINDS], ["zombie", "slime"]);
  assert.ok(Object.isFrozen(ENEMY_CATALOG) && Object.isFrozen(ENEMY_KINDS));
  for (const kind of ENEMY_KINDS) {
    const definition = ENEMY_CATALOG[kind];
    assert.equal(definition.kind, kind);
    assert.ok(definition.name.length > 0);
    assert.ok(Object.isFrozen(definition) && Object.isFrozen(definition.ai) && Object.isFrozen(definition.collider));
  }
  assert.throws(() => { "use strict"; ENEMY_CATALOG.zombie.ai.damage = 999; }, TypeError);
  assert.equal(ENEMY_CATALOG.zombie.ai.damage, 16);
});

test("enemyStats aplica a dificuldade do andar sem alterar a definição", () => {
  for (const kind of ENEMY_KINDS) {
    const definition = ENEMY_CATALOG[kind];
    for (const floor of [1, 3, 8]) {
      const stats = enemyStats(definition, floor);
      assert.equal(stats.kind, kind);
      assert.equal(stats.points, definition.points);
      assert.equal(stats.maxHp, scaledMaxHp(definition.baseHp, floor));
      assert.deepEqual(stats.ai, scaledProfile(definition.ai, floor));
      assert.equal(stats.collider, definition.collider);
    }
  }
  assert.deepEqual(enemyStats(ENEMY_CATALOG.zombie, 1).ai, ENEMY_CATALOG.zombie.ai, "andar 1 = catálogo");
});

test("createEnemy cria a classe certa com os stats do catálogo", () => {
  for (const [kind, Class] of [["zombie", Zombie], ["slime", Slime]]) {
    const enemy = createEnemy(kind, `${kind}-1`, undefined, 3);
    const stats = enemyStats(ENEMY_CATALOG[kind], 3);
    assert.ok(enemy instanceof Class);
    assert.equal(enemy.id, `${kind}-1`);
    assert.equal(enemy.kind, kind);
    assert.equal(enemy.maxHp, stats.maxHp);
    assert.equal(enemy.hp, stats.maxHp);
    assert.equal(enemy.points, stats.points);
    assert.deepEqual(enemy.ai, stats.ai);
    assert.equal(enemy.collider, ENEMY_CATALOG[kind].collider);
    enemy.dispose();
  }
});

test("validação rejeita definições inválidas com mensagem descritiva", () => {
  const base = ENEMY_CATALOG.slime;
  const variant = (patch, aiPatch = {}) => ({ ...base, ...patch, ai: { ...base.ai, ...aiPatch } });
  assert.doesNotThrow(() => validateEnemyDefinition(variant({})));
  const invalid = [
    [variant({ name: "" }), /nome/],
    [variant({ points: -1 }), /pontos/],
    [variant({ points: 2.5 }), /pontos/],
    [variant({ baseHp: 0 }), /HP/],
    [variant({ collider: { radius: 0, height: 1 } }), /colisor/],
    [variant({}, { damage: 0 }), /ai\.damage/],
    [variant({}, { cooldown: Number.NaN }), /ai\.cooldown/],
    [variant({}, { knockback: -1 }), /ai\.knockback/],
    [variant({}, { loseRadius: 6 }), /loseRadius/],
    [variant({}, { attackArc: 7 }), /attackArc/],
  ];
  for (const [definition, message] of invalid) {
    assert.throws(() => validateEnemyDefinition(definition), message);
  }
});
