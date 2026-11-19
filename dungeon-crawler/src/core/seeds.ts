const GOLDEN_GAMMA = 0x9e37_79b9;
const UINT32_RANGE = 0x1_0000_0000;

/** Normaliza qualquer entrada para uint32; entradas inválidas viram 0. */
function toUint32(value: number): number {
  if (!Number.isFinite(value)) return 0;
  return Math.trunc(value) >>> 0;
}

/** Cria a semente de uma partida. Usa crypto quando disponível. */
export function createRunSeed(): number {
  const cryptoObject = globalThis.crypto;
  if (cryptoObject && typeof cryptoObject.getRandomValues === "function") {
    const buffer = new Uint32Array(1);
    cryptoObject.getRandomValues(buffer);
    return buffer[0] >>> 0;
  }
  return Math.floor(Math.random() * UINT32_RANGE) >>> 0;
}

/**
 * Deriva a semente de um andar a partir da semente da partida e do número do andar.
 * Determinística e sem estado: mesma partida + mesmo andar → mesma dungeon.
 * Usa a mistura de bits do splitmix32.
 */
export function deriveFloorSeed(runSeed: number, floor: number): number {
  const safeFloor = Number.isSafeInteger(floor) && floor > 0 ? floor : 1;
  let state = (toUint32(runSeed) + Math.imul(safeFloor, GOLDEN_GAMMA)) >>> 0;
  state = (state + GOLDEN_GAMMA) >>> 0;
  let mixed = state;
  mixed = Math.imul(mixed ^ (mixed >>> 16), 0x21f0_aaad) >>> 0;
  mixed = Math.imul(mixed ^ (mixed >>> 15), 0x735a_2d97) >>> 0;
  return (mixed ^ (mixed >>> 15)) >>> 0;
}

/** Fluxos independentes: itens e inimigos não consomem o RNG da geometria. */
export function deriveContentSeed(floorSeed: number, content: "items" | "enemies"): number {
  return deriveFloorSeed(floorSeed, content === "items" ? 1 : 2);
}
