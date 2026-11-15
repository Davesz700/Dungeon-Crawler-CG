import { Color } from "three";
import type { EventBus } from "../contracts/event-bus.ts";
import type { GameState } from "../contracts/game.ts";
import type { HUDData, UIModule } from "../contracts/ui.ts";
import type { ComposeModules } from "../core/GameModules.ts";
import { DungeonWorld } from "./DungeonWorld.ts";
import type { GenerationStats } from "./GeneticDungeonGenerator.ts";

const stateLabels: Record<GameState, string> = {
  menu: "Menu",
  playing: "Jogando",
  paused: "Pausado",
  "game-over": "Derrota",
  victory: "Vitória",
};

class PreviewUI implements UIModule {
  private readonly host: HTMLElement;
  private readonly events: EventBus;
  private readonly world: DungeonWorld;
  private readonly nextFloor: () => void;
  private readonly getFloor: () => number;
  private readonly panel = document.createElement("section");
  private readonly listeners = new AbortController();
  private readonly subscriptions: (() => void)[] = [];
  private elapsed = 0;

  constructor(
    host: HTMLElement,
    events: EventBus,
    world: DungeonWorld,
    nextFloor: () => void,
    getFloor: () => number,
  ) {
    this.host = host;
    this.events = events;
    this.world = world;
    this.nextFloor = nextFloor;
    this.getFloor = getFloor;
  }

  initialize(): void {
    this.panel.className = "demo-panel";
    this.panel.setAttribute("aria-label", "Preview da geração procedural");
    this.panel.innerHTML = `
      <p class="eyebrow">Dungeon Crawler 3D · World</p>
      <h1>Dungeon procedural</h1>
      <p>Preview isolado do módulo World com algoritmo genético. A câmera é externa; o jogo real usará primeira pessoa.</p>
      <p role="status">Estado: <strong data-state>Menu</strong> · Andar: <strong data-floor>1</strong></p>
      <p class="hint" data-generation>Geração: aguardando início.</p>
      <div class="actions">
        <button type="button" data-action="start">Iniciar</button>
        <button type="button" data-action="pause">Pausar</button>
        <button type="button" data-action="resume">Continuar</button>
        <button type="button" data-action="restart">Reiniciar</button>
      </div>
      <div class="actions">
        <button type="button" data-action="floor">Próximo andar</button>
      </div>
      <p class="hint">Cada andar usa uma seed nova. O painel mostra o melhor fitness, gerações e avaliações do GA.</p>
    `;
    this.host.append(this.panel);
    this.panel.addEventListener("click", this.onClick, { signal: this.listeners.signal });
    this.subscriptions.push(
      this.events.on("game:state-changed", ({ state }) => this.setGameState(state)),
      this.events.on("game:floor-changed", ({ floor }) => this.setFloor(floor)),
    );
    this.showMenu();
  }

  showMenu(): void {
    this.setGameState("menu");
  }

  setGameState(state: GameState): void {
    this.element("[data-state]").textContent = stateLabels[state];
    for (const button of this.panel.querySelectorAll<HTMLButtonElement>("button")) {
      const action = button.dataset.action;
      button.disabled = action === "start" ? state !== "menu"
        : action === "resume" ? state !== "paused"
        : action === "restart" ? state === "menu"
        : state !== "playing";
    }
  }

  updateHUD(_data: HUDData): void {}

  update(deltaTime: number): void {
    this.elapsed += deltaTime;
    if (this.elapsed < 0.25) return;
    this.elapsed = 0;
    this.setFloor(this.getFloor());

    let stats: GenerationStats | null = null;
    try {
      stats = this.world.getGenerationStats();
    } catch {
      stats = null;
    }
    const generation = this.element("[data-generation]");
    if (!stats) {
      generation.textContent = "Geração: aguardando início.";
      return;
    }
    const validity = stats.bestValid ? "válido" : "inválido";
    generation.textContent = `Seed: ${stats.seed} · Fitness: ${stats.bestFitness.toFixed(1)} (${validity}) · Gerações: ${stats.generations} · Avaliações: ${stats.evaluations} · Histórico: ${stats.history.length}`;
  }

  dispose(): void {
    this.listeners.abort();
    for (const off of this.subscriptions) off();
    this.subscriptions.length = 0;
    this.panel.remove();
  }

  private setFloor(floor: number): void {
    this.element("[data-floor]").textContent = String(floor);
  }

  private element<T extends HTMLElement = HTMLElement>(selector: string): T {
    const element = this.panel.querySelector<T>(selector);
    if (!element) throw new Error(`Elemento do preview ausente: ${selector}`);
    return element;
  }

  private readonly onClick = (event: MouseEvent): void => {
    if (!(event.target instanceof HTMLElement)) return;
    const button = event.target.closest<HTMLButtonElement>("button[data-action]");
    if (!button || button.disabled) return;
    switch (button.dataset.action) {
      case "start": this.events.emit("ui:start-game", { playerClass: "warrior" }); break;
      case "pause": this.events.emit("ui:pause", undefined); break;
      case "resume": this.events.emit("ui:resume", undefined); break;
      case "restart": this.events.emit("ui:restart", undefined); break;
      case "floor": this.nextFloor(); break;
    }
  };
}

/** Composição de preview; não é usada pelo ponto de entrada principal. */
export function composeWorldPreview(panelHost: HTMLElement): ComposeModules {
  return ({ scene, camera, events, requestNextFloor }) => {
    scene.background = new Color("#0b1114");
    const world = new DungeonWorld();
    const config = world.getConfig();
    const centerX = (config.width * config.cellSize) / 2;
    const centerZ = (config.height * config.cellSize) / 2;
    const distance = Math.max(config.width, config.height) * config.cellSize;
    camera.position.set(centerX, distance * 0.9, centerZ + distance * 0.06);
    camera.lookAt(centerX, 0, centerZ);
    let floor = 1;
    return {
      world,
      progression: {
        getCurrentFloor: () => floor,
        advanceFloor: () => { floor++; },
        reset: () => { floor = 1; },
      },
      ui: new PreviewUI(panelHost, events, world, requestNextFloor, () => floor),
    };
  };
}
