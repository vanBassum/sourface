/**
 * Tuning numbers of the lemonade game, in one place so balancing does not mean hunting through the code.
 * Times are game minutes, money is cents, distances are grid cells.
 */

/** Game minutes per real second at normal speed. */
export const MINUTES_PER_SECOND = 2;
export const WAKE = 7 * 60;
export const BEDTIME = 21 * 60;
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
/** The well on the village square, the only water there is: it holds jugfuls and slowly fills up again. */
export const WELL = { capacity: 12, refillMinutes: 25 };
/**
 * The market stall on the square: the only shop, a long walk. Restocked every night. (Mum lets the kid take all the
 * sugar they want from her kitchen until she has had enough of it, when the Supplies menu comes: see progression.yaml.)
 */
export const MARKET = { stock: { lemons: 24, sugar: 20 }, price: { lemons: 15, sugar: 50 } };

// --- recipe and equipment ---
export const PRICE_STEP = 10;
export const MAX_PRICE = 500;
/**
 * What fits in a jug, in parts (see `RECIPE.space`), and the minutes of brewing per part put in: a fuller jug gives more
 * cups but takes longer. The big jug holds twice as much and is a quarter faster per part.
 */
export const JUGS = {
  small: { holds: 8, minutesPerPart: 1.25 },
  big: { holds: 16, minutesPerPart: 1.25 / 1.25 },
} as const;
/**
 * A recipe is what goes into the jug for one batch. A lemon, a bag of sugar and a bucket of water each take one part of
 * the jug. Every lemon and every bucket of water gives a cup of lemonade; sugar only makes it sweeter.
 * Also the recipes the player starts with (the first is brewed).
 */
export const RECIPE = {
  min: { lemons: 1, sugar: 0, water: 0 },
  space: { lemons: 1, sugar: 1, water: 1 },
  cupsFrom: { lemons: 1, sugar: 0, water: 1 },
  starters: [
    { name: 'Lemonade', recipe: { lemons: 3, sugar: 2, water: 3 } },
    { name: 'Lemon Fresh', recipe: { lemons: 3, sugar: 1, water: 4 } },
    { name: 'Sweet Lemon', recipe: { lemons: 3, sugar: 3, water: 2 } },
    { name: 'Sour Kick', recipe: { lemons: 5, sugar: 1, water: 2 } },
  ],
  /** At most this many saved recipes. */
  maxSaved: 8,
} as const;
/** How lemonade tastes, and how picky people are about it. */
export const TASTE = {
  /** What one unit of each adds to the taste. */
  weight: { lemons: 1, sugar: 1, water: 1 },
  /**
   * How far off a cup may be (half the summed share differences) before it is no good at all. Forgiving, for the
   * first village: later villages can be pickier (0.3 felt strict).
   */
  tolerance: 0.45,
  /** Too much of something by more than this share is noticed. */
  noticed: 0.05,
  /** Range of a village's average taste: share of sour and of sweet (the rest is water). */
  village: { sour: [0.3, 0.55], sweet: [0.12, 0.36] },
  /** How far one villager's taste strays from the village's, per share. */
  personal: 0.07,
  /** A cup at least this much to someone's taste earns a tip... */
  tipFrom: 0.6,
  /** ...of up to this part of the price, for a perfect cup and an average spender. */
  tipMax: 0.5,
  /** A cup at least this much to someone's taste is "just right" to them (see `remarkOn`). */
  perfect: 0.85,
  /**
   * What customers tell Sam about their taste adds up slowly: every 10 customers heard show one more flavour,
   * sour first. Match and tip show once all three do.
   */
  reveal: { sour: 10, sweet: 20, light: 30 },
  /**
   * How unsure a few answers are: the liked range is at least this many percentage points / √customers wide either
   * side. With about 20 customers it has narrowed to what really earns a tip.
   */
  guess: 80,
} as const;
/** Storage is a grid; nothing stacks. Cells taken by one lemon, one bag of sugar, one bucket (a jugful) of water and one cup of lemonade. */
export const ITEM_SIZE = { lemons: { w: 1, h: 1 }, sugar: { w: 1, h: 2 }, water: { w: 1, h: 2 }, cup: { w: 1, h: 1 } } as const;
/** Grid sizes in cells of the stand's ingredients. */
export const STANDS = {
  small: { grid: { w: 6, h: 5 }, sight: 7, serveMinutes: 2 },
  big: { grid: { w: 8, h: 6 }, sight: 10, serveMinutes: 1.5 },
} as const;
export const SHED_GRID = { w: 8, h: 6 };
/** The shelf at the stand where poured cups wait for customers: its own grid, apart from the ingredients. */
export const SHELF = { small: { w: 4, h: 3 }, big: { w: 6, h: 4 } } as const;
/** What the kid can carry in one go: a basket of lemons, a bucket of water, a bag of sugar, or a crate from the shops. */
export const CARRY = { lemons: 6, water: 2, sugar: 4, crate: 12 };

/** Minutes of work. */
export const WORK = { pick: 2, draw: 4, kitchen: 3, buy: 8, take: 1, drop: 1 };

/** Opening hours by default. */
export const OPEN_AT = 9 * 60;
export const CLOSE_AT = 18 * 60;

