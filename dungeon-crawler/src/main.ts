import "./style.css";
import { Game } from "./core/game.ts";
import { composeDemo } from "./demo/composeDemo.ts";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Contêiner #app não encontrado.");

const viewport = document.createElement("div");
viewport.className = "viewport";
const controls = document.createElement("aside");
app.replaceChildren(viewport, controls);

let game: Game | undefined;
try {
  game = new Game(viewport, composeDemo(controls));
  game.start();
} catch (error) {
  viewport.textContent = "Não foi possível iniciar a cena 3D. Verifique se o navegador permite WebGL.";
  console.error(error);
}

const cleanup = (): void => {
  game?.dispose();
  window.removeEventListener("pagehide", cleanup);
};
window.addEventListener("pagehide", cleanup);
if (import.meta.hot) import.meta.hot.dispose(cleanup);
//