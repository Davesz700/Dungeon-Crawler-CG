import type { EventBus as EventBusContract } from "../contracts/event-bus";

type SoundName = "melee" | "projectile" | "player-damage" | "enemy-damage" | "enemy-died" | "item" | "ui";

interface SynthContext {
  currentTime: number;
  createOscillator(): OscillatorNode;
  createGain(): GainNode;
  destination: AudioNode;
  resume?: () => Promise<void>;
  close?: () => Promise<void>;
  state?: string;
}

interface SoundManagerOptions {
  context?: SynthContext;
  masterVolume?: number;
}

export class SoundManager {
  private context: SynthContext | null;
  private readonly subscriptions: (() => void)[] = [];
  private readonly masterVolume: number;

  constructor(events: EventBusContract, options: SoundManagerOptions = {}) {
    this.context = options.context ?? null;
    this.masterVolume = options.masterVolume ?? .12;
    this.subscriptions.push(
      events.on("ui:start-game", () => { this.unlock(); this.play("ui"); }),
      events.on("ui:inventory-action", () => { this.unlock(); this.play("ui"); }),
      events.on("ui:pause", () => { this.unlock(); }),
      events.on("ui:resume", () => { this.unlock(); this.play("ui"); }),
      events.on("ui:restart", () => { this.unlock(); this.play("ui"); }),
      events.on("ui:main-menu", () => { this.unlock(); this.play("ui"); }),
      events.on("player:attack", ({ kind }) => this.play(kind)),
      events.on("combat:hit", ({ hit }) => {
        if (hit.targetId === "player") this.play("player-damage");
        else this.play(hit.killed ? "enemy-died" : "enemy-damage");
      }),
      events.on("item:collected", () => this.play("item")),
    );
  }

  unlock(): void {
    if (!this.context) {
      const AudioContextConstructor = globalThis as typeof globalThis & {
        AudioContext?: new () => SynthContext;
        webkitAudioContext?: new () => SynthContext;
      };
      const Constructor = AudioContextConstructor.AudioContext ?? AudioContextConstructor.webkitAudioContext;
      if (Constructor) this.context = new Constructor();
    }
    void this.context?.resume?.();
  }

  dispose(): void {
    for (const unsubscribe of this.subscriptions) unsubscribe();
    this.subscriptions.length = 0;
    void this.context?.close?.();
  }

  private play(name: SoundName): void {
    this.unlock();
    if (!this.context || this.context.state === "closed") return;
    const preset = {
      melee: [110, 55, .09, "square"],
      projectile: [420, 720, .12, "sine"],
      "player-damage": [150, 72, .14, "sawtooth"],
      "enemy-damage": [180, 95, .08, "triangle"],
      "enemy-died": [170, 45, .22, "triangle"],
      item: [520, 780, .12, "sine"],
      ui: [320, 420, .06, "sine"],
    } as const;
    const [start, end, duration, type] = preset[name];
    const oscillator = this.context.createOscillator();
    const gain = this.context.createGain();
    const now = this.context.currentTime;
    oscillator.type = type;
    oscillator.frequency.setValueAtTime(start, now);
    oscillator.frequency.exponentialRampToValueAtTime(Math.max(1, end), now + duration);
    gain.gain.setValueAtTime(this.masterVolume, now);
    gain.gain.exponentialRampToValueAtTime(.001, now + duration);
    oscillator.connect(gain);
    gain.connect(this.context.destination);
    oscillator.start(now);
    oscillator.stop(now + duration);
  }
}