/** The desired stock the game starts with (the kid gathers, buys and brews up to it), and the most it can be set to. */
export const STOCK = {
  goal: { lemons: 12, sugar: 6, water: 4, cup: 10 },
  maxGoal: 60,
};

// --- workers' energy: 1 = fresh, 0 = exhausted; it looks after itself (sleep at night, breaks by day) ---
/** Lost per minute walking or working; won back per minute resting at home (`rest`) or waiting at the stand (`breather`). */
export const ENERGY = { walk: 1 / 650, work: 1 / 550, breather: 1 / 600, rest: 1 / 120, tired: 0.25, tiredPace: 0.7, recovered: 0.5 };

// --- villagers' days: they live their own lives, the stand or not ---
/**
 * What a villager is doing: at home (asleep too), at work, on their lunch break (out to the market or the square),
 * shopping on the way home (the market, then home), or their free time (walks, visits, the stand).
 */
export type Doing = 'home' | 'work' | 'lunch' | 'shopping' | 'free';
export type Occupation = 'worker' | 'shopkeeper' | 'farmer' | 'retired';
/**
 * Each occupation's day: from which hour on they do what (the first part starts at midnight). Villagers set out when a
 * part of their day begins; once home after shopping or work they stay in until the next part.
 */
export const ROUTINES: Record<Occupation, readonly (readonly [hour: number, doing: Doing])[]> = {
  // Works in a shop or workshop round the square: the lunch break brings them out at noon.
  worker: [[0, 'home'], [8, 'work'], [12, 'lunch'], [13, 'work'], [17, 'shopping'], [19, 'free'], [21.5, 'home']],
  // Keeps the market stall or a shop: early in, late out, eats at work.
  shopkeeper: [[0, 'home'], [7.5, 'work'], [18, 'home'], [19, 'free'], [21.5, 'home']],
  // Up first, lunch at home, early to bed.
  farmer: [[0, 'home'], [6, 'work'], [11.5, 'home'], [12.5, 'work'], [17, 'home'], [18.5, 'free'], [20.5, 'home']],
  // A morning walk, lunch at the market, a nap, out again in the afternoon.
  retired: [[0, 'home'], [8.5, 'free'], [12, 'lunch'], [13, 'home'], [15, 'free'], [21, 'home']],
};
/** Every villager keeps their occupation's day up to this many minutes earlier or later. */
export const ROUTINE_SHIFT = 30;
/** Share of the villagers in each occupation; the rest are `worker`s. Without farms, farmers work in town too. */
export const OCCUPATIONS = { retired: 0.2, farmer: 0.2, shopkeeper: 0.15 };

// --- customers ---
/** How fast villagers get thirsty: thirst (0..1) per game minute, for an average villager (half as fast again at noon). */
export const THIRST = { perMinute: 0.002 };
/** Minutes a customer waits in line before leaving angry. */
export const PATIENCE = 25;
/** Minutes a customer walks around with their cup. */
export const DRINK_MINUTES = 25;

/**
 * Employees: how many can work for the business, and the names of the kids looking for work. Their wage (cents an hour
 * the stand is open, paid at bedtime) follows their stats, see `SKILL`. Paying for open hours makes long opening hours cost more once there is staff.
 * Measured (at $3.00 a day, before wages were hourly): with one employee the stand serves about 28% more cups when demand
 * is high, but a village of 26 only asks about 45 a day at 50 cents, which the kid nearly manages alone.
 */
export const STAFF = { max: 1, names: ['Robin', 'Juno', 'Max', 'Lena', 'Noor', 'Tess', 'Finn', 'Mila', 'Bram', 'Ivy'] } as const;

/**
 * Worker stats (see Skills.ts): levels `min`..`max`. At `min` (where Sam starts) a stat plays as the game did before
 * stats; at `max` it makes one twice as good, and the levels between scale evenly: tips (charisma), walking with goods
 * (strength), brewing (craft) and keeping going (stamina) all go up to 2×; charisma also makes customers up to `liking`
 * happier with a cup. A stat grows by doing its work: `minutesPerLevel` of it at level `min`, each level after
 * `slowerPerLevel` of that longer. Stamina grows from all work, at `staminaShare` of the pace.
 * Wage, cents an hour the stand is open: `baseWage` for a helper at `min` in everything, `wagePerLevel` more for every
 * level above it, summed over the stats.
 * Every day a few kids look for work, one per `hireTiers` entry: each stat rolled within its [low, high], so some are
 * better from the start (and ask more).
 */
export const SKILL = {
  min: 1,
  max: 50,
  liking: 0.5,
  minutesPerLevel: 45,
  slowerPerLevel: 0.06,
  staminaShare: 0.25,
  baseWage: 100,
  wagePerLevel: 0.02,
  minWage: 50,
  hireTiers: [
    [1, 6],
    [5, 12],
    [10, 20],
  ] as const,
};

/**
 * What the player can buy once, in the Develop menu: things to build, and a few skills (`lemonBuying`: lemons may be
 * bought at the market; `finances`: the Finances menu; `marketResearch`: what the village likes, in the Recipe menu). Name, cost, text and chapter are in progression.yaml.
 */
export const UPGRADE_IDS = ['jug', 'shed', 'shelf', 'tree', 'stand', 'lemonBuying', 'finances', 'marketResearch'] as const;
export type UpgradeId = (typeof UPGRADE_IDS)[number];
