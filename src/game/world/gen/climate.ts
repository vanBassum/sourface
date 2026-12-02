import { Rng, SimplexNoise2D, clamp01, fbm } from '@engine';
import type { World } from '../World';
import type { WorldGenConfig } from './config';
import { rankNormalize } from './fields';

/** Fills `world.temperature`: cold north, warm south, noisy regions, colder with altitude. */
export function generateTemperature(world: World, cfg: WorldGenConfig, rng: Rng): void {
  const { width: W, height: H, elevation, temperature, seaLevel } = world;
  const scale = Math.max(W, H);
  const noise = new SimplexNoise2D(rng.fork('temperature'));

  for (let y = 0; y < H; y++) {
    const lat = y / (H - 1);
    for (let x = 0; x < W; x++) {
      const n = fbm(noise, x / scale, y / scale, { octaves: 4, frequency: 2.5 }) * 0.5 + 0.5;
      temperature[y * W + x] = cfg.latitudeWeight * lat + (1 - cfg.latitudeWeight) * n;
    }
  }

  // Spread land temperatures evenly over 0..1 so every climate zone shows up, then apply altitude.
  rankNormalize(temperature, (i) => world.isLand(i));
  for (let i = 0; i < temperature.length; i++) {
    const altitude = Math.max(0, elevation[i] - seaLevel) / (1 - seaLevel);
    temperature[i] = clamp01(temperature[i] - altitude * cfg.lapseRate);
  }
}

/** Fills `world.moisture` from noise plus proximity to the sea. Fresh water is added later. */
export function generateBaseMoisture(world: World, cfg: WorldGenConfig, rng: Rng): void {
  const { width: W, height: H, moisture, coastDistance } = world;
  const scale = Math.max(W, H);
  const noise = new SimplexNoise2D(rng.fork('moisture'));

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      moisture[y * W + x] = fbm(noise, x / scale, y / scale, { octaves: 5, frequency: 3 });
    }
  }

  rankNormalize(moisture, (i) => world.isLand(i));
  for (let i = 0; i < moisture.length; i++) {
    const coast = 1 - Math.min(1, coastDistance[i] / cfg.coastMoistureRange);
    moisture[i] = clamp01(moisture[i] * 0.85 + coast * 0.2);
  }
}

/** Makes land near lakes and rivers wetter (green river banks through dry land). */
export function applyFreshwaterMoisture(world: World, cfg: WorldGenConfig, freshDistance: Uint16Array): void {
  const { moisture } = world;
  for (let i = 0; i < moisture.length; i++) {
    const near = 1 - Math.min(1, freshDistance[i] / cfg.freshwaterMoistureRange);
    moisture[i] = clamp01(moisture[i] + near * near * 0.35);
  }
}
