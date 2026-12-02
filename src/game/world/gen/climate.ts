import { Rng, SimplexNoise2D, clamp01, fbm, lerp } from '@engine';
import type { World } from '../World';
import type { WorldGenConfig } from './config';
import { rankNormalize } from './fields';

/**
 * Fills `world.temperature` (absolute, not normalized): a mild north-south gradient,
 * regional variation, and a strong drop with altitude. Snow then follows from height and climate.
 */
export function generateTemperature(world: World, cfg: WorldGenConfig, rng: Rng): void {
  const { width: W, height: H, elevation, temperature, seaLevel } = world;
  const scale = Math.max(W, H);
  const noise = new SimplexNoise2D(rng.fork('temperature'));

  for (let y = 0; y < H; y++) {
    const base = lerp(cfg.northTemperature, cfg.southTemperature, y / (H - 1));
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const regional = fbm(noise, x / scale, y / scale, { octaves: 3, frequency: 1.5 }) * cfg.temperatureNoise;
      const altitude = Math.max(0, elevation[i] - seaLevel) / (1 - seaLevel);
      temperature[i] = clamp01(base + regional - altitude * cfg.lapseRate);
    }
  }
}

/** Fills `world.moisture` from large-scale noise plus proximity to the sea. Fresh water is added later. */
export function generateBaseMoisture(world: World, cfg: WorldGenConfig, rng: Rng): void {
  const { width: W, height: H, moisture, coastDistance } = world;
  const scale = Math.max(W, H);
  const noise = new SimplexNoise2D(rng.fork('moisture'));

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      moisture[y * W + x] = fbm(noise, x / scale, y / scale, { octaves: 4, frequency: cfg.moistureFrequency, gain: 0.45 });
    }
  }

  // Spread over 0..1 so dry and wet regions both occur, then add sea influence.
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
