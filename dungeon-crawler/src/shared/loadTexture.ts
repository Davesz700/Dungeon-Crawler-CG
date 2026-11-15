import { RepeatWrapping, SRGBColorSpace, TextureLoader, type Texture } from "three";

export function loadTexture(path: string, repeatU = 1, repeatV = 1): Texture | null {
  // Testes rodam no Node, sem navegador para carregar imagens.
  if (typeof document === "undefined") return null;
  const texture = new TextureLoader().load(`${import.meta.env?.BASE_URL ?? "/"}textures/${path}`);
  texture.colorSpace = SRGBColorSpace;
  texture.wrapS = RepeatWrapping;
  texture.wrapT = RepeatWrapping;
  texture.repeat.set(repeatU, repeatV);
  return texture;
}
