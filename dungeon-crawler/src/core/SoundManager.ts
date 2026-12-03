import type { EventBus as EventBusContract } from "../contracts/event-bus";
import { DEFAULT_MUSIC_VOLUME } from "../contracts/audio.ts";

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
  music?: MusicPlayback | null;
  storage?: AudioStorage | null;
}

interface MusicPlayback {
  loop: boolean;
  volume: number;
  currentTime: number;
  paused: boolean;
  play(): Promise<void>;
  pause(): void;
}

interface AudioStorage {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

const MUSIC_VOLUME_KEY = "dungeon-crawler.music-volume";

function createMusicPlayback(): MusicPlayback | null {
  if (typeof Audio === "undefined") return null;
  return new Audio(`${import.meta.env.BASE_URL}audio/dungeon-theme.mp3`);
}

function getBrowserStorage(): AudioStorage | null {
  try {
    return typeof localStorage === "undefined" ? null : localStorage;
  } catch (error) {
    console.error("Não foi possível acessar as configurações de áudio.", error);
    return null;
  }
}

export class SoundManager {
  private readonly events: EventBusContract;
  private context: SynthContext | null;
  private readonly subscriptions: (() => void)[] = [];
  private readonly masterVolume: number;
  private readonly music: MusicPlayback | null;
  private readonly storage: AudioStorage | null;
  private musicVolume: number;

  constructor(events: EventBusContract, options: SoundManagerOptions = {}) {
    this.events = events;
    this.context = options.context ?? null;
    this.masterVolume = options.masterVolume ?? .12;
    this.music = options.music === undefined ? createMusicPlayback() : options.music;
    this.storage = options.storage === undefined ? getBrowserStorage() : options.storage;
    this.musicVolume = this.loadMusicVolume();
    if (this.music) {
      this.music.loop = true;
      this.music.volume = this.musicVolume;
    }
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
      events.on("game:state-changed", ({ state }) => {
        if (state === "playing") this.playMusic();
        else if (state === "menu" || state === "game-over" || state === "victory") this.stopMusic();
      }),
    );
  }

  getMusicVolume(): number {
    return this.musicVolume;
  }

  setMusicVolume(volume: number): void {
    if (!Number.isFinite(volume)) throw new RangeError("O volume da música deve ser um número finito.");
    this.musicVolume = Math.min(1, Math.max(0, volume));
    if (this.music) this.music.volume = this.musicVolume;
    try {
      this.storage?.setItem(MUSIC_VOLUME_KEY, String(this.musicVolume));
    } catch (error) {
      console.error("Não foi possível salvar o volume da música.", error);
    }
    this.events.emit("audio:music-volume-changed", { volume: this.musicVolume });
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
    this.stopMusic();
    void this.context?.close?.();
  }

  private loadMusicVolume(): number {
    try {
      const saved = this.storage?.getItem(MUSIC_VOLUME_KEY);
      if (saved === null || saved === undefined) return DEFAULT_MUSIC_VOLUME;
      const volume = Number(saved);
      return Number.isFinite(volume) && volume >= 0 && volume <= 1
        ? volume
        : DEFAULT_MUSIC_VOLUME;
    } catch (error) {
      console.error("Não foi possível carregar o volume da música.", error);
      return DEFAULT_MUSIC_VOLUME;
    }
  }

  private playMusic(): void {
    if (!this.music || !this.music.paused) return;
    void this.music.play().catch(error => {
      console.error("Não foi possível iniciar a música do jogo.", error);
    });
  }

  private stopMusic(): void {
    if (!this.music) return;
    this.music.pause();
    this.music.currentTime = 0;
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
