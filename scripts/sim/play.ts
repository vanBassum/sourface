/** Playing one game of the balance simulation, and measuring where its days went. */
import { type Ledger, profit } from '@game/play/Ledger';
import type { Lemonade } from '@game/play/Lemonade';
import { MINUTES_PER_SECOND, type UpgradeId } from '@game/play/balance';
import { UPGRADES } from '@game/play/progression';
import { type Recipe, cupsOf, match, tasteOf } from '@game/play/Recipe';
import { Store, stockTotal } from '@game/play/Storage';
import type { Worker } from '@game/play/Worker';

/** Real seconds per simulation step: one game minute at speed 1. */
const STEP = 1 / MINUTES_PER_SECOND;
const MINUTES_PER_STEP = STEP * MINUTES_PER_SECOND;

/**
 * What a game is played with. The game stays in `chapter` (0-based): what a later chapter brings does not work.
 * Helpers come from the kids looking for work on the first day: `hire` says which (0 the beginner .. 2 the most
 * experienced, see `SKILL.hireTiers`); without it, the most experienced one left, each time. `price` in cents, 50 if not
 * given.
 */
export interface SetUp {
  chapter: number;
  build: readonly UpgradeId[];
  helpers: number;
  hire?: number;
  price?: number;
}
export const keyOf = (setUp: SetUp): string => `${setUp.chapter}|${[...setUp.build].sort().join('+')}|${setUp.helpers}|${setUp.hire ?? ''}|${setUp.price ?? ''}`;

export interface Options {
  days: number;
  /** The girl next door stays in bed, to see what her salt costs. */
  noNeighbour: boolean;
}

// --- measuring where the day goes ---

/** What a worker spends a minute on: `off` is resting or on the way to rest. */
export const DOINGS = ['walk', 'fetch', 'brew', 'sell', 'wait', 'off'] as const;
export type Doing = (typeof DOINGS)[number];
/**
 * What the jug is up to in a minute: being filled, or why not. `enoughCups`: the desired stock of cups is ready;
 * `shelfFull`: no room for another batch; `noIngredients`: the stand is short of something; `noHands`: everything
 * is there, but nobody who may brew is at it yet.
 */
export const JUG_STATES = ['brewing', 'enoughCups', 'shelfFull', 'noIngredients', 'noHands'] as const;
export type JugState = (typeof JUG_STATES)[number];

/** Measured while the stand was open, summed over the days measured. Minutes are game minutes. */
export interface Diagnosis {
  openMinutes: number;
  /** Per worker, the kid first. */
  workers: Record<Doing, number>[];
  jug: Record<JugState, number>;
  /** Thirsty passers-by who would have bought, but found the line full. The day's books do not count them. */
  lineFull: number;
}

const newDiagnosis = (workers: number): Diagnosis => ({
  openMinutes: 0,
  workers: Array.from({ length: workers }, () => ({ walk: 0, fetch: 0, brew: 0, sell: 0, wait: 0, off: 0 })),
  jug: { brewing: 0, enoughCups: 0, shelfFull: 0, noIngredients: 0, noHands: 0 },
  lineFull: 0,
});

function doingOf(w: Worker): Doing {
  const kind = w.steps[0].kind;
  if (kind === 'rest' || kind === 'sleep') return 'off';
  if (w.walking) return 'walk';
  if (kind === 'wait') return 'wait';
  if (kind === 'brew') return 'brew';
  return kind === 'serve' ? 'sell' : 'fetch';
}

function jugStateOf(sim: Lemonade): JugState {
  if (sim.workerAt('brew')) return 'brewing';
  if (sim.cups >= sim.goal.cup) return 'enoughCups';
  if (sim.output.spaceFor('cup') < cupsOf(sim.recipe)) return 'shelfFull';
  return stockTotal(sim.missingForBatch()) > 0 ? 'noIngredients' : 'noHands';
}

/**
 * Counts the minute just played. `waiting` remembers per villager whether they showed the "the line is full" mood a
 * minute ago: the mood stays a few minutes, and the moment it appears is one customer turned away.
 */
function observe(sim: Lemonade, into: Diagnosis, waiting: boolean[]): void {
  sim.villagers.forEach((v, i) => {
    const now = v.mood === 'wait';
    if (now && !waiting[i]) into.lineFull++;
    waiting[i] = now;
  });
  if (!sim.open) return;
  into.openMinutes += MINUTES_PER_STEP;
  into.jug[jugStateOf(sim)] += MINUTES_PER_STEP;
  // Someone who quit is no longer measured; the business starts rich, so nobody does.
  sim.workers.forEach((w, i) => (into.workers[i][doingOf(w)] += MINUTES_PER_STEP));
}

// --- playing a game ---

/** The recipe in the jug that suits the village's average taste best. */
function bestRecipe(sim: Lemonade): Recipe {
  const holds = sim.jug.holds;
  let best: Recipe = sim.recipe;
  let bestMatch = -1;
  for (let lemons = 1; lemons <= holds; lemons++) {
    for (let sugar = 0; lemons + sugar <= holds; sugar++) {
      const r = { lemons, sugar, water: holds - lemons - sugar };
      const m = match(tasteOf(r), sim.villageTaste);
      if (m > bestMatch) {
        bestMatch = m;
        best = r;
      }
    }
  }
  return best;
}

