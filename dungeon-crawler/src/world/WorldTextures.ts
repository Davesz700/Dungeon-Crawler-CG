import { NoColorSpace, RepeatWrapping, SRGBColorSpace, type Texture, TextureLoader } from "three";

export type WorldTextureId = "floor" | "wall" | "wood";
export interface WorldTextureOptions {
  uvChecker?: boolean;
  /** null permite executar World em Node sem carregar imagens/DOM. */
  load?: ((url: string) => Texture) | null;
}

const FILES: Record<WorldTextureId, string> = {
  floor: "floor-stone", wall: "wall-stone", wood: "crate-wood",
};

/** Texturas pertencem ao World, compartilhadas entre objetos e preservadas entre andares. */
export class WorldTextureLibrary {
  readonly uvChecker: boolean;
  private readonly load: ((url: string) => Texture) | null;
  private readonly cache = new Map<string, Texture>();

  constructor(options: WorldTextureOptions = {}) {
    this.uvChecker = options.uvChecker ?? false;
    const loader = typeof document === "undefined" ? null : new TextureLoader();
    this.load = options.load === undefined ? (loader ? (url) => loader.load(url) : null) : options.load;
  }

  color(id: WorldTextureId): Texture | null {
    const root = `${import.meta.env?.BASE_URL ?? "/"}textures/`;
    const url = this.uvChecker ? `${root}enemies/uv-checker.png` : `${root}world/${FILES[id]}.png`;
    return this.get(url, false);
  }

  height(id: WorldTextureId): Texture | null {
    if (this.uvChecker) return null;
    return this.get(`${import.meta.env?.BASE_URL ?? "/"}textures/world/${FILES[id]}-height.png`, true);
  }

  dispose(): void {
    for (const texture of this.cache.values()) texture.dispose();
    this.cache.clear();
  }

  private get(url: string, data: boolean): Texture | null {
    if (!this.load) return null;
    const key = `${url}|${data}`;
    const cached = this.cache.get(key);
    if (cached) return cached;
    const texture = this.load(url);
    texture.name = url.split("/").at(-1) ?? url;
    texture.colorSpace = data ? NoColorSpace : SRGBColorSpace;
    texture.wrapS = texture.wrapT = RepeatWrapping;
    texture.anisotropy = 4;
    this.cache.set(key, texture);
    return texture;
  }
}
