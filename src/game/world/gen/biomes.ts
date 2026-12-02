import { hash01 } from '@engine';
import { Biome } from '../Biome';
import { WaterType, type World } from '../World';

/** Per-tile jitter on the climate inputs; turns hard biome borders into a natural, mixed fringe. */
export const BORDER_JITTER = 0.05;

/** Derives `world.biome` from elevation, temperature, moisture and water (Whittaker-style table). */
export function classifyBiomes(world: World): void {
  const { width: W, elevation, temperature, moisture, water, waterDepth, biome, coastDistance, seaLevel } = world;

  for (let i = 0; i < biome.length; i++) {
    switch (water[i]) {
      case WaterType.Ocean:
        biome[i] = waterDepth[i] > 0.12 ? Biome.DeepOcean : Biome.Ocean;
        continue;
      case WaterType.Lake:
        biome[i] = Biome.Lake;
        continue;
      case WaterType.River:
        biome[i] = Biome.River;
        continue;
    }

    const x = i % W;
    const y = (i - x) / W;
    const e = (elevation[i] - seaLevel) / (1 - seaLevel);
    const t = temperature[i] + (hash01(x, y, 101) - 0.5) * BORDER_JITTER;
    const m = moisture[i] + (hash01(x, y, 202) - 0.5) * BORDER_JITTER;
    biome[i] = landBiome(t, m, e, coastDistance[i], hash01(x, y, 303) - 0.5);
  }
}

/**
 * Whittaker-style land biome from (already jittered) temperature `t`, moisture `m`,
 * relative land height `e` (0 at sea level, 1 at the top), distance to the ocean in world tiles,
 * and a rock-line jitter in -0.5..0.5. Shared by the world map and the local terrain.
 */
export function landBiome(t: number, m: number, e: number, coastDistance: number, rockJitter: number): Biome {
  if (t < 0.12) return Biome.Snow;
  if (e > 0.5 + rockJitter * 0.06) return Biome.Rock;
  if (coastDistance <= 2 && e < 0.03 && t > 0.3) return Biome.Beach;
  if (t < 0.24) return m < 0.5 ? Biome.Tundra : Biome.Taiga;
  if (t < 0.38) return m < 0.3 ? Biome.Tundra : m < 0.55 ? Biome.Grassland : Biome.Taiga;
  if (e < 0.06 && m > 0.82) return Biome.Swamp;
  if (t < 0.62) return m < 0.2 ? Biome.Shrubland : m < 0.5 ? Biome.Grassland : Biome.TemperateForest;
  return m < 0.25 ? Biome.Desert : m < 0.5 ? Biome.Savanna : Biome.Rainforest;
}
