import { smoothstep } from '@engine';
import { Biome } from '../Biome';

/**
 * Objects that can stand on a local tile (trees, bushes, rocks, flowers...).
 * An object kind is an index into OBJECT_SPRITES; the names are the contract with src/assets/sprites.json.
 */
export const OBJECT_SPRITES: readonly string[] = [
  'oak_0', 'oak_1', 'oak_2',
  'jungle_0', 'jungle_1',
  'pine_0', 'pine_1', 'pine_2',
  'pine_snow_0', 'pine_snow_1',
  'palm_0', 'palm_1',
  'acacia_0', 'acacia_1',
  'dead_0', 'dead_1',
  'cactus_0', 'cactus_1',
  'bush_0', 'bush_1', 'bush_berry',
  'bush_dry_0', 'bush_dry_1',
  'rock_0', 'rock_1', 'boulder', 'rock_snow', 'rock_sand',
  'flowers_yellow', 'flowers_pink', 'flowers_white', 'flowers_purple',
  'grass_0', 'grass_1', 'grass_dry',
  'reeds_0', 'reeds_1',
  'mushrooms',
  // Village (placed by village.ts, never by the flora rules).
  'house_0', 'house_1', 'house_2', 'house_3', 'house_4', 'house_5',
  'well', 'stall_0', 'stall_1', 'lamp', 'barrel', 'crate', 'bench',
  'crop_0', 'crop_1', 'crop_2', 'lemon_tree',
  // The player's home plot.
  'lemon_tree_bare', 'lemonade_stand',
  // Plots, fields, ponds and decoration (village.ts).
  'apple_tree', 'pear_tree', 'young_tree', 'blossom_tree',
  'wheat', 'cabbage', 'sunflowers',
  'shed', 'coop', 'woodpile', 'haystack',
  'cart', 'banner_red', 'banner_blue', 'signpost', 'planter', 'planter_purple', 'flower_pot', 'lilies',
  // More houses, greenery and props (village.ts).
  'house_6', 'cottage_0', 'cottage_1', 'cottage_2', 'workshop',
  'oak_big_0', 'oak_big_1', 'poplar', 'blossom_big', 'bush_big', 'bush_flower',
  'crate_stack', 'flowerbed_0', 'flowerbed_1', 'noticeboard', 'bunting_x', 'bunting_y',
  // Fence, wall and hedge pieces by the neighbours they join up with (see JOIN_SIDES).
  ...joinNames('fence'), ...joinNames('wall'), ...joinNames('hedge'),
  // The houses turned to face east, north and west.
  ...['house_0', 'house_1', 'house_2', 'house_3', 'house_4', 'house_5', 'house_6', 'cottage_0', 'cottage_1', 'cottage_2', 'workshop'].flatMap((h) => [`${h}_e`, `${h}_n`, `${h}_w`]),
];

/** Bits of a join mask: which neighbouring tiles a fence, wall or hedge piece runs to. */
export const JOIN_SIDES = { north: 1, east: 2, south: 4, west: 8 } as const;

/** Sprite names of a joining family: `<family>_<mask>` for every mask. */
export function joinNames(family: string): string[] {
  return Array.from({ length: 16 }, (_, mask) => `${family}_${mask}`);
}

/** Kind of a sprite by name. */
export function objectKind(name: string): number {
  const k = OBJECT_SPRITES.indexOf(name);
  if (k < 0) throw new Error(`Unknown object sprite ${name}`);
  return k;
}

/** Objects nobody can walk through. */
export const OBJECT_IS_SOLID: readonly boolean[] = OBJECT_SPRITES.map((n) =>
  /^(oak|jungle|pine|palm|acacia|dead|cactus|boulder|rock|house|cottage|workshop|well|stall|lamp|barrel|crate|bench|lemon_tree|lemonade_stand|hedge|fence|wall|apple_tree|pear_tree|young_tree|blossom|poplar|shed|coop|woodpile|haystack|cart|banner|signpost|planter|flowerbed|noticeboard|bunting)/.test(n),
);

/** Big natural objects: cleared away in and around a village. */
export const OBJECT_IS_LARGE: readonly boolean[] = OBJECT_SPRITES.map((n) => /^(oak|jungle|pine|palm|acacia|dead|cactus|boulder)/.test(n));

const kinds = (...names: string[]): number[] =>
  names.map((n) => {
    const k = OBJECT_SPRITES.indexOf(n);
    if (k < 0) throw new Error(`Unknown object sprite ${n}`);
    return k;
  });

const OAK = kinds('oak_0', 'oak_1', 'oak_2');
const JUNGLE = kinds('jungle_0', 'jungle_1');
const PINE = kinds('pine_0', 'pine_1', 'pine_2');
const PINE_SNOW = kinds('pine_snow_0', 'pine_snow_1');
const PALM = kinds('palm_0', 'palm_1');
const ACACIA = kinds('acacia_0', 'acacia_1');
const DEAD = kinds('dead_0', 'dead_1');
const CACTUS = kinds('cactus_0', 'cactus_1');
const BUSH = kinds('bush_0', 'bush_1', 'bush_0', 'bush_berry');
const DRY_BUSH = kinds('bush_dry_0', 'bush_dry_1');
const ROCK = kinds('rock_0', 'rock_1', 'rock_0', 'boulder');
const SNOW_ROCK = kinds('rock_snow', 'rock_snow', 'boulder');
const SAND_ROCK = kinds('rock_sand');
const FLOWERS = kinds('flowers_yellow', 'flowers_pink', 'flowers_white', 'flowers_purple');
const COLD_FLOWERS = kinds('flowers_white', 'flowers_purple');
const GRASS = kinds('grass_0', 'grass_1');
const DRY_GRASS = kinds('grass_dry');
const REEDS = kinds('reeds_0', 'reeds_1');
const MUSHROOMS = kinds('mushrooms');

