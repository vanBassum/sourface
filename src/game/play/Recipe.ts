import { type Rng, clamp } from '@engine';
import { RECIPE, TASTE } from './balance';

/** Ingredients for one small jug; the big jug takes twice as much of each. */
export interface Recipe {
  lemons: number;
  sugar: number;
  water: number;
}

/** What a lemonade tastes like: the share of each ingredient in it, 0..1, together 1. */
export interface Taste {
  sour: number;
  sweet: number;
  light: number;
}

export type Flavour = keyof Taste;
export const FLAVOURS: readonly Flavour[] = ['sour', 'sweet', 'light'];

export type PresetId = keyof typeof RECIPE.presets;

export const sameRecipe = (a: Recipe, b: Recipe): boolean => a.lemons === b.lemons && a.sugar === b.sugar && a.water === b.water;

/** The taste of a recipe: a bucket of water weighs as much as two lemons or two bags of sugar. */
export function tasteOf(r: Recipe): Taste {
  const sour = r.lemons * TASTE.weight.lemons;
  const sweet = r.sugar * TASTE.weight.sugar;
  const light = r.water * TASTE.weight.water;
  const total = Math.max(1e-6, sour + sweet + light);
  return { sour: sour / total, sweet: sweet / total, light: light / total };
}

/** How well a cup suits someone's taste: 1 = exactly how they like it, 0 = far off. */
export function match(cup: Taste, liked: Taste): number {
  // Half the summed differences: how much of the cup is "wrong", 0..1.
  const off = (Math.abs(cup.sour - liked.sour) + Math.abs(cup.sweet - liked.sweet) + Math.abs(cup.light - liked.light)) / 2;
  return clamp(1 - off / TASTE.tolerance, 0, 1);
}

/** What someone would say is wrong with a cup: the flavour there is most too much of, or null if it is about right. */
export function complaint(cup: Taste, liked: Taste): Flavour | null {
  let worst: Flavour | null = null;
  let most: number = TASTE.noticed;
  for (const f of FLAVOURS) {
    const excess = cup[f] - liked[f];
    if (excess > most) {
      most = excess;
      worst = f;
    }
  }
  return worst;
}

function normalized(sour: number, sweet: number, light: number): Taste {
  const s = Math.max(0.03, sour);
  const w = Math.max(0.03, sweet);
  const l = Math.max(0.1, light);
  const total = s + w + l;
  return { sour: s / total, sweet: w / total, light: l / total };
}

/** What a village likes on average: every village has its own taste, the player has to find out what it is. */
export function villageTaste(rng: Rng): Taste {
  const sour = rng.range(TASTE.village.sour[0], TASTE.village.sour[1]);
  const sweet = rng.range(TASTE.village.sweet[0], TASTE.village.sweet[1]);
  return normalized(sour, sweet, 1 - sour - sweet);
}

/** One villager's taste: close to their village's, with a personal twist. */
export function personalTaste(village: Taste, rng: Rng): Taste {
  const n = TASTE.personal;
  return normalized(village.sour + rng.range(-n, n), village.sweet + rng.range(-n, n), village.light + rng.range(-n, n));
}
