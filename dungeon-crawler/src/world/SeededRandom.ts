/** RNG determinístico (mulberry32). Mesma seed produz a mesma sequência. */
export class SeededRandom {
  private state: number;

  constructor(seed: number) {
    this.state = seed >>> 0;
  }

  next(): number {
    this.state = (this.state + 0x6d2b79f5) >>> 0;
    let value = this.state;
    value = Math.imul(value ^ (value >>> 15), value | 1);
    value ^= value + Math.imul(value ^ (value >>> 7), value | 61);
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296;
  }

  /** Inteiro em [min, max], inclusive. */
  int(min: number, max: number): number {
    if (max <= min) return Math.floor(min);
    return Math.floor(this.next() * (max - min + 1)) + Math.floor(min);
  }

  chance(probability: number): boolean {
    return this.next() < probability;
  }

  pick<T>(items: readonly T[]): T {
    if (items.length === 0) throw new Error("SeededRandom.pick recebeu uma lista vazia.");
    return items[this.int(0, items.length - 1)];
  }
}

/** Converte qualquer número em uma seed de 32 bits estável. */
export function normalizeSeed(seed: number): number {
  if (!Number.isFinite(seed)) return 0;
  return Math.trunc(seed) >>> 0;
}
