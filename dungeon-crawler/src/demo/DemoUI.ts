import type { EventBus } from "../contracts/event-bus";
import type { GameState, PlayerClass } from "../contracts/game";
import type { HUDData, UIModule } from "../contracts/ui";

const stateLabels: Record<GameState, string> = {
  menu: "Menu", playing: "Jogando", paused: "Pausado", "game-over": "Derrota", victory: "Vitória",
};

/** Painel provisório de verificação. A UI definitiva pertence ao módulo ui/. */
export class DemoUI implements UIModule {
  private readonly host: HTMLElement;
  private readonly events: EventBus;
  private readonly nextFloor: () => void;
  private readonly finish: (outcome: "game-over" | "victory") => void;
  private readonly panel = document.createElement("section");
  private readonly listeners = new AbortController();
  private readonly subscriptions: (() => void)[] = [];
  private elapsed = 0;
  private frames = 0;

  constructor(
    host: HTMLElement,
    events: EventBus,
    nextFloor: () => void,
    finish: (outcome: "game-over" | "victory") => void,
  ) {
    this.host = host;
    this.events = events;
    this.nextFloor = nextFloor;
    this.finish = finish;
  }

  initialize(): void {
    this.panel.className = "demo-panel";
    this.panel.setAttribute("aria-label", "Controles da demonstração");
    this.panel.innerHTML = `
      <p class="eyebrow">Dungeon Crawler 3D · Demonstração</p>
      <h1>Cena de teste</h1>
      <p>Sala fixa com paredes para validar o Player. Os demais módulos serão integrados pela equipe.</p>
      <p class="hint">Clique na cena para travar o mouse. WASD move, Shift corre, mouse olha, botão esquerdo ataca e botão direito ergue o escudo (Guerreiro).</p>
      <p>Chão, paredes, obstáculos e inimigos para validar a base do jogo. Os demais módulos de gameplay serão integrados pela equipe.</p>
      <p role="status">Estado: <strong data-state>Menu</strong> · Andar: <strong data-floor>1</strong></p>
      <label>Classe <select aria-label="Classe"><option value="warrior">Guerreiro</option><option value="mage">Mago</option></select></label>
      <div class="actions">
        <button type="button" data-action="start">Iniciar</button>
        <button type="button" data-action="pause">Pausar</button>
        <button type="button" data-action="resume">Continuar</button>
        <button type="button" data-action="restart">Reiniciar</button>
      </div>
      <div class="actions">
        <button type="button" data-action="floor">Próximo andar</button>
        <button type="button" data-action="defeat">Simular derrota</button>
        <button type="button" data-action="victory">Simular vitória</button>
      </div>
      <p class="hint">Esc pausa e retoma. Arraste para girar a câmera e use a roda para zoom. K aplica dano de teste aos inimigos. A troca de andar recarrega a mesma cena com mais inimigos.</p>
      <p class="hint" data-loop>Loop aguardando primeiro frame.</p>
      <p data-health hidden></p>
    `;
    this.host.append(this.panel);
    this.panel.addEventListener("click", this.onClick, { signal: this.listeners.signal });
    this.subscriptions.push(
      this.events.on("game:state-changed", ({ state }) => this.setGameState(state)),
      this.events.on("game:floor-changed", ({ floor }) => {
        this.element("[data-floor]").textContent = String(floor);
      }),
    );
    this.showMenu();
  }

  showMenu(): void {
    this.setGameState("menu");
  }

  setGameState(state: GameState): void {
    this.element("[data-state]").textContent = stateLabels[state];
    this.element<HTMLSelectElement>("select").disabled = state !== "menu";
    for (const button of this.panel.querySelectorAll<HTMLButtonElement>("button")) {
      const action = button.dataset.action;
      button.disabled = action === "start" ? state !== "menu"
        : action === "resume" ? state !== "paused"
        : action === "restart" ? state === "menu"
        : state !== "playing";
    }
  }

  updateHUD(data: HUDData): void {
    const health = this.element("[data-health]");
    health.hidden = false;
    health.textContent = `Vida: ${data.hp}/${data.maxHp} · Recurso: ${data.resource}/${data.maxResource} · ${data.equippedItem}`;
  }

  update(deltaTime: number): void {
    this.frames++;
    this.elapsed += deltaTime;
    if (this.elapsed >= 0.25) {
      this.element("[data-loop]").textContent = `Frames: ${this.frames} · Δt: ${deltaTime.toFixed(3)} s`;
      this.elapsed = 0;
    }
  }

  dispose(): void {
    this.listeners.abort();
    for (const off of this.subscriptions) off();
    this.subscriptions.length = 0;
    this.panel.remove();
  }

  private element<T extends HTMLElement = HTMLElement>(selector: string): T {
    const element = this.panel.querySelector<T>(selector);
    if (!element) throw new Error(`Elemento da demonstração ausente: ${selector}`);
    return element;
  }

  private readonly onClick = (event: MouseEvent): void => {
    if (!(event.target instanceof HTMLElement)) return;
    const button = event.target.closest<HTMLButtonElement>("button[data-action]");
    if (!button || button.disabled) return;
    switch (button.dataset.action) {
      case "start": {
        const value = this.element<HTMLSelectElement>("select").value;
        const playerClass: PlayerClass = value === "mage" ? "mage" : "warrior";
        this.events.emit("ui:start-game", { playerClass });
        break;
      }
      case "pause": this.events.emit("ui:pause", undefined); break;
      case "resume": this.events.emit("ui:resume", undefined); break;
      case "restart": this.events.emit("ui:restart", undefined); break;
      case "floor": this.nextFloor(); break;
      case "defeat": this.finish("game-over"); break;
      case "victory": this.finish("victory"); break;
    }
  };
}
