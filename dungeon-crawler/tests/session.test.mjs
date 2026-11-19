import assert from "node:assert/strict";
import test from "node:test";
import { Vector3 } from "three";
import { EventBus } from "../src/core/EventBus.ts";
import { GameSession } from "../src/core/GameSession.ts";
import { deriveFloorSeed } from "../src/core/seeds.ts";

function fixture(options = {}) {
  const calls = [];
  const generateSeeds = [];
  const floorEvents = [];
  const events = new EventBus();
  const playerPosition = new Vector3(1, 0, 2);
  const lifecycle = (name) => ({
    initialize: () => calls.push(`${name}:initialize`),
    update: () => calls.push(`${name}:update`),
    reset: () => calls.push(`${name}:reset`),
    dispose: () => calls.push(`${name}:dispose`),
  });
  const map = {
    getSpawnPoint: () => new Vector3(1, 0, 2),
    getExitPoint: () => new Vector3(10, 0, 10),
    exitRadius: 1,
  };
  let floor = 1;
  const modules = {
    world: {
      ...lifecycle("world"),
      generate: (seed) => {
        generateSeeds.push(seed);
        calls.push("world:generate");
      },
      getMap: () => map,
    },
    player: {
      ...lifecycle("player"), id: "player", hp: 37, isAlive: true,
      collider: { radius: 0.35, height: 1.7 },
      getPosition: () => playerPosition.clone(),
      setPlayerClass: (value) => calls.push(`class:${value}`),
      setPosition: (value) => {
        playerPosition.copy(value);
        calls.push(`position:${value.toArray()}`);
      },
      getHUDData: () => ({ hp: 37 }),
    },
    enemies: { ...lifecycle("enemies"), spawn: () => calls.push("enemies:spawn"), getTargets: () => [{ id: "enemy" }] },
    combat: { ...lifecycle("combat"), registerTarget: (target) => calls.push(`register:${target.id}`) },
    items: { ...lifecycle("items"), populate: () => calls.push("items:populate") },
    ui: { ...lifecycle("ui"), updateHUD: ({ hp }) => calls.push(`hud:${hp}`) },
    progression: {
      getCurrentFloor: () => floor,
      reset: () => { floor = 1; calls.push("progression:reset"); },
      advanceFloor: () => { floor++; calls.push("progression:advance"); },
    },
  };
  events.on("game:floor-changed", ({ floor, seed }) => {
    floorEvents.push({ floor, seed });
    calls.push(`floor:${floor}`);
  });
  const session = new GameSession(modules, events, { createRunSeed: () => 123, ...options });
  return { session, calls, modules, playerPosition, generateSeeds, floorEvents, events };
}

test("inicializa uma vez e prepara a partida com spawn, registro e evento", () => {
  const { session, calls } = fixture();
  session.initialize();
  session.initialize();
  assert.deepEqual(calls, ["world:initialize", "player:initialize", "enemies:initialize", "items:initialize", "ui:initialize"]);
  calls.length = 0;
  session.start("mage");
  assert.deepEqual(calls, [
    "combat:reset", "enemies:reset", "items:reset", "world:reset", "progression:reset", "player:reset", "class:mage",
    "world:generate", "position:1,0,2", "enemies:spawn", "register:player", "register:enemy", "items:populate", "floor:1",
  ]);
});

test("atualiza na ordem determinística; pausa interrompe simulação e mantém UI", () => {
  const { session, calls } = fixture();
  session.update(0.016, () => true);
  session.updatePresentation(0.016);
  assert.deepEqual(calls, ["player:update", "enemies:update", "combat:update", "items:update", "hud:37", "ui:update"]);
  calls.length = 0;
  session.update(0.016, () => false);
  session.updatePresentation(0.016);
  assert.deepEqual(calls, ["hud:37", "ui:update"]);
});

test("transição solicitada durante coletas é adiada e preserva jogador", () => {
  const { session, calls, modules } = fixture();
  modules.items.update = () => {
    calls.push("items:update");
    session.requestNextFloor();
    session.requestNextFloor();
    calls.push("items:end");
  };
  session.update(0.016, () => true);
  assert.deepEqual(calls, [
    "player:update", "enemies:update", "combat:update", "items:update", "items:end",
    "combat:reset", "enemies:reset", "items:reset", "world:reset", "progression:advance",
    "world:generate", "position:1,0,2", "enemies:spawn", "register:player", "register:enemy", "items:populate", "floor:2",
  ]);
  assert.equal(modules.player.hp, 37);
});

test("mudança de estado durante combate interrompe etapas posteriores", () => {
  const { session, calls, modules } = fixture();
  let playing = true;
  modules.combat.update = () => { calls.push("combat:update"); playing = false; };
  session.requestNextFloor();
  session.update(0.016, () => playing);
  assert.deepEqual(calls, ["player:update", "enemies:update", "combat:update"]);
});

