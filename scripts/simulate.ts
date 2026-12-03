/**
 * Balance check without the game: runs the lemonade simulation headless, day after day, in a few villages, and
 * prints what upgrades and helpers do to the cups sold and the profit of a day: each upgrade alone, every pair of
 * upgrades (do they help each other, or does one make the other useless?), and helpers with and without upgrades.
 * Run with `npm run simulate`; `npm run simulate -- --days 12 --seeds a,b,c,d --no-neighbour` changes what is run.
 *
 * Every game is played in the chapter that brings staff (everything can be built, sugar is bought), with the recipe
 * that suits the village best and the starting price. Money does not limit anything (the business starts rich) and
 * upgrades are free, so the numbers show what a set-up does; profit is the day's books (revenue and tips minus
 * ingredients and wages), and "pays back" is the upgrade's price over the extra profit it brings a day.
 * The report goes to the terminal and to reports/balance.txt (balance-no-neighbour.txt with --no-neighbour), kept in
 * git so a change in balance shows as a change in the file.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { generateWorld } from '@game/world/gen/generateWorld';
import { LocalTerrain } from '@game/world/local/LocalTerrain';
import { LOCAL_SCALE } from '@game/world/local/scale';
import { type Ledger, Lemonade, profit } from '@game/play/Lemonade';
import { Town } from '@game/play/Town';
import type { UpgradeId } from '@game/play/balance';
import { type Recipe, match, tasteOf } from '@game/play/Recipe';
import { CHAPTERS, UPGRADES, chapterOf } from '@game/play/progression';

/** The upgrades that change what the business can do (finances and market research only show things). */
const UPGRADE_LIST: readonly UpgradeId[] = ['jug', 'shelf', 'shed', 'tree', 'stand', 'lemonBuying'];
const SHORT: Record<string, string> = { jug: 'jug', shelf: 'shelf', shed: 'crate', tree: 'tree', stand: 'stand', lemonBuying: 'lemons' };
const CHAPTER = chapterOf('people');

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}
const DAYS = Number(arg('days', '10'));
const SEEDS = arg('seeds', 'sim-a,sim-b,sim-c,sim-d').split(',');
/** `--no-neighbour`: the girl next door stays in bed, to see what her salt costs. */
const NO_NEIGHBOUR = process.argv.includes('--no-neighbour');
/** Real seconds per simulation step: one game minute at speed 1. */
const STEP = 0.5;

interface SetUp {
  build: readonly UpgradeId[];
  helpers: number;
}

interface Result {
  cups: number;
  profit: number;
}

