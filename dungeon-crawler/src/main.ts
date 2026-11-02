import "./style.css";
import { Game } from "./core/game.ts";
import { composeApp } from "./ui/composeApp.ts";

const app = document.querySelector<HTMLDivElement>("#app");
if (!app) throw new Error("Contêiner #app não encontrado.");

app.style.position = "relative";
const viewport = document.createElement("div");
viewport.className = "viewport";
viewport.style.position = "absolute";
viewport.style.inset = "0";
const uiHost = document.createElement("div");
uiHost.style.position = "absolute";
uiHost.style.inset = "0";
uiHost.style.pointerEvents = "none";
app.replaceChildren(viewport, uiHost);

let game: Game | undefined;
try {
  game = new Game(viewport, composeApp(uiHost));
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
