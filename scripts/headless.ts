import { generateWorld } from '@game/world/gen/generateWorld';
import { LocalTerrain } from '@game/world/local/LocalTerrain';
import { LOCAL_SCALE } from '@game/world/local/scale';
import { Lemonade } from '@game/play/Lemonade';
import { Town } from '@game/play/Town';

/** A maker of new games in the first village of `seed` that has a home, a well and a market; null if there is none. */
export function newGameFor(seed: string): (() => Lemonade) | null {
  const { world } = generateWorld(seed);
  const local = new LocalTerrain(world);
  for (const site of world.villages) {
    const layout = local.villageAt(Math.floor(site.x * LOCAL_SCALE), Math.floor(site.y * LOCAL_SCALE));
    if (!layout?.home || !layout.well || !layout.market) continue;
    const home = layout.home;
    return () => new Lemonade(new Town(local, layout, home), seed);
  }
  return null;
}
