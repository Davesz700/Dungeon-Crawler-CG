import "../src/style.css";
import { PerspectiveCamera, Vector3 } from "three";
import { Game } from "../src/core/game.ts";
import { composeApp } from "../src/ui/composeApp.ts";

// Composição oficial, com tempo parado para comparar UVs/luzes no mesmo enquadramento.
// O jogo em execução é verificado separadamente por combat-browser.html.
const result = document.querySelector("#result");
const viewport = document.querySelector(".viewport");
let services, modules, activeCamera, scheduled, game;
const frame = () => new Promise((resolve) => requestAnimationFrame(resolve));
const assert = (condition, message) => { if (!condition) throw new Error(message); };
try {
  game = new Game(viewport, (context) => {
    services = context;
    context.renderer.domElement.requestPointerLock = () => Promise.resolve();
    const render = context.renderer.render.bind(context.renderer);
    context.renderer.render = (scene, camera) => { activeCamera = camera; render(scene, camera); };
    modules = composeApp(document.querySelector("#ui"))(context);
    return modules;
  }, { request: (callback) => { scheduled = callback; return 1; }, cancel: () => { scheduled = null; } });
  game.start();
  const tick = () => { const callback = scheduled; scheduled = null; callback(0); };
  tick();
  services.events.emit("ui:start-game", { playerClass: "warrior" });
  tick();
  const [zombie, slime] = modules.enemies.getTargets();
  const spawn = modules.player.getPosition();
  zombie.setPosition(new Vector3(spawn.x + 0.5, 0, spawn.z - 1.5));
  slime.setPosition(new Vector3(spawn.x - 0.5, 0, spawn.z - 2.5));
  const textures = new Set();
  services.scene.traverse((object) => {
    for (const material of object.material ? [object.material].flat() : []) {
      if (material.map) textures.add(material.map);
      if (material.bumpMap) textures.add(material.bumpMap);
    }
  });
  for (let i = 0; i < 180 && ![...textures].every((t) => t.image?.complete && t.image.naturalWidth > 0); i++) await frame();
  assert([...textures].every((t) => t.image?.complete && t.image.naturalWidth > 0), "imagens carregadas via HTTP");
  const checker = new URLSearchParams(location.search).has("uv-checker");
  const managedTextures = [...textures].filter((texture) => texture.name);
  if (!checker) assert(textures.size >= 12, "três texturas do cenário e três dos personagens, com relevo");
  else assert(managedTextures.length > 0 && managedTextures.every((texture) => texture.name === "uv-checker.png"), "checker aplicado a personagens e cenário");
  const floor = modules.world.getRoot().getObjectByName("floor");
  const map = modules.world.getMap();
  assert(floor.geometry.getAttribute("uv").getX(0) === -map.width * map.cellSize * 0.25, "piso usa UVs proporcionais à largura do mapa");

  const closeCamera = new PerspectiveCamera(45, innerWidth / innerHeight, 0.1, 200);
  const views = {
    enemies: [[spawn.x + 1.4, 2.6, spawn.z + 2.2], [spawn.x + 0.4, 0.9, spawn.z - 2]],
    floor: [[spawn.x, 3.8, spawn.z + 0.01], [spawn.x, 0, spawn.z]],
    wall: [[spawn.x, 1.8, spawn.z + 0.01], [spawn.x, 1.3, spawn.z - 2]],
  };
  const show = async (view) => {
    services.scene.getObjectByName("entities").visible = !["floor", "wall"].includes(view);
    const desired = view === "first-person" ? "first-person" : "overview";
    if (game.cameraMode !== desired) services.events.emit("ui:toggle-camera", undefined);
    tick();
    if (views[view]) {
      closeCamera.position.set(...views[view][0]);
      closeCamera.lookAt(...views[view][1]);
      services.renderer.render(services.scene, closeCamera);
    } else services.renderer.render(services.scene, activeCamera);
    await frame(); await frame();
    // WebGL sem preserveDrawingBuffer: desenha novamente imediatamente antes da captura.
    services.renderer.render(services.scene, views[view] ? closeCamera : activeCamera);
  };
  window.textureEvidence = {
    show,
    light: async (id, enabled) => {
      services.events.emit("ui:set-light", { id, enabled });
      await show("enemies");
    },
    summary: { checker, textures: [...textures].map((t) => ({ file: t.name, width: t.image.naturalWidth, height: t.image.naturalHeight })), lights: modules.lighting.getLightingState() },
  };
  await show("overview");
  result.style.display = "none";
  result.textContent = "PASS: texturas de personagens/cenário, UVs e carregamento HTTP";
  result.dataset.status = "passed";
  window.addEventListener("pagehide", () => game.dispose(), { once: true });
} catch (error) {
  game?.dispose();
  result.textContent = `FAIL: ${error.stack}`;
  result.dataset.status = "failed";
}
