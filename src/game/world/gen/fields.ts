/** Shared grid helpers for generation steps. */

/** 8-neighbourhood offsets, orthogonal first. */
export const DX8 = [1, -1, 0, 0, 1, 1, -1, -1] as const;
export const DY8 = [0, 0, 1, -1, 1, -1, 1, -1] as const;
export const DIST8 = [1, 1, 1, 1, Math.SQRT2, Math.SQRT2, Math.SQRT2, Math.SQRT2] as const;

/**
 * Multi-source BFS distance (Chebyshev, in tiles) to the nearest tile where `isSource` is true.
 * Distances are capped at `maxDistance`.
 */
export function distanceField(
  width: number,
  height: number,
  isSource: (i: number) => boolean,
  maxDistance: number,
): Uint16Array {
  const n = width * height;
  const dist = new Uint16Array(n).fill(maxDistance);
  const queue = new Int32Array(n);
  let head = 0;
  let tail = 0;
  for (let i = 0; i < n; i++) {
    if (isSource(i)) {
      dist[i] = 0;
      queue[tail++] = i;
    }
  }
  while (head < tail) {
    const i = queue[head++];
    const d = dist[i] + 1;
    if (d >= maxDistance) continue;
    const x = i % width;
    const y = (i - x) / width;
    for (let k = 0; k < 8; k++) {
      const nx = x + DX8[k];
      const ny = y + DY8[k];
      if (nx < 0 || ny < 0 || nx >= width || ny >= height) continue;
      const j = ny * width + nx;
      if (dist[j] > d) {
        dist[j] = d;
        queue[tail++] = j;
      }
    }
  }
  return dist;
}

/**
 * Replaces values (where `mask` is true) by their rank, mapped to 0..1.
 * Gives a uniform distribution so thresholds mean "this share of the land".
 */
export function rankNormalize(values: Float32Array, mask: (i: number) => boolean): void {
  const idx: number[] = [];
  for (let i = 0; i < values.length; i++) if (mask(i)) idx.push(i);
  idx.sort((a, b) => values[a] - values[b]);
  const last = Math.max(1, idx.length - 1);
  for (let r = 0; r < idx.length; r++) values[idx[r]] = r / last;
}
