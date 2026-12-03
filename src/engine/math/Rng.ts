/** FNV-1a 32-bit hash of a string. Used to turn text seeds into numbers. */
export function hashString(str: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/** Stateless 32-bit hash of up to three integers. Same input always gives the same output. */
export function hashInts(a: number, b: number, c = 0): number {
  let h = 0x9e3779b9 ^ Math.imul(a | 0, 0x27d4eb2d) ^ Math.imul(b | 0, 0x165667b1) ^ Math.imul(c | 0, 0x61c88647);
  h = Math.imul(h ^ (h >>> 15), 0x85ebca6b);
  h = Math.imul(h ^ (h >>> 13), 0xc2b2ae35);
  return (h ^ (h >>> 16)) >>> 0;
}

/** Stateless hash of integers mapped to [0, 1). Handy for per-tile variation. */
export function hash01(a: number, b: number, c = 0): number {
  return hashInts(a, b, c) / 4294967296;
}

/** Seeded pseudo-random generator (mulberry32). */
export class Rng {
  readonly seed: number;
  private state: number;

  constructor(seed: number | string) {
    this.seed = typeof seed === 'string' ? hashString(seed) : seed >>> 0;
    this.state = this.seed;
  }

  /** Uniform float in [0, 1). */
  next(): number {
    let t = (this.state = (this.state + 0x6d2b79f5) >>> 0);
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }

  /** Where the stream is now, to continue it later with `restoreState` (saved games). */
  saveState(): number {
    return this.state;
  }

  restoreState(state: number): void {
    this.state = state >>> 0;
  }

  range(min: number, max: number): number {
    return min + (max - min) * this.next();
  }

  /** Integer in [min, maxExclusive). */
  int(min: number, maxExclusive: number): number {
    return min + Math.floor(this.next() * (maxExclusive - min));
  }

  /**
   * Independent child stream derived from the original seed and a label.
   * Same label gives the same stream, no matter how often the parent was used,
   * so adding a generation step never changes the output of the others.
   */
  fork(label: string): Rng {
    return new Rng(hashInts(this.seed, hashString(label)));
  }
}
