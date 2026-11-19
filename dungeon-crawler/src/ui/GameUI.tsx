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

  private readonly actions: UIActions = {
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
      this.events.on("game:state-changed", ({ state }) => this.setGameState(state)),
      this.events.on("game:floor-changed", ({ floor, seed }) => {
        this.store.update({ floor, seed, floorBanner: floor > 1 ? floor : null });
        if (floor > 1) window.setTimeout(() => this.events.emit("ui:pause", undefined), 0);
      }),      
      this.events.on("enemy:defeated", () => this.store.update({ kills: this.store.get().kills + 1 })),
      this.events.on("game:score-changed", ({ score }) => this.store.update({ score })),
      this.events.on("view:camera-changed", ({ mode }) => this.store.update({ cameraMode: mode })),
      this.events.on("world:lighting-changed", (lighting) => this.store.update({ lighting })),
    );
    this.showMenu();
  }

  showMenu(): void {
    this.setGameState("menu");
  }

  setGameState(state: GameState): void {
    const previous = this.store.get().screen;
    const isFreshRun = state === "playing" && previous !== "paused";
   this.store.update({
      screen: state,
      ...(state === "playing" ? { floorBanner: null } : {}),
      ...(isFreshRun ? { kills: 0, score: 0, hud: null } : {}),
    });
  }

  updateHUD(data: HUDData): void {
    this.store.update({ hud: data });
  }

  update(): void {}

  dispose(): void {
    for (const off of this.subscriptions) off();
    this.subscriptions.length = 0;
    this.root?.unmount();
    this.root = null;
    this.container.remove();
  }
}