/** How much of its tile an object covers when seen from far away (0..1); drives the overview colour. */
export const OBJECT_COVER: readonly number[] = OBJECT_SPRITES.map((n) => {
  if (/^(house|cottage|workshop)/.test(n)) return 1;
  if (/^(shed|coop)/.test(n)) return 1;
  if (/^(oak|jungle|pine|palm|acacia|lemon_tree|apple_tree|pear_tree|young_tree|blossom|poplar|stall|lemonade_stand)/.test(n)) return 0.9;
  if (/^(wheat|cabbage|sunflowers|haystack|cart)/.test(n)) return 0.6;
  if (/^(fence|wall)/.test(n)) return 0.3;
  if (/^(dead|cactus|boulder)/.test(n)) return 0.55;
  if (/^(bush|hedge|rock|well|crop|flowerbed|crate_stack)/.test(n)) return 0.5;
  if (/^(reeds|flowers)/.test(n)) return 0.35;
  return 0.18;
});

type Group = readonly number[];

interface Flora {
  /** Chance per local tile to hold an object. */
  density: number;
  /** Clustered: dense groves with clearings. Otherwise loosely patchy. */
  clustered: boolean;
  /** [group, weight] */
  mix: readonly (readonly [Group, number])[];
}

const FLORA: Partial<Record<Biome, Flora>> = {
  [Biome.TemperateForest]: { density: 0.42, clustered: true, mix: [[OAK, 70], [PINE, 6], [BUSH, 12], [GRASS, 6], [FLOWERS, 3], [MUSHROOMS, 3]] },
  [Biome.Rainforest]: { density: 0.5, clustered: true, mix: [[JUNGLE, 55], [PALM, 8], [BUSH, 22], [GRASS, 10], [FLOWERS, 5]] },
  [Biome.Taiga]: { density: 0.4, clustered: true, mix: [[PINE, 78], [DEAD, 3], [ROCK, 5], [BUSH, 6], [GRASS, 8]] },
  [Biome.Grassland]: { density: 0.09, clustered: false, mix: [[GRASS, 42], [FLOWERS, 28], [OAK, 9], [BUSH, 12], [ROCK, 9]] },
  [Biome.Shrubland]: { density: 0.12, clustered: false, mix: [[DRY_BUSH, 45], [DRY_GRASS, 25], [ROCK, 15], [DEAD, 5], [GRASS, 10]] },
  [Biome.Savanna]: { density: 0.08, clustered: false, mix: [[ACACIA, 18], [DRY_GRASS, 45], [DRY_BUSH, 25], [SAND_ROCK, 12]] },
  [Biome.Desert]: { density: 0.025, clustered: false, mix: [[CACTUS, 40], [SAND_ROCK, 35], [DRY_BUSH, 15], [DEAD, 10]] },
  [Biome.Tundra]: { density: 0.06, clustered: false, mix: [[ROCK, 40], [DRY_GRASS, 30], [DRY_BUSH, 18], [COLD_FLOWERS, 12]] },
  [Biome.Snow]: { density: 0.015, clustered: false, mix: [[SNOW_ROCK, 75], [PINE_SNOW, 25]] },
  [Biome.Rock]: { density: 0.07, clustered: false, mix: [[ROCK, 55], [SNOW_ROCK, 10], [PINE, 15], [DRY_GRASS, 20]] },
  [Biome.Swamp]: { density: 0.22, clustered: true, mix: [[REEDS, 35], [DEAD, 12], [BUSH, 20], [GRASS, 23], [OAK, 10]] },
  [Biome.Beach]: { density: 0.02, clustered: false, mix: [[SAND_ROCK, 30], [PALM, 40], [DRY_GRASS, 30]] },
};

const totalWeight = (f: Flora): number => f.mix.reduce((s, [, w]) => s + w, 0);

/**
 * Picks the object on a land tile, or -1 for none.
 * `cluster` is a smooth 0..1 noise (groves and clearings); `h1..h3` are independent per-tile hashes in [0, 1).
 */
export function pickObject(biome: Biome, temperature: number, wetEdge: boolean, cluster: number, h1: number, h2: number, h3: number): number {
  if (wetEdge && biome !== Biome.Desert && biome !== Biome.Snow && biome !== Biome.Rock && h1 < 0.2) return pick(REEDS, h3);

  const flora = FLORA[biome];
  if (!flora) return -1;
  const density = flora.density * (flora.clustered ? smoothstep(0.3, 0.62, cluster) * 1.9 : 0.4 + cluster * 1.2);
  if (h1 >= density) return -1;

  let r = h2 * totalWeight(flora);
  for (const [group, weight] of flora.mix) {
    if (r < weight) {
      // Climate tweaks: snowy pines when cold, palms only where warm.
      if (group === PINE && temperature < 0.2) return pick(PINE_SNOW, h3);
      if (group === PALM && temperature < 0.55) return pick(biome === Biome.Beach ? DRY_GRASS : BUSH, h3);
      return pick(group, h3);
    }
    r -= weight;
  }
  return -1;
}

function pick(group: Group, h: number): number {
  return group[Math.min(group.length - 1, Math.floor(h * group.length))];
}
