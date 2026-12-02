import { Rng, SimplexNoise2D, fbm, ridged, smoothstep } from '@engine';
import type { World } from '../World';
import type { WorldGenConfig } from './config';

/** Fills `world.elevation`: warped continents, ridged mountain ranges, ocean at the edges. */
export function generateElevation(world: World, cfg: WorldGenConfig, rng: Rng): void {
  const { width: W, height: H } = world;
  const scale = Math.max(W, H);
  const continent = new SimplexNoise2D(rng.fork('continent'));
  const warpX = new SimplexNoise2D(rng.fork('warpX'));
  const warpY = new SimplexNoise2D(rng.fork('warpY'));
  const mountains = new SimplexNoise2D(rng.fork('mountains'));
  const mountainMask = new SimplexNoise2D(rng.fork('mountainMask'));

  const raw = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = x / scale;
      const ny = y / scale;
      const wx = nx + cfg.warpStrength * fbm(warpX, nx, ny, { octaves: 3, frequency: 1.6 });
      const wy = ny + cfg.warpStrength * fbm(warpY, nx, ny, { octaves: 3, frequency: 1.6 });

      let h = fbm(continent, wx, wy, { octaves: 7, frequency: cfg.continentFrequency }) * 0.5 + 0.5;

      // Mountain ranges only in some regions, and only where there is land-ish height.
      const mask = smoothstep(0.5, 0.72, fbm(mountainMask, wx, wy, { octaves: 3, frequency: 1.6 }) * 0.5 + 0.5);
      const landish = smoothstep(0.45, 0.6, h);
      h += ridged(mountains, wx, wy, { octaves: 5, frequency: 5 }) * mask * landish * cfg.mountainAmount;

      // Push the map border under water so the world is surrounded by sea.
      const dx = (2 * x) / (W - 1) - 1;
      const dy = (2 * y) / (H - 1) - 1;
      const d = 0.5 * Math.max(Math.abs(dx), Math.abs(dy)) + 0.5 * Math.hypot(dx, dy) * Math.SQRT1_2;
      h -= smoothstep(0.62, 1.0, d) * cfg.edgeFalloff;

      raw[y * W + x] = h;
    }
  }

  remapToSeaLevel(raw, world.elevation, cfg);
}

/**
 * Remaps raw heights so exactly `oceanFraction` of tiles lands below `seaLevel`.
 * Keeps the land/sea ratio stable across seeds.
 */
function remapToSeaLevel(raw: Float32Array, out: Float32Array, cfg: WorldGenConfig): void {
  const sorted = Float32Array.from(raw).sort();
  const n = sorted.length;
  const min = sorted[0];
  const max = sorted[n - 1];
  const q = sorted[Math.min(n - 1, Math.floor(cfg.oceanFraction * n))];
  const sea = cfg.seaLevel;
  for (let i = 0; i < n; i++) {
    const v = raw[i];
    if (v < q) {
      out[i] = (sea * (v - min)) / Math.max(1e-9, q - min);
    } else {
      out[i] = sea + (1 - sea) * Math.pow((v - q) / Math.max(1e-9, max - q), cfg.landExponent);
    }
  }
}
