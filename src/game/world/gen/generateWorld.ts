import { Rng } from '@engine';
import { WaterType, World } from '../World';
import { DEFAULT_WORLD_GEN, type WorldGenConfig } from './config';
import { generateElevation } from './elevation';
import { applyFreshwaterMoisture, generateBaseMoisture, generateTemperature } from './climate';
import { generateHydrology, markOcean } from './hydrology';
import { classifyBiomes } from './biomes';
import { distanceField } from './fields';
import { placeVillages } from './settlements';

export interface GenerateResult {
  world: World;
  /** Milliseconds per generation step. */
  timings: Record<string, number>;
}

/**
 * Builds a world from a seed. Pure and deterministic: same seed + config = same world.
 * Each step reads earlier layers and writes its own, so steps can be swapped or added independently.
 */
export function generateWorld(seed: string, overrides: Partial<WorldGenConfig> = {}): GenerateResult {
  const cfg: WorldGenConfig = { ...DEFAULT_WORLD_GEN, ...overrides };
  const world = new World(cfg.width, cfg.height, seed, cfg.seaLevel, cfg.riverThreshold);
  const rng = new Rng(seed);
  const timings: Record<string, number> = {};
  const step = (name: string, fn: () => void): void => {
    const t0 = performance.now();
    fn();
    timings[name] = performance.now() - t0;
  };
  const { width: W, height: H } = world;

  step('elevation', () => generateElevation(world, cfg, rng.fork('elevation')));
  step('ocean', () => {
    markOcean(world);
    world.coastDistance.set(distanceField(W, H, (i) => world.water[i] === WaterType.Ocean, 1000));
  });
  step('temperature', () => generateTemperature(world, cfg, rng.fork('temperature')));
  step('moisture', () => generateBaseMoisture(world, cfg, rng.fork('moisture')));
  step('hydrology', () => generateHydrology(world, cfg));
  step('freshwater', () => {
    const isFresh = (i: number) => world.water[i] === WaterType.Lake || world.water[i] === WaterType.River;
    applyFreshwaterMoisture(world, cfg, distanceField(W, H, isFresh, cfg.freshwaterMoistureRange + 1));
  });
  step('biomes', () => classifyBiomes(world));
  step('villages', () => {
    world.villages = placeVillages(world, rng.fork('villages'));
  });

  return { world, timings };
}
