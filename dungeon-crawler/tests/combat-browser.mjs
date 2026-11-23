import "../src/style.css";
import { Vector3 } from "three";
import { Game } from "../src/core/game.ts";
import { composeApp } from "../src/ui/composeApp.ts";
import { CombatManager } from "../src/combat/CombatManager.ts";
import { DEFAULT_SPAWN_RULES, floorComposition } from "../src/entities/spawn/EnemySpawner.ts";

const result = document.querySelector("#result");
const viewport = document.querySelector(".viewport");
const ui = document.querySelector("#ui");
const assert = (condition, message) => { if (!condition) throw new Error(message); };
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const waitFor = async (predicate, message) => {
  for (let i = 0; i < 180; i++) {
    if (predicate()) return;
    await frame();
  }
  throw new Error(`${message}; UI: ${ui.textContent}`);
};
const click = async (action) => {
  await waitFor(() => document.querySelector(`[data-action="${action}"]`), `botão ${action}`);
  document.querySelector(`[data-action="${action}"]`).click();
  await frame(); await frame();
};

// O Core e seu GameLoop são reais. Apenas o relógio é controlado para não depender
// do FPS; nenhuma regra de dano, cooldown, IA, estado ou UI é substituída.
let scheduled = null;
let clock = 0;
const scheduler = {
  request: (callback) => { scheduled = callback; return 1; },
  cancel: () => { scheduled = null; },
};
const step = (dt = 0.05) => {
  const callback = scheduled;
  assert(callback, "loop tem frame agendado");
  scheduled = null;
  clock += dt * 1000;
  callback(clock);
};
const advance = async (seconds) => {
  for (let elapsed = 0; elapsed < seconds - 1e-9; elapsed += 0.05) step();
  await frame();
};