test("reinício volta ao andar 1; descarte é idempotente", () => {
  const { session, calls, modules } = fixture();
  session.requestNextFloor();
  session.update(0.016, () => true);
  assert.equal(modules.progression.getCurrentFloor(), 2);
  session.start("warrior");
  assert.equal(modules.progression.getCurrentFloor(), 1);
  calls.length = 0;
  session.dispose();
  session.dispose();
  assert.deepEqual(calls, ["ui:dispose", "items:dispose", "combat:dispose", "enemies:dispose", "player:dispose", "world:dispose"]);
});

test("sementes da partida e do andar são determinísticas e publicadas", () => {
  const { session, generateSeeds, floorEvents } = fixture();
  session.start("warrior");
  assert.equal(session.getRunSeed(), 123);
  assert.equal(session.getFloorSeed(), deriveFloorSeed(123, 1));
  assert.deepEqual(generateSeeds, [deriveFloorSeed(123, 1)]);
  assert.deepEqual(floorEvents.at(-1), { floor: 1, seed: deriveFloorSeed(123, 1) });

  session.requestNextFloor();
  session.update(0.016, () => true);
  assert.equal(session.getFloorSeed(), deriveFloorSeed(123, 2));
  assert.deepEqual(generateSeeds, [deriveFloorSeed(123, 1), deriveFloorSeed(123, 2)]);
  assert.deepEqual(floorEvents.at(-1), { floor: 2, seed: deriveFloorSeed(123, 2) });
});

test("chegar à saída solicita a troca de andar automaticamente", () => {
  const { session, playerPosition, modules } = fixture();
  session.start("warrior");
  playerPosition.set(10, 0, 10);
  session.update(0.016, () => true);
  assert.equal(modules.progression.getCurrentFloor(), 2);
  // A transição reposiciona o Player no spawn; a saída não dispara de novo.
  session.update(0.016, () => true);
  assert.equal(modules.progression.getCurrentFloor(), 2);
});

test("fora do raio da saída não troca de andar", () => {
  const { session, playerPosition, modules } = fixture();
  session.start("warrior");
  playerPosition.set(10, 0, 12.5);
  session.update(0.016, () => true);
  assert.equal(modules.progression.getCurrentFloor(), 1);
});

test("vitória ocorre ao alcançar o quinto andar pela saída", () => {
  let playing = true;
  const outcomes = [];
  const { session, modules, playerPosition, floorEvents } = fixture({
    pauseForFloor: () => { playing = false; },
    finishRun: (outcome) => {
      outcomes.push(outcome);
      playing = false;
    },
  });

  session.start("warrior");
  for (let floor = 1; floor < 5; floor++) {
    playing = true;
    playerPosition.set(10, 0, 10);
    session.update(0.016, () => playing);
  }

  assert.equal(modules.progression.getCurrentFloor(), 5);
  assert.deepEqual(outcomes, ["victory"]);
  assert.equal(floorEvents.at(-1).floor, 5, "andar final é construído e publicado antes da vitória");
  session.dispose();
});

test("Core pausa após publicar andares intermediários; início e vitória não pausam", () => {
  let playing = true;
  const { session, calls, modules, playerPosition } = fixture({
    pauseForFloor: () => { calls.push("core:pause"); playing = false; },
    finishRun: () => { calls.push("core:victory"); playing = false; },
  });
  session.start("warrior");
  assert.ok(!calls.includes("core:pause"));
  for (let floor = 2; floor <= 5; floor++) {
    playing = true;
    calls.length = 0;
    playerPosition.set(10, 0, 10);
    session.update(0.016, () => playing);
    assert.equal(modules.progression.getCurrentFloor(), floor);
    assert.deepEqual(calls.slice(-2), [`floor:${floor}`, floor < 5 ? "core:pause" : "core:victory"]);
    assert.equal(playing, false);
    calls.length = 0;
    session.update(0.016, () => playing);
    assert.deepEqual(calls, [], "resumo/tela final suspende gameplay");
  }
  session.start("mage");
  assert.equal(modules.progression.getCurrentFloor(), 1);
  session.dispose();
});

test("recursos da composição são descartados uma vez, após os módulos", () => {
  const { session, calls, modules } = fixture();
  modules.dispose = () => calls.push("composition:dispose");
  session.dispose();
  session.dispose();
  assert.deepEqual(calls.slice(-2), ["world:dispose", "composition:dispose"]);
});

test("score soma apenas pontos de inimigos derrotados pelo Player e reinicia", () => {
  const { session, events } = fixture();
  const scores = [];
  events.on("game:score-changed", ({ score }) => scores.push(score));
  session.start("warrior");

  const defeat = (killerId, points) => events.emit("enemy:defeated", {
    entityId: `enemy-${scores.length}`,
    kind: "zombie",
    points,
    killerId,
    floor: 1,
    position: new Vector3(),
  });
  defeat("player", 40);
  defeat("another-entity", 100);
  defeat(null, 200);
  defeat("player", 25);

  assert.deepEqual(scores, [0, 40, 65]);
  session.start("mage");
  assert.deepEqual(scores, [0, 40, 65, 0]);
  session.dispose();
});
