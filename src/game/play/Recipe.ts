import { type Rng, clamp } from '@engine';
import { RECIPE, TASTE } from './balance';

/** What goes into the jug for one batch. */
export interface Recipe {
  lemons: number;
  sugar: number;
  water: number;
}

/** A recipe the player keeps under a name. */
export interface SavedRecipe {
  name: string;
  recipe: Recipe;
}

/** What a lemonade tastes like: the share of each ingredient in it, 0..1, together 1. */
export interface Taste {
  sour: number;
  sweet: number;
  light: number;
}

export type Flavour = keyof Taste;
export const FLAVOURS: readonly Flavour[] = ['sour', 'sweet', 'light'];

export const sameRecipe = (a: Recipe, b: Recipe): boolean => a.lemons === b.lemons && a.sugar === b.sugar && a.water === b.water;

/** The taste of a recipe: each ingredient's share of the drink. */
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

/** What a customer thinks of a cup, after Roller Coaster Tycoon's guest thoughts: what they would change, or that it is just right. */
export type Remark = 'perfect' | 'lessSour' | 'moreSour' | 'lessSweet' | 'moreSweet' | 'lessLight' | 'moreLight';
export const REMARKS: readonly Remark[] = ['perfect', 'moreSour', 'lessSour', 'moreSweet', 'lessSweet', 'moreLight', 'lessLight'];
const REMARK_FOR: Record<Flavour, [over: Remark, under: Remark]> = {
  sour: ['lessSour', 'moreSour'],
  sweet: ['lessSweet', 'moreSweet'],
  light: ['lessLight', 'moreLight'],
};

