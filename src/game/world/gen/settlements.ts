import { type Rng, hash01 } from '@engine';
import { Biome } from '../Biome';
import { type VillageSite, WaterType, type World } from '../World';

/** A village needs dry, fairly flat land this many world tiles around its centre. */
const CLEAR_RADIUS = 3;
/** Villages per 512×512 world tiles. */
const DENSITY = 8;

/** How pleasant a biome is to live in (missing = no villages). */
const BIOME_SCORE: Partial<Record<Biome, number>> = {
  [Biome.Grassland]: 1,
  [Biome.TemperateForest]: 0.8,
  [Biome.Shrubland]: 0.45,
  [Biome.Savanna]: 0.45,
  [Biome.Taiga]: 0.35,
};

const NAME_START = [
  'Apple', 'Oak', 'Mill', 'Honey', 'Clover', 'Willow', 'Brook', 'Maple', 'Thistle', 'Lemon', 'Barley', 'Fern', 'Moss', 'Plum',
  'Butter', 'Hazel', 'Sunny', 'Amber', 'Pebble', 'Robin', 'Bramble', 'Juniper', 'Daisy', 'Cider',
];
const NAME_END = ['brook', 'field', 'ton', 'wick', 'stead', 'hollow', 'dale', 'ford', 'bury', 'mere', 'wood', 'vale', 'haven', 'combe'];

/**
 * Picks village sites: flat, dry, temperate land, preferably near water, well apart from each other.
 * Returns the best site first.
 */
export function placeVillages(world: World, rng: Rng): VillageSite[] {
  const { width: W, height: H, water, biome, elevation, coastDistance } = world;
  const R = CLEAR_RADIUS;
  const border = R + 5;
  const candidates: { x: number; y: number; score: number }[] = [];

  for (let y = border; y < H - border; y += 2) {
    for (let x = border; x < W - border; x += 2) {
      const base = BIOME_SCORE[biome[y * W + x] as Biome];
      if (base === undefined) continue;

      let ok = true;
      let lo = Infinity;
      let hi = -Infinity;
      for (let dy = -R; dy <= R && ok; dy++) {
        for (let dx = -R; dx <= R; dx++) {
          const i = (y + dy) * W + x + dx;
          if (water[i] !== WaterType.None || BIOME_SCORE[biome[i] as Biome] === undefined) {
            ok = false;
            break;
          }
          const e = elevation[i];
          if (e < lo) lo = e;
          if (e > hi) hi = e;
        }
      }
      if (!ok || hi - lo > 0.05) continue;

      // Water close by (but not underfoot) makes a site attractive.
      let nearWater = false;
      for (let k = 0; k < 16 && !nearWater; k++) {
        const a = (k / 16) * Math.PI * 2;
        for (const r of [R + 2, R + 5]) {
          const i = Math.round(y + Math.sin(a) * r) * W + Math.round(x + Math.cos(a) * r);
          if (water[i] !== WaterType.None) nearWater = true;
        }
      }
      const score = base + (nearWater ? 0.5 : 0) + (coastDistance[y * W + x] <= 14 ? 0.15 : 0) - (hi - lo) * 6 + hash01(x, y, 909) * 0.3;
      candidates.push({ x, y, score });
    }
  }

  candidates.sort((a, b) => b.score - a.score);
  const target = Math.min(24, Math.max(1, Math.round(((W * H) / (512 * 512)) * DENSITY)));
  const minDistance = Math.max(24, Math.min(W, H) / 9);
  const sites: VillageSite[] = [];
  const used = new Set<string>();
  for (const c of candidates) {
    if (sites.length >= target) break;
    if (sites.some((s) => Math.hypot(s.x - c.x - 0.5, s.y - c.y - 0.5) < minDistance)) continue;
    let name = '';
    for (let tries = 0; tries < 20 && (name === '' || used.has(name)); tries++) {
      name = NAME_START[rng.int(0, NAME_START.length)] + NAME_END[rng.int(0, NAME_END.length)];
    }
    used.add(name);
    sites.push({ x: c.x + 0.5, y: c.y + 0.5, name });
  }
  return sites;
}
