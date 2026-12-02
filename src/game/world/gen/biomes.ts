import { Biome } from '../Biome';
import { WaterType, type World } from '../World';

/** Derives `world.biome` from elevation, temperature, moisture and water (Whittaker-style table). */
export function classifyBiomes(world: World): void {
  const { elevation, temperature, moisture, water, waterDepth, biome, coastDistance, seaLevel } = world;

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

    const e = (elevation[i] - seaLevel) / (1 - seaLevel);
    const t = temperature[i];
    const m = moisture[i];

    let b: Biome;
    if (t < 0.03) b = Biome.Snow;
    else if (e > 0.55) b = t < 0.3 ? Biome.Snow : Biome.Rock;
    else if (coastDistance[i] <= 2 && e < 0.035 && t > 0.2) b = Biome.Beach;
    else if (t < 0.18) b = m < 0.45 ? Biome.Tundra : Biome.Taiga;
    else if (e < 0.07 && m > 0.8) b = Biome.Swamp;
    else if (t < 0.62) {
      if (m < 0.2) b = Biome.Shrubland;
      else if (m < 0.5) b = Biome.Grassland;
      else b = Biome.TemperateForest;
    } else {
      if (m < 0.25) b = Biome.Desert;
      else if (m < 0.5) b = Biome.Savanna;
      else b = Biome.Rainforest;
    }
    biome[i] = b;
  }
}
