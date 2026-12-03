import { generateWorld } from '@game/world/gen/generateWorld';
import { LocalTerrain } from '@game/world/local/LocalTerrain';
import { LOCAL_SCALE } from '@game/world/local/scale';
import type { VillageLayout } from '@game/world/local/village';
import { Lemonade } from '@game/play/Lemonade';
import { type Ground, Town, surveyGround } from '@game/play/Town';

/** A village to play in, without the world around it. Plain data, so it can be handed to another thread. */
export interface Village {
  seed: string;
  layout: VillageLayout;
  ground: Ground;
}

/** The first village of the world of `seed` that has a home, a well and a market; null if there is none. Makes the whole world: slow. */
export function villageOf(seed: string): Village | null {
  const { world } = generateWorld(seed);
  const local = new LocalTerrain(world);
  for (const site of world.villages) {
    const layout = local.villageAt(Math.floor(site.x * LOCAL_SCALE), Math.floor(site.y * LOCAL_SCALE));
    // The game needs a home for the player, a well (the only water) and a market (the only shop) on the square.
    if (layout?.home && layout.well && layout.market) return { seed, layout, ground: surveyGround(local, layout) };
  }
  return null;
}

export function newGame(village: Village): Lemonade {
  const { layout, ground, seed } = village;
  if (!layout.home) throw new Error('A village to play in has a home.');
  return new Lemonade(new Town(layout, layout.home, ground), seed);
}

/** A maker of new games in the village of `seed`; null if its world has none to play in. */
export function newGameFor(seed: string): (() => Lemonade) | null {
  const village = villageOf(seed);
  return village ? () => newGame(village) : null;
}