/** A new game in the first village of `seed` that has a home, a well and a market; null if there is none. */
function newGameFor(seed: string): (() => Lemonade) | null {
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

/** Plays a game with `setUp` and returns its days after the first (which starts with empty stock). */
function play(make: () => Lemonade, setUp: SetUp): Ledger[] {
  const sim = make();
  sim.money = 1_000_000;
  sim.jumpToChapter(CHAPTER);
  for (const id of setUp.build) sim.buildFree(id);
  sim.saveRecipe(0, bestRecipe(sim));
  // The most experienced kid looking for work each time.
  for (let k = 0; k < setUp.helpers; k++) sim.hire(sim.candidates.length - 1);
  while (sim.day <= DAYS) {
    if (NO_NEIGHBOUR) sim.neighbour.getsUpAt = null;
    sim.update(STEP, 1);
    // Reaching objectives would move the game on to another chapter.
    if (sim.objectives.chapter !== CHAPTER) sim.jumpToChapter(CHAPTER);
    sim.messages.length = 0;
    sim.objectives.events.length = 0;
  }
  return sim.history.slice(1);
}

const games = SEEDS.map((seed) => newGameFor(seed)).filter((g): g is () => Lemonade => g !== null);
const cache = new Map<string, Result>();

/** Cups and profit a day, averaged over the villages and the days played. */
function run(setUp: SetUp): Result {
  const key = `${[...setUp.build].sort().join('+')}|${setUp.helpers}`;
  const known = cache.get(key);
  if (known) return known;
  const days = games.flatMap((make) => play(make, setUp));
  const result = { cups: days.reduce((n, l) => n + l.sold, 0) / days.length, profit: days.reduce((n, l) => n + profit(l), 0) / days.length };
  cache.set(key, result);
  return result;
}

// --- the report ---

const lines: string[] = [];
/** A line of the report. */
function say(text: string): void {
  console.log(text);
  lines.push(...text.split('\n'));
}

const cell = (text: string, width = 9): string => text.padStart(width);
const cups = (n: number): string => n.toFixed(1);
const dollars = (cents: number): string => `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toFixed(2)}`;
const signed = (n: number, f: (n: number) => string): string => (n >= 0 ? '+' : '-') + f(Math.abs(n)).replace('-', '');

const t0 = performance.now();
const none = run({ build: [], helpers: 0 });
say(`${games.length} villages, days 2-${DAYS}${NO_NEIGHBOUR ? ", no girl next door" : ""}, chapter "${CHAPTERS[CHAPTER].title}", best recipe, price 50c. Per day.\n`);
say(`Without upgrades or helpers: ${cups(none.cups)} cups, ${dollars(none.profit)} profit.\n`);

say('EACH UPGRADE ALONE');
say(`${'upgrade'.padEnd(10)}${cell('cups')}${cell('Δ cups')}${cell('profit')}${cell('Δ profit')}${cell('price')}${cell('pays back', 11)}`);
const alone = new Map<UpgradeId, Result>();
for (const id of UPGRADE_LIST) {
  const r = run({ build: [id], helpers: 0 });
  alone.set(id, r);
  const extra = r.profit - none.profit;
  const payback = extra > 0 ? `${Math.ceil(UPGRADES[id].cost / extra)} days` : 'never';
  say(`${SHORT[id].padEnd(10)}${cell(cups(r.cups))}${cell(signed(r.cups - none.cups, cups))}${cell(dollars(r.profit))}${cell(signed(extra, dollars))}${cell(dollars(UPGRADES[id].cost))}${cell(payback, 11)}`);
}

/** A matrix over the upgrades: the cell of two upgrades from `pair`, the diagonal from `single`. */
function matrix(title: string, single: (id: UpgradeId) => string, pair: (a: UpgradeId, b: UpgradeId) => string): void {
  say(`\n${title}`);
  say(''.padEnd(10) + UPGRADE_LIST.map((id) => cell(SHORT[id])).join(''));
  for (const a of UPGRADE_LIST) {
    say(SHORT[a].padEnd(10) + UPGRADE_LIST.map((b) => cell(a === b ? single(a) : pair(a, b))).join(''));
  }
}
const both = (a: UpgradeId, b: UpgradeId): Result => run({ build: [a, b], helpers: 0 });
/** What two together add beyond what each adds alone: > 0 they help each other, < 0 they do the same job. */
const together = (a: UpgradeId, b: UpgradeId, f: (r: Result) => number): number =>
  f(both(a, b)) - f(none) - (f(alone.get(a) as Result) - f(none)) - (f(alone.get(b) as Result) - f(none));

matrix('CUPS WITH TWO UPGRADES (diagonal: that one alone)', (id) => cups((alone.get(id) as Result).cups), (a, b) => cups(both(a, b).cups));
matrix('PROFIT WITH TWO UPGRADES', (id) => dollars((alone.get(id) as Result).profit), (a, b) => dollars(both(a, b).profit));
matrix(
  'TOGETHER VS APART, CUPS (two together minus both effects added up: + they help each other, - they overlap)',
  () => '·',
  (a, b) => signed(together(a, b, (r) => r.cups), cups),
);

say('\nHELPERS');
say(`${'helpers'.padEnd(10)}${cell('no upgrades', 24)}${cell('all upgrades', 24)}`);
say(`${''.padEnd(10)}${cell('cups')}${cell('profit', 15)}${cell('cups')}${cell('profit', 15)}`);
for (let helpers = 0; helpers <= 3; helpers++) {
  const bare = run({ build: [], helpers });
  const full = run({ build: UPGRADE_LIST, helpers });
  say(`${String(helpers).padEnd(10)}${cell(cups(bare.cups))}${cell(dollars(bare.profit), 15)}${cell(cups(full.cups))}${cell(dollars(full.profit), 15)}`);
}

const file = new URL(`../reports/balance${NO_NEIGHBOUR ? '-no-neighbour' : ''}.txt`, import.meta.url);
mkdirSync(new URL('../reports/', import.meta.url), { recursive: true });
writeFileSync(file, `${lines.join('\n')}\n`);
// Not in the file: it would change on every run.
console.log(`\n${cache.size} set-ups in ${((performance.now() - t0) / 1000).toFixed(0)}s, written to ${file.pathname}`);
