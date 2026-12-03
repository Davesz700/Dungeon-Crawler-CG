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
  private disposed = false;
  private readonly voices = new Set<{ oscillator: OscillatorNode; gain: GainNode }>();

  constructor(events: EventBusContract, options: SoundManagerOptions = {}) {
    this.context = options.context ?? null;
    const volume = options.masterVolume ?? .12;
    this.masterVolume = Number.isFinite(volume) ? Math.min(1, Math.max(0, volume)) : .12;
    this.subscriptions.push(
      events.on("ui:start-game", () => { this.unlock(); }),
      events.on("ui:inventory-action", () => { this.unlock(); }),
      events.on("ui:pause", () => { this.unlock(); }),
      events.on("ui:resume", () => { this.unlock(); }),
      events.on("ui:restart", () => { this.unlock(); }),
      events.on("ui:main-menu", () => { this.unlock(); }),
      // Observa a transição aceita: funciona tanto com teclado quanto com botões.
      events.on("game:state-changed", () => { this.stopVoices(); this.play("ui"); }),
      events.on("player:attack", ({ kind }) => this.play(kind)),
      events.on("combat:hit", ({ hit }) => {
        if (hit.damageDealt <= 0) return;
        if (hit.targetId === "player") this.play("player-damage");
        else this.play(hit.killed ? "enemy-died" : "enemy-damage");
      }),
      events.on("item:collected", () => this.play("item")),
    );
  }

  unlock(): void {
    if (this.disposed) return;
    try {
      if (!this.context) {
        const AudioContextConstructor = globalThis as typeof globalThis & {
          AudioContext?: new () => SynthContext;
          webkitAudioContext?: new () => SynthContext;
        };
        const Constructor = AudioContextConstructor.AudioContext ?? AudioContextConstructor.webkitAudioContext;
        if (Constructor) this.context = new Constructor();
      }
      if (this.context?.state !== "closed" && this.context?.state !== "running") {
        void this.context?.resume?.().catch(() => {});
      }
    } catch {
      // Falha/indisponibilidade de áudio não interrompe a partida.
    }
  }

  dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const unsubscribe of this.subscriptions) unsubscribe();
    this.subscriptions.length = 0;
    this.stopVoices();
    try { void this.context?.close?.().catch(() => {}); } catch { /* Contexto já encerrado. */ }
    this.context = null;
  }

  private stopVoices(): void {
    for (const voice of [...this.voices]) {
      try { voice.oscillator.stop(); } catch { /* Oscilador já encerrado. */ }
      this.release(voice);
    }
  }

  private release(voice: { oscillator: OscillatorNode; gain: GainNode }): void {
    if (!this.voices.delete(voice)) return;
    voice.oscillator.onended = null;
    voice.oscillator.disconnect();
    voice.gain.disconnect();
  }

  private play(name: SoundName): void {
    if (this.disposed || !this.context || this.masterVolume === 0) return;
    if (this.context.state && this.context.state !== "running") return;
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
    const voice = { oscillator, gain };
    this.voices.add(voice);
    oscillator.onended = () => this.release(voice);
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
