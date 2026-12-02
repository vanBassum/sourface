const SEED_PARAM = 'seed';

/** Seed from `?seed=...` in the URL, if present. */
export function readSeedFromUrl(): string | null {
  const s = new URLSearchParams(window.location.search).get(SEED_PARAM);
  return s && s.trim() ? s.trim() : null;
}

/** Puts the seed in the URL (without reloading), so a world can be shared or reloaded. */
export function writeSeedToUrl(seed: string): void {
  const url = new URL(window.location.href);
  url.searchParams.set(SEED_PARAM, seed);
  window.history.replaceState(null, '', url);
}

/** Short random seed, e.g. "k3f9qz". */
export function randomSeed(): string {
  const bytes = new Uint8Array(4);
  crypto.getRandomValues(bytes);
  let n = 0;
  for (const b of bytes) n = n * 256 + b;
  return n.toString(36).padStart(6, '0').slice(-6);
}

/** Optional integer query parameter, e.g. `?size=1024`. */
export function readIntParam(name: string, min: number, max: number): number | null {
  const s = new URLSearchParams(window.location.search).get(name);
  if (!s) return null;
  const v = Number.parseInt(s, 10);
  return Number.isFinite(v) ? Math.min(max, Math.max(min, v)) : null;
}

/** Optional start view `?cam=x,y,zoom` (world tile coordinates, CSS pixels per world tile). */
export function readCameraFromUrl(): { x: number; y: number; zoom: number } | null {
  const s = new URLSearchParams(window.location.search).get('cam');
  if (!s) return null;
  const [x, y, zoom] = s.split(',').map(Number);
  return [x, y, zoom].every(Number.isFinite) ? { x, y, zoom } : null;
}
