import { PerspectiveCamera, Scene, WebGLRenderer } from "three";
import type { GameState, PlayerClass } from "../contracts/game";
import { EventBus } from "./EventBus.ts";
import { GameLoop, type FrameScheduler } from "./GameLoop.ts";
import type { ComposeModules, GameModules } from "./GameModules";
import { GameSession } from "./GameSession.ts";
import { GameStateManager } from "./GameState.ts";
import { InputManager } from "./InputManager.ts";
import { CameraViews } from "./CameraViews.ts";
import type { CameraMode } from "../contracts/presentation";

export class Game {
  private readonly scene = new Scene();
  private readonly camera = new PerspectiveCamera(60, 1, 0.1, 200);
  private readonly cameras = new CameraViews(this.camera);
  private readonly renderer = new WebGLRenderer({ antialias: true });
  private readonly events = new EventBus();
  private readonly states = new GameStateManager(this.events);
  private readonly input = new InputManager();
  private readonly loop: GameLoop;
  private readonly container: HTMLElement;
  private readonly subscriptions: (() => void)[] = [];
  private readonly resizeObserver: ResizeObserver;
  private modules: GameModules = {};
  private session: GameSession | null = null;
  private playerClass: PlayerClass = "warrior";
  private disposed = false;

  constructor(container: HTMLElement, compose: ComposeModules, scheduler?: FrameScheduler) {
    this.container = container;
    // Permite verificar o loop real com tempo controlado; padrão = requestAnimationFrame.
    this.loop = new GameLoop((deltaTime) => this.update(deltaTime), scheduler);
    this.resizeObserver = new ResizeObserver(() => this.resize());
    try {
      this.renderer.domElement.setAttribute("aria-label", "Cena 3D do Dungeon Crawler");
      this.container.append(this.renderer.domElement);
      this.subscriptions.push(
        this.events.on("ui:start-game", ({ playerClass }) => {
          if (this.states.state === "menu") this.startRun(playerClass);
        }),
        this.events.on("ui:pause", () => { this.states.transition("paused"); }),
        this.events.on("ui:resume", () => {
          if (this.states.state === "paused") this.states.transition("playing");
        }),
        this.events.on("ui:restart", () => {
          if (this.states.state !== "menu") this.startRun(this.playerClass);
        }),
        this.events.on("ui:main-menu", () => {
          if (this.states.state !== "menu") {
            this.states.transition("menu");
            this.setCameraMode("first-person");
          }
        }),
        this.events.on("ui:toggle-camera", () => this.toggleCamera()),
        this.events.on("ui:set-light", ({ id, enabled }) => {
          if (this.states.state !== "playing" || this.cameras.mode !== "overview") return;
          this.modules.lighting?.setLightEnabled(id, enabled);
          this.publishLighting();
        }),
        this.events.on("ui:reset-lights", () => {
          if (this.states.state !== "playing" || this.cameras.mode !== "overview") return;
          this.modules.lighting?.resetLighting();
          this.publishLighting();
        }),
        this.events.on("game:floor-changed", () => {
          const map = this.modules.world?.getMap();
          if (map) this.cameras.frameMap(map);
          this.publishLighting();
        }),
        this.events.on("game:state-changed", () => { this.input.reset(); }),
        this.events.on("entity:died", ({ entityId }) => {
          if (entityId === this.modules.player?.id) this.finishRun("game-over");
        }),
      );
      this.modules = compose({
        scene: this.scene,
        camera: this.camera,
        renderer: this.renderer,
        events: this.events,
        input: this.input,
        requestNextFloor: () => {
          if (this.states.state === "playing") this.session?.requestNextFloor();
        },
        finishRun: (outcome) => this.finishRun(outcome),
      });
      this.session = new GameSession(this.modules, this.events, {
        finishRun: (outcome) => this.finishRun(outcome),
        pauseForFloor: () => this.pause(),
      });
      this.session.initialize();
      const root = this.modules.world?.getRoot();
      if (root) this.scene.add(root);
      this.resizeObserver.observe(container);
      window.addEventListener("resize", this.resize);
      window.addEventListener("blur", this.pause);
      document.addEventListener("visibilitychange", this.onVisibilityChange);
      this.resize();
      this.events.emit("game:state-changed", { state: this.states.state });
    } catch (error) {
      this.dispose();
      throw error;
    }
  }

  get state(): GameState {
    return this.states.state;
  }

  get cameraMode(): CameraMode { return this.cameras.mode; }

  start(): void {
    if (!this.disposed) this.loop.start();
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    this.loop.dispose();
    this.resizeObserver.disconnect();
    window.removeEventListener("resize", this.resize);
    window.removeEventListener("blur", this.pause);
    document.removeEventListener("visibilitychange", this.onVisibilityChange);
    for (const off of this.subscriptions) off();
    this.subscriptions.length = 0;
    this.session?.dispose();
    this.input.dispose();
    this.events.dispose();
    this.scene.clear();
    this.renderer.dispose();
    this.renderer.domElement.remove();
  }

  private startRun(playerClass: PlayerClass): void {
    this.playerClass = playerClass;
    this.input.reset();
    this.session?.start(playerClass);
    this.setCameraMode("first-person");
    this.states.transition("playing");
  }

  private finishRun(outcome: "game-over" | "victory"): void {
    if (this.states.state === "playing") this.states.transition(outcome);
  }

  private update(deltaTime: number): void {
    this.input.update();
    if (this.input.wasKeyPressed("Escape")) {
      if (this.states.state === "playing") this.states.transition("paused");
      else if (this.states.state === "paused") this.states.transition("playing");
    }
    if (this.input.wasKeyPressed("KeyC")) this.toggleCamera();
    this.session?.update(deltaTime, () => this.states.state === "playing");
    this.session?.updatePresentation(deltaTime);
    // O renderer aplica a projectionMatrix da câmera selecionada à cena.
    this.renderer.render(this.scene, this.cameras.active);
  }

  private readonly resize = (): void => {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.cameras.resize(width, height);
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.setSize(width, height);
  };

  private toggleCamera(): void {
    if (this.states.state !== "playing") return;
    this.setCameraMode(this.cameras.mode === "overview" ? "first-person" : "overview");
  }

  private setCameraMode(mode: CameraMode): void {
    this.cameras.setMode(mode);
    this.input.reset();
    this.events.emit("view:camera-changed", { mode });
  }

  private publishLighting(): void {
    const state = this.modules.lighting?.getLightingState();
    if (state) this.events.emit("world:lighting-changed", state);
  }

  private readonly pause = (): void => {
    if (this.states.state === "playing") this.states.transition("paused");
  };

  private readonly onVisibilityChange = (): void => {
    if (document.hidden) this.pause();
  };
}
