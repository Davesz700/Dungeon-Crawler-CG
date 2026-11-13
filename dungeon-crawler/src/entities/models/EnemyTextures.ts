import { NoColorSpace, RepeatWrapping, SRGBColorSpace, type ColorSpace, type Texture, TextureLoader } from "three";

export type EnemyTextureId = "zombieSkin" | "zombieCloth" | "slimeGel";

/** Imagens em public/textures/enemies/, geradas por scripts/textures/generate-enemy-textures.mjs. */
const FILES: Readonly<Record<EnemyTextureId, string>> = {
  zombieSkin: "zombie-skin.png",
  zombieCloth: "zombie-cloth.png",
  slimeGel: "slime-gel.png",
};
const UV_CHECKER = "uv-checker.png";
const ANISOTROPY = 4; // o renderer limita ao máximo suportado pela GPU

/** O que os modelos consultam. null = sem textura (ex.: testes em Node, sem DOM). */
export interface EnemyTextures {
  /** Modo de inspeção UV ativo: os modelos usam o xadrez sem tinta. */
  readonly uvChecker: boolean;
  /** Mapa de cor (sRGB). No modo de inspeção UV, sempre o padrão xadrez. */
  color(id: EnemyTextureId): Texture | null;
  /** Mesma imagem como relevo (dados lineares); desligado no modo de inspeção UV. */
  bump(id: EnemyTextureId): Texture | null;
}

export type TextureLoadFn = (url: string) => Texture;

export interface EnemyTextureOptions {
  /** Substitui todas as texturas pelo padrão xadrez de inspeção de UV. */
  uvChecker?: boolean;
  /** Carregador injetável; null desativa texturas. Padrão: TextureLoader quando há DOM. */
  load?: TextureLoadFn | null;
}

function defaultLoader(): TextureLoadFn | null {
  if (typeof document === "undefined") return null;
  const loader = new TextureLoader();
  return (url) => loader.load(url);
}

function baseUrl(): string {
  return `${import.meta.env?.BASE_URL ?? "/"}textures/enemies/`;
}

/**
 * Biblioteca de texturas compartilhada por todos os inimigos de uma partida.
 * Cada imagem é carregada uma vez, sob demanda, e reutilizada entre inimigos e andares.
 * Os materiais de cada inimigo são descartados com ele, mas `material.dispose()`
 * não libera texturas: elas pertencem a esta biblioteca e saem só em `dispose()`.
 */
export class EnemyTextureLibrary implements EnemyTextures {
  readonly uvChecker: boolean;
  private readonly load: TextureLoadFn | null;
  private readonly cache = new Map<string, Texture>();

  constructor(options: EnemyTextureOptions = {}) {
    this.uvChecker = options.uvChecker ?? false;
    this.load = options.load === undefined ? defaultLoader() : options.load;
  }

  /** Texturas já carregadas (para testes e depuração). */
  get loadedCount(): number {
    return this.cache.size;
  }

  color(id: EnemyTextureId): Texture | null {
    return this.get(this.uvChecker ? UV_CHECKER : FILES[id], SRGBColorSpace);
  }

  bump(id: EnemyTextureId): Texture | null {
    return this.uvChecker ? null : this.get(FILES[id], NoColorSpace);
  }

  dispose(): void {
    for (const texture of this.cache.values()) texture.dispose();
    this.cache.clear();
  }

  private get(file: string, colorSpace: ColorSpace): Texture | null {
    const key = `${file}|${colorSpace}`;
    const cached = this.cache.get(key);
    if (cached) return cached;
    if (!this.load) return null;
    const texture = this.load(baseUrl() + file);
    texture.name = file;
    texture.colorSpace = colorSpace;
    texture.wrapS = RepeatWrapping;
    texture.wrapT = RepeatWrapping;
    texture.anisotropy = ANISOTROPY;
    this.cache.set(key, texture);
    return texture;
  }
}
