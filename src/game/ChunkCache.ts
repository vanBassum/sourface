/** Hard cap per call, in case the clock is coarse or frozen (e.g. throttled or headless tabs). */
const MAX_BUILDS_PER_CALL = 8;

interface Entry<T> {
  value: T;
  lastUsed: number;
}

/**
 * Builds chunks on demand within a per-frame time budget (nearest to the focus first)
 * and evicts the least recently used ones beyond `capacity`.
 */
export class ChunkCache<T extends { dispose(): void }> {
  private readonly entries = new Map<number, Entry<T>>();
  private readonly build: (cx: number, cy: number) => T;
  private readonly capacity: number;
  private frame = 0;

  constructor(build: (cx: number, cy: number) => T, capacity: number) {
    this.build = build;
    this.capacity = capacity;
  }

  get size(): number {
    return this.entries.size;
  }

  /**
   * Returns the ready chunks in the inclusive range [x0..x1] × [y0..y1] (only those `wanted` says yes to, if given)
   * and builds missing ones, closest to (fx, fy) first, until `budgetMs` is spent (at least one, at most
   * MAX_BUILDS_PER_CALL). `pending` receives how many were still missing afterwards.
   */
  request(
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    fx: number,
    fy: number,
    budgetMs: number,
    wanted?: (cx: number, cy: number) => boolean,
  ): { ready: T[]; pending: number } {
    this.frame++;
    const ready: T[] = [];
    const missing: [number, number, number][] = [];
    for (let cy = y0; cy <= y1; cy++) {
      for (let cx = x0; cx <= x1; cx++) {
        if (wanted && !wanted(cx, cy)) continue;
        const e = this.entries.get(key(cx, cy));
        if (e) {
          e.lastUsed = this.frame;
          ready.push(e.value);
        } else {
          missing.push([cx, cy, (cx + 0.5 - fx) ** 2 + (cy + 0.5 - fy) ** 2]);
        }
      }
    }

    missing.sort((a, b) => a[2] - b[2]);
    const t0 = performance.now();
    let built = 0;
    for (const [cx, cy] of missing) {
      if (built >= MAX_BUILDS_PER_CALL || (built > 0 && performance.now() - t0 >= budgetMs)) break;
      const value = this.build(cx, cy);
      this.entries.set(key(cx, cy), { value, lastUsed: this.frame });
      ready.push(value);
      built++;
    }

    this.evict();
    return { ready, pending: missing.length - built };
  }

  clear(): void {
    for (const e of this.entries.values()) e.value.dispose();
    this.entries.clear();
  }

  private evict(): void {
    if (this.entries.size <= this.capacity) return;
    const old = [...this.entries].filter(([, e]) => e.lastUsed < this.frame).sort((a, b) => a[1].lastUsed - b[1].lastUsed);
    const target = Math.floor(this.capacity * 0.8);
    for (const [k, e] of old) {
      if (this.entries.size <= target) break;
      e.value.dispose();
      this.entries.delete(k);
    }
  }
}

function key(cx: number, cy: number): number {
  return cy * 65536 + cx;
}