/** A cup close enough to someone's taste is just right; otherwise they name what is furthest off. */
export function remarkOn(cup: Taste, liked: Taste): Remark {
  if (match(cup, liked) >= TASTE.perfect) return 'perfect';
  const worst = FLAVOURS.reduce((a, b) => (Math.abs(cup[b] - liked[b]) > Math.abs(cup[a] - liked[a]) ? b : a));
  return REMARK_FOR[worst][cup[worst] > liked[worst] ? 0 : 1];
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

/**
 * What a village likes on average: every village has its own taste, the player has to find out what it is.
 * It is exactly the taste of some recipe that fits a jug of `jugHolds` parts, so a village can be pleased (and tip)
 * without a bigger jug.
 */
export function villageTaste(rng: Rng, jugHolds: number): Taste {
  const sour = rng.range(TASTE.village.sour[0], TASTE.village.sour[1]);
  const sweet = rng.range(TASTE.village.sweet[0], TASTE.village.sweet[1]);
  return closestTaste(normalized(sour, sweet, 1 - sour - sweet), jugHolds);
}

/**
 * The taste nearest to `wanted` that a recipe fitting a jug of `jugHolds` parts makes. Only recipes with some of
 * everything: a villager always likes a bit of each (see `normalized`), so a village liking none of something could
 * never be pleased.
 */
function closestTaste(wanted: Taste, jugHolds: number): Taste {
  let best = tasteOf({ lemons: 1, sugar: 1, water: 1 });
  let bestOff = Infinity;
  for (let lemons = 1; lemons <= jugHolds; lemons++) {
    for (let sugar = 1; sugar <= jugHolds; sugar++) {
      for (let water = 1; water <= jugHolds; water++) {
        const recipe = { lemons, sugar, water };
        if (spaceOf(recipe) > jugHolds) break;
        const taste = tasteOf(recipe);
        const off = FLAVOURS.reduce((sum, f) => sum + Math.abs(taste[f] - wanted[f]), 0);
        if (off < bestOff) {
          best = taste;
          bestOff = off;
        }
      }
    }
  }
  return best;
}

/** One villager's taste: close to their village's, with a personal twist. */
export function personalTaste(village: Taste, rng: Rng): Taste {
  const n = TASTE.personal;
  return normalized(village.sour + rng.range(-n, n), village.sweet + rng.range(-n, n), village.light + rng.range(-n, n));
}

/** A flavour as the player sees it: its share of the drink in percent (3 lemons of 4 parts is 75% sour). */
export function score(taste: Taste, f: Flavour): number {
  return clamp(taste[f] * 100, 0, 100);
}

/** Part of the price an average spender tips for a cup that matches their taste this much. */
export function tipShare(m: number): number {
  return m > TASTE.tipFrom ? (TASTE.tipMax * (m - TASTE.tipFrom)) / (1 - TASTE.tipFrom) : 0;
}

/** What customers told the kid about their taste: the more customers, the clearer the village's taste. */
export class TasteNotes {
  /** Customers heard. */
  n = 0;
  /** Sums of what was heard, and of its squares; change them through `hear` only (or when loading a game). */
  readonly sum: Taste = { sour: 0, sweet: 0, light: 0 };
  readonly sumSq: Taste = { sour: 0, sweet: 0, light: 0 };

  hear(t: Taste): void {
    this.n++;
    for (const f of FLAVOURS) {
      this.sum[f] += t[f];
      this.sumSq[f] += t[f] * t[f];
    }
  }

  /** Whether enough customers were heard to show `f` (see `TASTE.reveal`). */
  knows(f: Flavour): boolean {
    return this.n >= TASTE.reveal[f];
  }

  /** The average taste heard, or null until every flavour shows. */
  mean(): Taste | null {
    if (!FLAVOURS.every((f) => this.knows(f))) return null;
    return { sour: this.sum.sour / this.n, sweet: this.sum.sweet / this.n, light: this.sum.light / this.n };
  }

  /**
   * What the village seems to like for one flavour, in percent (see `score`): the average heard (`best`) and a range around it.
   * The range is at least as wide as a cup may be off in this flavour and still earn the average customer a tip (see
   * `match` and `tipShare`), wider when people differ a lot or only a few answers were heard. Null until enough customers
   * were heard to show this flavour.
   */
  range(f: Flavour): { lo: number; best: number; hi: number } | null {
    if (!this.knows(f)) return null;
    const toScale = 100;
    const mean = this.sum[f] / this.n;
    const spread = Math.sqrt(Math.max(0, this.sumSq[f] / this.n - mean * mean)) * toScale;
    const tipWidth = TASTE.tolerance * (1 - TASTE.tipFrom) * toScale;
    const half = Math.max(tipWidth, spread + TASTE.guess / Math.sqrt(this.n));
    const best = clamp(mean * toScale, 0, 100);
    return { lo: clamp(best - half, 0, 100), best, hi: clamp(best + half, 0, 100) };
  }
}

/** Cups of lemonade one batch of `r` makes: lemons and water make the volume, sugar only sweetens. */
export function cupsOf(r: Recipe): number {
  return r.lemons * RECIPE.cupsFrom.lemons + r.sugar * RECIPE.cupsFrom.sugar + r.water * RECIPE.cupsFrom.water;
}

/** Parts of the jug a batch of `r` takes. */
export function spaceOf(r: Recipe): number {
  return r.lemons * RECIPE.space.lemons + r.sugar * RECIPE.space.sugar + r.water * RECIPE.space.water;
}

/** The most of `item` that fits in a jug of `holds` parts next to the rest of `r`. */
export function mostOf(r: Recipe, item: keyof Recipe, holds: number): number {
  const rest = spaceOf(r) - r[item] * RECIPE.space[item];
  return Math.max(RECIPE.min[item], Math.floor((holds - rest) / RECIPE.space[item]));
}

/** `r` made to fit a jug of `holds` parts: whole numbers, at least the minimum, and taken down from the top if too much. */
export function fitRecipe(r: Recipe, holds: number): Recipe {
  const out: Recipe = { lemons: 0, sugar: 0, water: 0 };
  for (const item of ['lemons', 'sugar', 'water'] as const) out[item] = Math.max(RECIPE.min[item], Math.round(r[item]));
  // Too much: take away whatever there is most of, until it fits.
  while (spaceOf(out) > holds) {
    const item = (['water', 'sugar', 'lemons'] as const).reduce((a, b) => (out[a] - RECIPE.min[a] >= out[b] - RECIPE.min[b] ? a : b));
    if (out[item] <= RECIPE.min[item]) break;
    out[item]--;
  }
  return out;
}
