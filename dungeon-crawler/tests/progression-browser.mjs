import "../src/style.css";
import { Vector3 } from "three";
import { Game } from "../src/core/game.ts";
import { composeApp } from "../src/ui/composeApp.ts";

const result = document.querySelector("#result");
const ui = document.querySelector("#ui");
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const waitFor = async (predicate, message) => {
  for (let i = 0; i < 180; i++) {
    if (predicate()) return;
    await frame();
  }
  throw new Error(message);
};
const click = async (action) => {
  await waitFor(() => document.querySelector(`[data-action="${action}"]`), `botão ${action}`);
  document.querySelector(`[data-action="${action}"]`).click();
  await frame(); await frame();
};
let callback;
let clock = 0;
const scheduler = { request: (next) => { callback = next; return 1; }, cancel: () => { callback = null; } };
const step = () => {
  const next = callback;
  assert(next, "loop agendado");
  callback = null;
  next(clock += 100);
};
let game;
let modules;
let services;
try {
  const reinforcements = [];
  const scores = [];
  game = new Game(document.querySelector(".viewport"), (context) => {
    services = context;
    // Simula apenas Pointer Lock; os sistemas de gameplay são os reais.
    let locked = null;
    Object.defineProperty(document, "pointerLockElement", { configurable: true, get: () => locked });
    context.renderer.domElement.requestPointerLock = () => {
      locked = context.renderer.domElement;
      document.dispatchEvent(new Event("pointerlockchange"));
      return Promise.resolve();
    };
    document.exitPointerLock = () => {
      locked = null;
      document.dispatchEvent(new Event("pointerlockchange"));
    };
    context.events.on("enemy:reinforcement", (event) => reinforcements.push(event));
    context.events.on("game:score-changed", ({ score }) => scores.push(score));
    modules = composeApp(ui)(context);
    return modules;
  }, scheduler);

  // Exercita os callbacks reais de seed da composição, não apenas o helper matemático.
  const content = (seed) => {
    modules.world.generate(seed);
    const map = modules.world.getMap();
    modules.enemies.spawn(map, 2);
    modules.items.populate(map, 2);
    return JSON.stringify({
      enemies: modules.enemies.getTargets().map((enemy) => [enemy.kind, enemy.getPosition().toArray()]),
      items: services.scene.getObjectByName("items").children.map((item) => item.position.toArray()),
    });
  };
  const first = content(12345);
  assert(content(12345) === first, "mesma seed reproduz itens e inimigos");
  assert(content(54321) !== first, "outra seed altera o conteúdo");
  game.start(); step();
  await click("play"); await click("confirm");
  const marker = services.scene.getObjectByName("player-overview-marker");
  const sky = services.scene.background;
  const resources = [marker.geometry, marker.material, sky];
  const disposed = new Set();
  for (const resource of resources) resource.addEventListener("dispose", () => disposed.add(resource));

  const spawn = modules.player.getPosition();
  const items = services.scene.getObjectByName("items");
  const potion = items.children[0];
  assert(potion, "andar tem poção");
  modules.player.setPosition(potion.position.clone().setY(0));
  step();
  assert(potion.parent === items, "proximidade sozinha não coleta");
  const ray={origin:potion.position.clone().add(new Vector3(0,1.5,.5)),direction:new Vector3(0,-1.1,-.5).normalize()};
  const collected=modules.items.interact(ray);
  assert(collected && potion.parent === null, "coleta manual guarda poção mesmo com HP cheio");
  assert(modules.inventory.snapshot().consumables[0].quantity===3,"coleta entra na pilha");
  modules.player.takeDamage(40);
  const injuredHp = modules.player.hp;
  services.events.emit('ui:inventory-action',{kind:'use',index:0});
  step(); await frame();
  assert(Math.abs(modules.player.hp-Math.min(120,injuredHp+25))<1e-6,"atalho aplica cura de até 25 HP");
  const healed=modules.player.hp;step();
  assert(modules.player.hp===healed,"poção coletada não aplica efeito duplicado");
  modules.player.setPosition(spawn);

  // O runner usa ?fast-reinforcements (5 segundos de simulação).
  const initialIds = new Set(modules.enemies.getTargets().map((enemy) => enemy.id));
  for (let i = 0; i < 150 && reinforcements.length === 0 && game.state === "playing"; i++) {
    step();
    if (i % 10 === 9) await frame();
  }
  assert(reinforcements.length > 0, "reforço real surge pelo loop");
  await frame();
  assert(document.querySelector("[data-game-notification]")?.textContent.includes("Novos inimigos"), "reforço tem feedback visual");
  const reinforcement = modules.enemies.getTargets().find((enemy) => !initialIds.has(enemy.id));
  assert(reinforcement, "reforço pertence aos alvos do andar");
  reinforcement.setPosition(spawn.clone().add(new Vector3(0, 0, -1)));
  const beforeHit = modules.player.hp;
  const attack = modules.combat.attack({
    kind: "melee", attackerId: reinforcement.id, origin: reinforcement.getPosition(),
    direction: new Vector3(0, 0, 1), damage: 1, range: 2, arcRadians: Math.PI,
  });
  assert(attack.accepted && modules.player.hp < beforeHit, "reforço está registrado no mesmo Combat");
  reinforcement.setPosition(spawn.clone().add(new Vector3(0, 0, -1)));
  modules.combat.attack({
    kind: "melee", attackerId: modules.player.id, origin: spawn,
    direction: new Vector3(0, 0, -1), damage: 1000, range: 2, arcRadians: Math.PI,
  });
  step(); await frame();
  assert(scores.at(-1) > 0, "derrota pelo Player soma pontos");
  const score = scores.at(-1);

  for (let floor = 2; floor <= 5; floor++) {
    const hp = modules.player.hp;
    modules.player.setPosition(modules.world.getMap().getExitPoint());
    step(); await frame();
    assert(modules.progression.getCurrentFloor() === floor, "saída real avança exatamente um andar");
    assert(modules.player.hp === hp && scores.at(-1) === score, "transição preserva HP e pontuação");
    assert(modules.player.getPosition().equals(modules.world.getMap().getSpawnPoint()), "novo mapa reposiciona Player");
    if (floor < 5) {
      assert(game.state === "paused", "Core pausa para o resumo");
      await waitFor(() => document.querySelector('[role="dialog"]')?.textContent.includes(`Andar ${floor}`), "resumo do andar correto");
      const positions = modules.enemies.getTargets().map((enemy) => enemy.getPosition());
      for (let i = 0; i < 5; i++) step();
      assert(modules.enemies.getTargets().every((enemy, i) => enemy.getPosition().equals(positions[i])), "resumo suspende a IA");
      await click("continue-floor");
      assert(game.state === "playing", "Continuar retoma a partida");
    } else {
      assert(game.state === "victory", "quinto andar conclui sem pausa intermediária");
      await waitFor(() => document.querySelector('[role="dialog"]')?.textContent.includes("Vitória"), "tela final de vitória");
      await frame(); await frame();
      assert(game.state === "victory", "nenhuma pausa atrasada substitui a vitória");
    }
  }
  await click("retry");
  step(); await frame();
  assert(game.state === "playing" && modules.progression.getCurrentFloor() === 1, "reinício volta ao primeiro andar");
  assert(scores.at(-1) === 0 && modules.player.hp === modules.player.maxHp, "reinício restaura vida e score");
  assert(!document.querySelector("[data-game-notification]"), "reinício limpa avisos");

  // Avisos de bloqueio e andar limpo são apresentação: verificamos também seus consumidores.
  services.events.emit("enemy:blocked", { entityId: "test", kind: "zombie", targetId: modules.player.id, position: spawn });
  await frame();
  assert(document.querySelector("[data-game-notification]")?.textContent.includes("bloqueado"), "UI apresenta bloqueio");
  services.events.emit("enemies:floor-cleared", { floor: 1, defeated: 1 });
  await frame();
  assert(document.querySelector("[data-game-notification]")?.textContent.includes("Andar livre"), "UI apresenta andar limpo");
  for (let i = 0; i < 31; i++) step();
  await frame();
  assert(!document.querySelector("[data-game-notification]"), "aviso expira pelo loop");
  game.dispose(); game.dispose();
  assert(disposed.size === resources.length && marker.parent === null && services.scene.background === null, "descarte libera marcador e céu");
  assert(!callback, "loop encerrado");
  result.textContent = "PASS: seeds de conteúdo, poção/cura, reforço registrado, score, saída até o quinto andar, resumo/retomada, vitória, avisos, reinício e descarte de marcador/céu";
  result.dataset.status = "passed";
} catch (error) {
  game?.dispose();
  result.textContent = `FAIL: ${error.stack}`;
  result.dataset.status = "failed";
  console.error(error);
}
