import { ThemeProvider } from "@mui/material/styles";
import { createRoot, type Root } from "react-dom/client";
import { App } from "./App.tsx";
import type { EventBus } from "../contracts/event-bus";
import type { GameState } from "../contracts/game";
import type { HUDData, UIModule } from "../contracts/ui";
import { Store } from "./store.ts";
import { theme } from "./theme.ts";
import { initialUIState, type UIActions, type UIState } from "./types.ts";

export class GameUI implements UIModule {
  private readonly host: HTMLElement;
  private readonly events: EventBus;
  private readonly container = document.createElement("div");
  private readonly store = new Store<UIState>(initialUIState);
  private readonly subscriptions: (() => void)[] = [];
  private root: Root | null = null;
  private notificationRemaining = 0;

  private readonly actions: UIActions = {
    inventory: action => this.events.emit("ui:inventory-action", action),
    startGame: (playerClass) => {
      this.store.update({ playerClass });
      this.events.emit("ui:start-game", { playerClass });
    },
    pause: () => this.events.emit("ui:pause", undefined),
    resume: () => this.events.emit("ui:resume", undefined),
    restart: () => this.events.emit("ui:restart", undefined),
    mainMenu: () => this.events.emit("ui:main-menu", undefined),
    toggleCamera: () => this.events.emit("ui:toggle-camera", undefined),
    setLight: (id, enabled) => this.events.emit("ui:set-light", { id, enabled }),
    resetLights: () => this.events.emit("ui:reset-lights", undefined),
    setMusicVolume: volume => this.events.emit("ui:set-music-volume", { volume }),
  };

  constructor(host: HTMLElement, events: EventBus) {
    this.host = host;
    this.events = events;
    this.container.className = "game-ui";
    this.container.style.position = "absolute";
    this.container.style.inset = "0";
    this.container.style.pointerEvents = "none";
  }

  initialize(): void {
    this.host.append(this.container);
    this.root = createRoot(this.container);
    this.root.render(
      <ThemeProvider theme={theme}>
        <App store={this.store} actions={this.actions} />
      </ThemeProvider>,
    );
    this.subscriptions.push(
      this.events.on("inventory:changed", inventory => this.store.update({ inventory })),
      this.events.on("inventory:overlay", overlay => this.store.update({ overlay })),
      this.events.on("item:focus", ({ name }) => this.store.update({ focus: name })),
      this.events.on("game:notice", ({ message }) => this.notify(message)),
      this.events.on("combat:hit", ({ hit, attackerId }) => { if (hit.critical && attackerId === "player") this.notify("Acerto crítico!"); }),
      this.events.on("game:state-changed", ({ state }) => this.setGameState(state)),
      this.events.on("game:floor-changed", ({ floor, seed }) => {
        this.clearNotification();
        this.store.update({ floor, seed, floorBanner: floor > 1 ? floor : null });
      }),
      this.events.on("item:collected", ({ name }) => this.notify(`${name} coletada.`)),
      this.events.on("enemy:blocked", () => this.notify("Ataque bloqueado pelo escudo!")),
      this.events.on("enemy:reinforcement", () => this.notify("Novos inimigos chegaram ao andar!")),
      this.events.on("enemies:floor-cleared", () => this.notify("Andar livre de inimigos. Siga para a saída.")),
      this.events.on("enemy:defeated", () => this.store.update({ kills: this.store.get().kills + 1 })),
      this.events.on("game:score-changed", ({ score }) => this.store.update({ score })),
      this.events.on("view:camera-changed", ({ mode }) => this.store.update({ cameraMode: mode })),
      this.events.on("world:lighting-changed", (lighting) => this.store.update({ lighting })),
      this.events.on("audio:music-volume-changed", ({ volume }) => this.store.update({ musicVolume: volume })),
    );
    this.showMenu();
  }

  showMenu(): void {
    this.setGameState("menu");
  }

  setGameState(state: GameState): void {
    const previous = this.store.get().screen;
    const isFreshRun = state === "playing" && previous !== "paused";
    if (isFreshRun || state === "menu" || state === "game-over" || state === "victory") this.clearNotification();
    this.store.update({
      screen: state,
      ...(state === "playing" ? { floorBanner: null } : {}),
      ...(isFreshRun ? { kills: 0, score: 0, hud: null } : {}),
    });
  }

  updateHUD(data: HUDData): void {
    this.store.update({ hud: data });
  }

  update(deltaTime: number): void {
    if (this.store.get().screen !== "playing" || this.notificationRemaining <= 0) return;
    this.notificationRemaining = Math.max(0, this.notificationRemaining - deltaTime);
    if (this.notificationRemaining === 0) this.clearNotification();
  }

  private notify(message: string): void {
    if (!["playing", "paused"].includes(this.store.get().screen)) return;
    this.notificationRemaining = 3;
    this.store.update({ notification: message });
  }

  private clearNotification(): void {
    this.notificationRemaining = 0;
    this.store.update({ notification: null });
  }

  dispose(): void {
    this.clearNotification();
    for (const off of this.subscriptions) off();
    this.subscriptions.length = 0;
    this.root?.unmount();
    this.root = null;
    this.container.remove();
  }
}