/** How many full jugs of `recipe` fit in an empty store of the size of `store`. */
function jugsThatFit(store: Store, recipe: Recipe): number {
  const empty = new Store(store.w, store.h);
  let jugs = 0;
  while (empty.holds({ lemons: recipe.lemons * (jugs + 1), sugar: recipe.sugar * (jugs + 1), water: recipe.water * (jugs + 1) })) jugs++;
  return jugs;
}

/**
 * Once the Supplies menu lets the player set how much to keep, they keep whole jugs' worth of each ingredient, as many
 * as the stand and the crate hold (more of one would take the room of another), and a full shelf of cups.
 */
function setGoals(sim: Lemonade): void {
  const jugs = jugsThatFit(sim.stand, sim.recipe) + (sim.built.shed ? jugsThatFit(sim.shed, sim.recipe) : 0);
  for (const item of ['lemons', 'sugar', 'water'] as const) sim.changeGoal(item, sim.recipe[item] * jugs - sim.goal[item]);
  sim.changeGoal('cup', sim.output.cells - sim.goal.cup);
}

/** A game played with a set-up: its days after the first (which starts with empty stock), and where they went. */
export interface Played {
  days: Ledger[];
  diagnosis: Diagnosis;
}

/**
 * Money does not limit anything (the business starts rich) and upgrades are free, so the days show what a set-up
 * does. Once the chapter lets the player make recipes, the one that suits the village best is brewed; before that the
 * recipe the game starts with. Stock goals: see `setGoals`. Helpers are the most experienced kids looking for work, and only come once the chapter
 * has staff.
 */
export function play(make: () => Lemonade, setUp: SetUp, options: Options): Played {
  const sim = make();
  sim.money = 1_000_000;
  if (setUp.price) sim.price = setUp.price;
  sim.jumpToChapter(setUp.chapter);
  // As in the game, an upgrade comes with the one it requires.
  for (const id of setUp.build) {
    const required = UPGRADES[id].requires;
    if (required) sim.buildFree(required);
    sim.buildFree(id);
  }
  // Saving a recipe also picks it, so the kid starts brewing.
  if (sim.objectives.isAvailable('recipe')) sim.saveRecipe(0, bestRecipe(sim));
  if (sim.objectives.isAvailable('supplies')) setGoals(sim);
  for (let k = 0; k < setUp.helpers; k++) sim.hire(Math.min(setUp.hire ?? Infinity, sim.candidates.length - 1));
  // With two helpers or more, the first minds the counter and the others fetch and brew (set in the People menu).
  if (sim.employees.length >= 2) sim.employees.forEach((w, k) => {
    w.tasks.sell = k === 0;
    w.tasks.supply = w.tasks.brew = k > 0;
  });
  const diagnosis = newDiagnosis(sim.workers.length);
  const waiting = sim.villagers.map(() => false);
  while (sim.day <= options.days) {
    if (options.noNeighbour) sim.neighbour.getsUpAt = null;
    sim.update(STEP, 1);
    // Reaching objectives would move the game on to another chapter.
    if (sim.objectives.chapter !== setUp.chapter) sim.jumpToChapter(setUp.chapter);
    sim.messages.length = 0;
    sim.objectives.events.length = 0;
    if (sim.day > 1) observe(sim, diagnosis, waiting);
  }
  return { days: sim.history.slice(1), diagnosis };
}

// --- a set-up over all its games ---

/** A set-up over all villages and days: averages per day, and the minutes of all of them added up. */
export interface Result {
  cups: number;
  /** The most cups sold on one day, in any village. */
  bestDay: number;
  profit: number;
  /** Paid to helpers. */
  wages: number;
  /** Thirsty passers-by a day who found the stand sold out, found it too dear, left the line angry, or found the line full. */
  soldOut: number;
  tooDear: number;
  leftLine: number;
  lineFull: number;
  /** Everyone a day who came for a cup: those who got one and those who went without. */
  wanted: number;
  diagnosis: Diagnosis;
}

export function summarise(played: Played[]): Result {
  const days = played.flatMap((p) => p.days);
  const perDay = (f: (l: Ledger) => number): number => days.reduce((n, l) => n + f(l), 0) / days.length;
  const diagnosis = newDiagnosis(played[0].diagnosis.workers.length);
  for (const { diagnosis: d } of played) {
    diagnosis.openMinutes += d.openMinutes;
    diagnosis.lineFull += d.lineFull;
    for (const state of JUG_STATES) diagnosis.jug[state] += d.jug[state];
    d.workers.forEach((w, i) => DOINGS.forEach((doing) => (diagnosis.workers[i][doing] += w[doing])));
  }
  const cups = perDay((l) => l.sold);
  const soldOut = perDay((l) => l.missed);
  const tooDear = perDay((l) => l.pricey);
  const leftLine = perDay((l) => l.angry);
  const lineFull = diagnosis.lineFull / days.length;
  return {
    cups,
    bestDay: Math.max(...days.map((l) => l.sold)),
    profit: perDay(profit),
    wages: perDay((l) => l.wages),
    soldOut,
    tooDear,
    leftLine,
    lineFull,
    wanted: cups + soldOut + tooDear + leftLine + lineFull,
    diagnosis,
  };
}
