/**
 * Tuning numbers of the lemonade game, in one place so balancing does not mean hunting through the code.
 * Times are game minutes, money is cents, distances are grid cells.
 */

/** Game minutes per real second at normal speed. */
export const MINUTES_PER_SECOND = 2;
export const WAKE = 7 * 60;
export const BEDTIME = 21 * 60;
/** Villagers stop setting out after this. */
export const EVENING = 19 * 60 + 30;
/** While the village sleeps (between these times), time runs this much faster. */
export const NIGHT_FROM = 21 * 60 + 30;
export const NIGHT_UNTIL = 6 * 60 + 30;
export const NIGHT_SPEED = 24;
/** Lemons only ripen in daylight. */
export const SUN_UP = 7 * 60;
export const SUN_DOWN = 20 * 60;

/** Cells per game minute. */
export const KID_SPEED = 1.6;
export const VILLAGER_SPEED = 1.1;
export const MAX_VILLAGERS = 26;

// --- sources: nothing is unlimited ---
export const TREE_CAPACITY = 6;
/** Minutes of daylight per lemon. */
export const LEMON_MINUTES = 45;
/** Minutes before a planted tree bears fruit. */
export const SAPLING_MINUTES = 12 * 60;
/** Wells hold water in jugfuls and slowly fill up again. */
export const YARD_WELL = { capacity: 4, refillMinutes: 80 };
export const SQUARE_WELL = { capacity: 12, refillMinutes: 25 };
/** Mum puts some sugar out for free every morning and sells a bit more, then it is gone for the day. */
export const MUM = { free: 4, forSale: 6, price: 40 };
/** The market stall on the square: cheaper, but a long walk. Restocked every night. */
export const MARKET = { stock: { lemons: 24, sugar: 20 }, price: { lemons: 15, sugar: 15 } };

// --- recipe and equipment ---
export const PRICE_STEP = 10;
export const MAX_PRICE = 500;
/** What fits in a jug, in parts (see `RECIPE.space`): a bigger jug takes more, so a recipe can be tuned finer. */
export const JUGS = {
  small: { holds: 8, minutes: 10 },
  big: { holds: 16, minutes: 14 },
} as const;
/**
 * A recipe is what goes into the jug for one batch. A lemon or a bag of sugar takes one part of the jug, a bucket of
 * water two. Every lemon gives a cup of lemonade and every bucket of water two; sugar only makes it sweeter.
 * Also the recipes the player starts with (the first is brewed).
 */
export const RECIPE = {
  min: { lemons: 1, sugar: 0, water: 0 },
  space: { lemons: 1, sugar: 1, water: 2 },
  cupsFrom: { lemons: 1, sugar: 0, water: 2 },
  starters: [
    { name: 'Lemonade', recipe: { lemons: 3, sugar: 1, water: 1 } },
    { name: 'Lemon Fresh', recipe: { lemons: 2, sugar: 1, water: 2 } },
    { name: 'Sweet Lemon', recipe: { lemons: 2, sugar: 3, water: 1 } },
    { name: 'Sour Kick', recipe: { lemons: 4, sugar: 1, water: 1 } },
  ],
  /** At most this many saved recipes. */
  maxSaved: 8,
} as const;
/** How lemonade tastes, and how picky people are about it. */
export const TASTE = {
  /** What one unit of each adds to the taste (a bucket of water is a lot of water). */
  weight: { lemons: 1, sugar: 1, water: 2 },
  /** How far off a cup may be (half the summed share differences) before it is no good at all. */
  tolerance: 0.3,
  /** Too much of something by more than this share is noticed. */
  noticed: 0.05,
  /** Range of a village's average taste: share of sour and of sweet (the rest is water). */
  village: { sour: [0.3, 0.55], sweet: [0.12, 0.36] },
  /** How far one villager's taste strays from the village's, per share. */
  personal: 0.07,
  /** Share of each flavour that counts as 10 on the 0..10 scale the player sees. */
  full: { sour: 0.7, sweet: 0.5, light: 0.7 },
  /** A cup at least this much to someone's taste earns a tip... */
  tipFrom: 0.6,
  /** ...of up to this part of the price, for a perfect cup and an average spender. */
  tipMax: 0.5,
} as const;
/** Storage is a grid; nothing stacks. Cells taken by one lemon, one bag of sugar, one bucket (a jugful) of water and one cup of lemonade. */
export const ITEM_SIZE = { lemons: { w: 1, h: 1 }, sugar: { w: 1, h: 2 }, water: { w: 2, h: 2 }, cup: { w: 1, h: 1 } } as const;
/** Grid sizes in cells of the stand's ingredients. */
export const STANDS = {
  small: { grid: { w: 6, h: 4 }, sight: 7, serveMinutes: 2 },
  big: { grid: { w: 8, h: 6 }, sight: 10, serveMinutes: 1.5 },
} as const;
export const SHED_GRID = { w: 8, h: 6 };
/** The shelf at the stand where poured cups wait for customers: its own grid, apart from the ingredients. */
export const SHELF = { small: { w: 4, h: 3 }, big: { w: 6, h: 4 } } as const;
/** What the kid can carry in one go: a basket of lemons, a bucket of water, a bag of sugar, or a crate from the shops. */
export const CARRY = { lemons: 6, water: 2, sugar: 4, crate: 12 };

/** Minutes of work. */
export const WORK = { pick: 2, draw: 4, kitchen: 3, buy: 8, mum: 3, take: 1, drop: 1 };

/** Opening hours by default. */
export const OPEN_AT = 9 * 60;
export const CLOSE_AT = 18 * 60;

/** Stock the player starts with as targets, and how things are bought until the player says otherwise. */
export const STOCK = {
  goal: { lemons: 12, sugar: 6, water: 4, cup: 10 },
  maxGoal: 60,
  rule: { lemons: { auto: false, below: 4, maxPrice: 20 }, sugar: { auto: false, below: 2, maxPrice: 40 } },
  maxPrice: 100,
  priceStep: 5,
};

// --- the kid's energy: 1 = fresh, 0 = exhausted ---
export const ENERGY = { walk: 1 / 650, work: 1 / 550, wait: 1 / 2500, rest: 1 / 120, tired: 0.25, tiredPace: 0.7, recovered: 0.5 };

// --- customers ---
/** Minutes a customer waits in line before leaving angry. */
export const PATIENCE = 25;
/** Minutes a customer walks around with their cup. */
export const DRINK_MINUTES = 25;

export type UpgradeId = 'stand' | 'shelf' | 'jug' | 'shed' | 'tree';
export const UPGRADES: Record<UpgradeId, { name: string; cost: number; text: string }> = {
  jug: { name: 'Big jug', cost: 800, text: `Takes ${JUGS.big.holds} parts instead of ${JUGS.small.holds}: bigger batches for the same work, and finer recipes.` },
  shed: { name: 'Storage crate', cost: 1000, text: `A ${SHED_GRID.w}×${SHED_GRID.h} grid for ingredients, right next to the stand.` },
  tree: { name: 'Second lemon tree', cost: 1200, text: 'A young tree for the back yard. Bears fruit after half a day.' },
  shelf: { name: 'Cup shelf', cost: 900, text: `Room for ${SHELF.big.w * SHELF.big.h} poured cups instead of ${SHELF.small.w * SHELF.small.h}.` },
  stand: { name: 'Bigger stand', cost: 1500, text: `A ${STANDS.big.grid.w}×${STANDS.big.grid.h} grid for ingredients, serves faster and is seen from further away.` },
};