let game;
let modules;
let services;
const hits = [];
const deaths = [];
const endings = [];
const health = [];
try {
  game = new Game(viewport, (context) => {
    services = context;
    // Pointer Lock real exige gesto humano; simula apenas a captura do dispositivo.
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
    context.events.on("combat:hit", (event) => hits.push(event));
    context.events.on("entity:died", ({ entityId }) => deaths.push(entityId));
    context.events.on("combat:projectile-ended", (event) => endings.push(event));
    context.events.on("player:health-changed", (event) => health.push(event));
    modules = composeApp(ui)(context); // Sem createCombat: integração oficial completa.
    // Fixar somente o sorteio de crítico mantém este cenário de dano reproduzível.
    modules.inventory.critical = () => false;
    return modules;
  }, scheduler);
  game.start();
  step();
  await click("play");
  await click("confirm");
  assert(modules.combat instanceof CombatManager, "composição usa CombatManager real");
  const combat = modules.combat;
  const spawn = modules.player.getPosition();
  let [zombie, slime] = modules.enemies.getTargets();
  zombie.setPosition(new Vector3(spawn.x, 0, spawn.z - 1.5));
  slime.setPosition(new Vector3(spawn.x + 2, 0, spawn.z - 1));

  const textures = new Set();
  services.scene.traverse((object) => {
    for (const material of object.material ? [object.material].flat() : []) {
      if (material.map?.name) textures.add(material.map);
      if (material.bumpMap?.name) textures.add(material.bumpMap);
    }
  });
  assert(textures.size > 0, "inimigos têm texturas");
  await waitFor(() => [...textures].every((texture) => texture.image?.complete && texture.image.naturalWidth > 0), "texturas reais carregadas por HTTP");

  const attack = async () => {
    document.dispatchEvent(new MouseEvent("mousedown", { button: 0 }));
    step();
    document.dispatchEvent(new MouseEvent("mouseup", { button: 0 }));
    await frame();
  };
  await attack();
  assert(zombie.hp === 35, "espada enviada pelo Player aplica 25 de dano");
  await advance(0.65);
  // O recuo novo pode tirar o alvo do alcance: reposiciona o encontro para cada golpe.
  zombie.setPosition(new Vector3(spawn.x, 0, spawn.z - 1.5));
  await attack();
  assert(zombie.hp === 10, "segundo golpe respeita cooldown e reduz HP");
  await advance(0.65);
  zombie.setPosition(new Vector3(spawn.x, 0, spawn.z - 1.5));
  await attack();
  assert(!zombie.isAlive, "terceiro golpe derrota zumbi");
  await advance(0.7);
  assert(deaths.filter((id) => id === zombie.id).length === 1, "morte de inimigo publicada uma única vez");
  assert(ui.textContent.replace(/\s/g, "").includes("Pontuação25"), "HUD exibe os pontos recebidos pela derrota do zumbi");
  assert(zombie.object3D.parent === null, "modelo morto removido após animação");
  assert(hits.filter((hit) => hit.attackerId === modules.player.id && hit.hit.targetId === zombie.id).length === 3, "eventos de impacto correspondem aos três golpes");

  // Perseguição e dano reais durante a inspeção: o Player não recebe invulnerabilidade.
  slime.setPosition(new Vector3(spawn.x + 2, 0, spawn.z - 1));
  const beforeChase = slime.getPosition();
  await click("toggle-camera");
  const frozenPlayer = modules.player.getPosition();
  await advance(0.5);
  assert(slime.getPosition().distanceTo(frozenPlayer) < beforeChase.distanceTo(frozenPlayer), "IA real persegue o Player");
  for (let i = 0; i < 100 && !hits.some((hit) => hit.attackerId === slime.id); i++) step(0.1);
  await frame();
  assert(modules.player.hp > 0 && modules.player.hp < 120, "golpe da IA causa dano sem encerrar imediatamente");
  assert(ui.textContent.includes(`${Math.ceil(modules.player.hp)} / 120`), "HUD acompanha a vida após dano real");
  for (let i = 0; i < 500 && game.state === "playing"; i++) {
    step(0.1);
    // Libera o navegador periodicamente durante a simulação acelerada em software.
    if (i % 10 === 9) await frame();
  }
  assert(game.state === "game-over", `IA não concluiu combate: ${JSON.stringify({ state: game.state, hp: modules.player.hp, ai: modules.enemies.getAIState(slime.id), slime: slime.getPosition().toArray(), player: modules.player.getPosition().toArray(), hits: hits.filter((hit) => hit.attackerId === slime.id).length })}`);
  // Dialog do MUI usa portal em document.body, fora do host da HUD.
  await waitFor(() => document.querySelector('[role="dialog"]')?.textContent.includes("Game Over"), "ataques da IA levam à tela de derrota");
  assert(modules.player.hp === 0 && game.state === "game-over", "derrota causada por combate real");
  assert(modules.player.getPosition().equals(frozenPlayer), "Player permaneceu imóvel na inspeção");
  assert(deaths.filter((id) => id === modules.player.id).length === 1, "morte do Player publicada uma vez");
  assert(hits.some((hit) => hit.attackerId === slime.id && hit.hit.targetId === modules.player.id), "ataque inimigo passa pelo Combat");
  assert(health.at(-1).hp === 0, "evento de vida comunica dano fatal");
  const kills = () => [...document.querySelectorAll('[role="dialog"] dl > div')].find((row) => row.querySelector("dt")?.textContent === "Inimigos derrotados")?.querySelector("dd")?.textContent;
  const score = () => [...document.querySelectorAll('[role="dialog"] dl > div')].find((row) => row.querySelector("dt")?.textContent === "Pontuação")?.querySelector("dd")?.textContent;
  assert(kills() === "1", "tela conta o zumbi, sem contar a morte do Player");
  assert(score() === "25", "tela final preserva a pontuação acumulada");

  await click("retry");
  assert(modules.player.hp === 120 && game.cameraMode === "first-person", "reinício restaura Player e câmera");
  assert(ui.textContent.replace(/\s/g, "").includes("Pontuação0"), "reinício zera a pontuação");
  assert(combat.activeProjectiles === 0 && modules.enemies.getTargets().length === (({ zombies, slimes }) => zombies + slimes)(floorComposition(1, DEFAULT_SPAWN_RULES.maxEnemies)), "reinício recria inimigos e limpa Combat");
  assert(slime.object3D.parent === null, "reinício libera o inimigo anterior");
  // Vitória solicitada pelo serviço público para inspecionar as estatísticas zeradas.
  services.finishRun("victory");
  await waitFor(() => kills() === "0", "reinício limpa contagem de derrotados");
  await click("menu");
  await click("play");
  document.querySelector('[data-select-class="mage"]').click();
  await frame();
  await click("confirm");
  const mageSpawn = modules.player.getPosition();
  [zombie, slime] = modules.enemies.getTargets();
  zombie.setPosition(new Vector3(mageSpawn.x, 0, mageSpawn.z - 2.5));
  slime.setPosition(new Vector3(mageSpawn.x + 2, 0, mageSpawn.z - 1.5));
  const mana = modules.player.getHUDData().resource;
  await attack();
  assert(combat.activeProjectiles === 1 && modules.player.getHUDData().resource < mana, "Mago dispara projétil e gasta mana");
  await advance(0.05);
  const bolt = services.scene.getObjectByName("projectile");
  assert(bolt?.visible && combat.visualCounts.projectiles === 1, "projétil lógico tem representação na cena");
  await click("pause");
  const boltPosition = bolt.position.clone();
  const zombiePosition = zombie.getPosition();
  const pausedHp = modules.player.hp;
  await advance(1);
  assert(bolt.position.equals(boltPosition) && zombie.getPosition().equals(zombiePosition) && modules.player.hp === pausedHp, "pausa congela projétil, IA e dano");
  await click("resume");
  await advance(0.4);
  assert(zombie.hp === 30 && endings.some((event) => event.targetId === zombie.id && event.reason === "entity-hit"), "magia acerta alvo e publica impacto");
  await advance(0.2);
  await attack();
  await advance(0.5);
  assert(!zombie.isAlive && deaths.filter((id) => id === zombie.id).length === 1, "segunda magia derrota o zumbi sem eventos duplicados");
  await advance(0.2);
  await attack();
  await advance(1);
  assert(endings.some((event) => event.reason === "world-hit") && combat.activeProjectiles === 0, "magia colide com parede real e encerra");

  const mageHp = modules.player.hp;
  slime.setPosition(new Vector3(mageSpawn.x, 0, mageSpawn.z - 1.5));
  for (let i = 0; i < 100 && modules.player.hp === mageHp; i++) step(0.1);
  assert(modules.player.hp > 0 && modules.player.hp < mageHp, "IA também causa dano no Mago antes da transição");
  slime.setPosition(new Vector3(mageSpawn.x, 0, mageSpawn.z - 3));

  // Deixa um projétil em voo e solicita transição no serviço público do Core.
  await attack();
  assert(combat.activeProjectiles === 1, "projétil ativo antes da transição");
  const oldMap = modules.world.getMap();
  const oldSlime = slime;
  const preservedHp = modules.player.hp;
  services.requestNextFloor();
  services.requestNextFloor();
  step();
  assert(modules.progression.getCurrentFloor() === 2 && modules.player.hp === preservedHp, "andar avança e preserva HP");
  assert(modules.world.getMap() !== oldMap && oldSlime.object3D.parent === null, "novo mapa e descarte dos inimigos antigos");
  assert(combat.activeProjectiles === 0 && combat.visualCounts.impacts === 0, "transição limpa projéteis e impactos");
  assert(game.state === "paused", "Core pausa após a transição, sem timer da UI");
  await click("continue-floor");
  oldMap.canOccupy = oldMap.sweepSphere = () => { throw new Error("referência ao mapa antigo foi utilizada"); };
  [zombie, slime] = modules.enemies.getTargets();
  const nextSpawn = modules.player.getPosition();
  zombie.setPosition(new Vector3(nextSpawn.x, 0, nextSpawn.z - 6));
  slime.setPosition(new Vector3(nextSpawn.x, 0, nextSpawn.z - 3));
  const oldAttack = combat.attack({ kind: "melee", attackerId: oldSlime.id, origin: oldSlime.getPosition(), direction: new Vector3(1, 0, 0), damage: 1, range: 1, arcRadians: 1 });
  assert(!oldAttack.accepted && oldAttack.reason === "attacker-unavailable", "alvos antigos saem do registro");
  await advance(0.6);
  const endingsBefore = endings.length;
  await attack();
  await advance(0.1);
  assert(combat.activeProjectiles === 1 || endings.length > endingsBefore, "Player foi registrado no novo andar");
  await click("pause");
  await click("restart");
  assert(modules.progression.getCurrentFloor() === 1 && modules.player.hp === 80, "reinício do Mago restaura andar e vida");
  assert(combat.activeProjectiles === 0 && combat.visualCounts.impacts === 0, "reinício limpa o projétil em voo");
  step();
  await frame();
  assert(ui.textContent.includes("80 / 80") && ui.textContent.includes("Cajado"), "HUD reflete classe e vida reiniciadas");

  const disposedTextures = new Set();
  for (const texture of textures) texture.addEventListener("dispose", () => { disposedTextures.add(texture); });
  game.dispose();
  game.dispose();
  assert(!scheduled && !viewport.querySelector("canvas") && !ui.children.length, "dispose encerra loop, renderer e UI");
  const missingTextures = [...textures].filter((texture) => !disposedTextures.has(texture)).map((texture) => texture.name);
  assert(!services.scene.getObjectByName("combat-projectiles") && missingTextures.length === 0, `dispose libera projéteis e texturas compartilhadas (${disposedTextures.size}/${textures.size}; faltando: ${missingTextures.join(", ")})`);
  result.textContent = "PASS: combate real Guerreiro/Mago, IA persegue e mata Player, HUD e contagem, texturas HTTP, pausa, transição sem mapa antigo, reinício e dispose";
  result.dataset.status = "passed";
} catch (error) {
  game?.dispose();
  result.textContent = `FAIL: ${error.stack}`;
  result.dataset.status = "failed";
  console.error(error);
}
