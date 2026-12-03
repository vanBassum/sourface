/**
 * Balance check without the game: runs the lemonade simulation headless, day after day, in a few villages, and
 * prints what upgrades and helpers do to the cups sold and the profit of a day: each upgrade alone, every pair of
 * upgrades (do they help each other, or does one make the other useless?), and helpers with and without upgrades.
 * It also measures where the day goes: what kept the jug from being filled, the customers who went without, and
 * what every worker spent the opening hours on.
 * Run with `npm run simulate`; `npm run simulate -- --days 12 --seeds a,b,c,d --no-neighbour` changes what is run.
 *
 * Every game is played in the chapter that brings staff (everything can be built, sugar is bought), with the recipe
 * that suits the village best and the starting price. Money does not limit anything (the business starts rich) and
 * upgrades are free, so the numbers show what a set-up does; profit is the day's books (revenue and tips minus
 * ingredients and wages), and "pays back" is the upgrade's price over the extra profit it brings a day.
 * The report goes to the terminal and to reports/balance.txt (balance-no-neighbour.txt with --no-neighbour), kept in
 * git so a change in balance shows as a change in the file.
 *
 * The games do not depend on each other, so they are played on all processor cores at once: this file is both the
 * main thread (which hands out the work and writes the report) and its workers (which do it); see the end.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker as Thread, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { type Ledger, profit } from '@game/play/Ledger';
import type { Lemonade } from '@game/play/Lemonade';
import { MINUTES_PER_SECOND, type UpgradeId } from '@game/play/balance';
import { type Recipe, cupsOf, match, tasteOf } from '@game/play/Recipe';
import { stockTotal } from '@game/play/Storage';
import type { Worker } from '@game/play/Worker';
import { CHAPTERS, UPGRADES, chapterOf } from '@game/play/progression';
import { type Village, newGame, villageOf } from './headless';

/** The upgrades that change what the business can do (finances and market research only show things). */
const UPGRADE_LIST: readonly UpgradeId[] = ['jug', 'shelf', 'shed', 'tree', 'stand', 'lemonBuying'];
const SHORT: Record<string, string> = { jug: 'jug', shelf: 'shelf', shed: 'crate', tree: 'tree', stand: 'stand', lemonBuying: 'lemons' };
const CHAPTER = chapterOf('people');
/** Real seconds per simulation step: one game minute at speed 1. */
const STEP = 0.5;
const MINUTES_PER_STEP = STEP * MINUTES_PER_SECOND;

interface SetUp {
  build: readonly UpgradeId[];
  helpers: number;
}
const keyOf = (setUp: SetUp): string => `${[...setUp.build].sort().join('+')}|${setUp.helpers}`;

interface Options {
  days: number;
  /** The girl next door stays in bed, to see what her salt costs. */
  noNeighbour: boolean;
}

// --- measuring where the day goes ---

/** What a worker spends a minute on: `off` is resting or on the way to rest. */
const DOINGS = ['walk', 'fetch', 'brew', 'sell', 'wait', 'off'] as const;
type Doing = (typeof DOINGS)[number];
/**
 * What the jug is up to in a minute: being filled, or why not. `enoughCups`: the desired stock of cups is ready;
 * `shelfFull`: no room for another batch; `noIngredients`: the stand is short of something; `noHands`: everything
 * is there, but nobody who may brew is at it yet.
 */
const JUG_STATES = ['brewing', 'enoughCups', 'shelfFull', 'noIngredients', 'noHands'] as const;
type JugState = (typeof JUG_STATES)[number];

/** Game minutes while the stand was open, summed over the days measured. */
interface Diagnosis {
  openMinutes: number;
  /** Per worker, the kid first. */
  workers: Record<Doing, number>[];
  jug: Record<JugState, number>;
}

const newDiagnosis = (workers: number): Diagnosis => ({
  openMinutes: 0,
  workers: Array.from({ length: workers }, () => ({ walk: 0, fetch: 0, brew: 0, sell: 0, wait: 0, off: 0 })),
  jug: { brewing: 0, enoughCups: 0, shelfFull: 0, noIngredients: 0, noHands: 0 },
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

/** Counts the minute just played, if the stand was open. */
function observe(sim: Lemonade, into: Diagnosis): void {
  if (!sim.open) return;
  into.openMinutes += MINUTES_PER_STEP;
  into.jug[jugStateOf(sim)] += MINUTES_PER_STEP;
  // Someone who quit is no longer measured; the business starts rich, so nobody does.
  sim.workers.forEach((w, i) => (into.workers[i][doingOf(w)] += MINUTES_PER_STEP));
}

function addDiagnosis(sum: Diagnosis, d: Diagnosis): void {
  sum.openMinutes += d.openMinutes;
  for (const state of JUG_STATES) sum.jug[state] += d.jug[state];
  d.workers.forEach((w, i) => DOINGS.forEach((doing) => (sum.workers[i][doing] += w[doing])));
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

/** A game played with a set-up: its days after the first (which starts with empty stock), and where they went. */
interface Played {
  days: Ledger[];
  diagnosis: Diagnosis;
}

function play(make: () => Lemonade, setUp: SetUp, options: Options): Played {
  const sim = make();
  sim.money = 1_000_000;
  sim.jumpToChapter(CHAPTER);
  for (const id of setUp.build) sim.buildFree(id);
  sim.saveRecipe(0, bestRecipe(sim));
  // The most experienced kid looking for work each time.
  for (let k = 0; k < setUp.helpers; k++) sim.hire(sim.candidates.length - 1);
  const diagnosis = newDiagnosis(sim.workers.length);
  while (sim.day <= options.days) {
    if (options.noNeighbour) sim.neighbour.getsUpAt = null;
    sim.update(STEP, 1);
    // Reaching objectives would move the game on to another chapter.
    if (sim.objectives.chapter !== CHAPTER) sim.jumpToChapter(CHAPTER);
    sim.messages.length = 0;
    sim.objectives.events.length = 0;
    if (sim.day > 1) observe(sim, diagnosis);
  }
  return { days: sim.history.slice(1), diagnosis };
}

// --- the games, handed out over the processor's cores ---

/** One game to play: a set-up in one of the task's villages (by index). */
interface Game {
  village: number;
  setUp: SetUp;
}
/** What a thread is asked to do: find the village of a seed (which makes its whole world), or play games in villages found. */
type Task = { kind: 'village'; seed: string } | ({ kind: 'games'; villages: Village[]; games: Game[] } & Options);

function runTask(task: Task): Village | null | Played[] {
  if (task.kind === 'village') return villageOf(task.seed);
  return task.games.map((game) => play(() => newGame(task.villages[game.village]), game.setUp, task));
}

function onThread<Answer>(task: Task): Promise<Answer> {
  return new Promise((resolve, reject) => {
    const thread = new Thread(new URL(import.meta.url), { workerData: task });
    thread.once('message', resolve);
    thread.once('error', reject);
  });
}

/** Plays every set-up in every seed's village. Per set-up (by `keyOf`) its games, in the order of the seeds that have a village. */
async function playAll(seeds: string[], setUps: SetUp[], options: Options, threads: number): Promise<{ villages: number; games: Map<string, Played[]> }> {
  const found = await Promise.all(seeds.map((seed) => onThread<Village | null>({ kind: 'village', seed })));
  const villages = found.filter((v) => v !== null);
  // A thread plays in one village only: its games then share the ways people found there (see `Town`).
  const perVillage = Math.max(1, Math.min(setUps.length, Math.floor(threads / Math.max(1, villages.length))));
  // The longest games first (helpers make a game slower), dealt out in turn: every thread gets about the same work.
  const longestFirst = [...setUps].sort((a, b) => b.helpers - a.helpers);
  const hands: Game[][] = villages.flatMap((_, village) =>
    Array.from({ length: perVillage }, (_, k) => longestFirst.filter((_, i) => i % perVillage === k).map((setUp) => ({ village, setUp }))),
  );
  const played = await Promise.all(hands.map((hand) => onThread<Played[]>({ kind: 'games', villages, games: hand, ...options })));

  const bySetUp = new Map<string, Played[]>(setUps.map((s) => [keyOf(s), []]));
  hands.forEach((hand, h) => {
    hand.forEach((game, i) => {
      const ofSetUp = bySetUp.get(keyOf(game.setUp));
      if (ofSetUp) ofSetUp[game.village] = played[h][i];
    });
  });
  return { villages: villages.length, games: bySetUp };
}

// --- the report ---

/** A set-up over all villages and days: averages per day, and the minutes of all of them added up. */
interface Result {
  cups: number;
  profit: number;
  /** Thirsty passers-by a day who found the stand sold out, found it too dear, or left the line angry. */
  soldOut: number;
  tooDear: number;
  leftLine: number;
  diagnosis: Diagnosis;
}

function summarise(played: Played[]): Result {
  const days = played.flatMap((p) => p.days);
  const perDay = (f: (l: Ledger) => number): number => days.reduce((n, l) => n + f(l), 0) / days.length;
  const diagnosis = newDiagnosis(played[0].diagnosis.workers.length);
  for (const p of played) addDiagnosis(diagnosis, p.diagnosis);
  return { cups: perDay((l) => l.sold), profit: perDay(profit), soldOut: perDay((l) => l.missed), tooDear: perDay((l) => l.pricey), leftLine: perDay((l) => l.angry), diagnosis };
}

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

async function report(): Promise<void> {
  const days = Number(arg('days', '10'));
  const seeds = arg('seeds', 'sim-a,sim-b,sim-c,sim-d').split(',');
  const noNeighbour = process.argv.includes('--no-neighbour');
  // Half the logical processors: more threads than cores to run them at full speed only slow each other down.
  const threads = Number(arg('threads', String(Math.ceil(availableParallelism() / 2))));

  const none: SetUp = { build: [], helpers: 0 };
  const all: SetUp = { build: UPGRADE_LIST, helpers: 0 };
  const alone = (id: UpgradeId): SetUp => ({ build: [id], helpers: 0 });
  const pair = (a: UpgradeId, b: UpgradeId): SetUp => ({ build: [a, b], helpers: 0 });
  const HELPERS = [0, 1, 2, 3];
  const wanted: SetUp[] = [
    none,
    ...UPGRADE_LIST.map(alone),
    ...UPGRADE_LIST.flatMap((a) => UPGRADE_LIST.filter((b) => b !== a).map((b) => pair(a, b))),
    ...HELPERS.flatMap((helpers) => [{ ...none, helpers }, { ...all, helpers }]),
  ];
  // Every set-up once: a pair of upgrades is the same either way round.
  const setUps = [...new Map(wanted.map((s) => [keyOf(s), s])).values()];

  const t0 = performance.now();
  const { villages, games } = await playAll(seeds, setUps, { days, noNeighbour }, threads);
  const playedIn = performance.now() - t0;
  if (villages === 0) throw new Error(`None of the seeds ${seeds.join(', ')} has a village to play in.`);
  const results = new Map([...games].map(([key, played]) => [key, summarise(played)]));
  const run = (setUp: SetUp): Result => results.get(keyOf(setUp)) as Result;

  const lines: string[] = [];
  /** A line of the report. */
  const say = (text: string): void => {
    console.log(text);
    lines.push(...text.split('\n'));
  };
  const cell = (text: string, width = 9): string => text.padStart(width);
  const cups = (n: number): string => n.toFixed(1);
  const dollars = (cents: number): string => `${cents < 0 ? '-' : ''}$${(Math.abs(cents) / 100).toFixed(2)}`;
  const signed = (n: number, f: (n: number) => string): string => (n >= 0 ? '+' : '-') + f(Math.abs(n)).replace('-', '');
  const share = (part: number, whole: number): string => (whole > 0 ? `${Math.round((100 * part) / whole)}%` : '-');

  const bare = run(none);
  say(`${villages} villages, days 2-${days}${noNeighbour ? ', no girl next door' : ''}, chapter "${CHAPTERS[CHAPTER].title}", best recipe, price 50c. Per day.\n`);
  say(`Without upgrades or helpers: ${cups(bare.cups)} cups, ${dollars(bare.profit)} profit.\n`);

  say('EACH UPGRADE ALONE');
  say(`${'upgrade'.padEnd(10)}${cell('cups')}${cell('Δ cups')}${cell('profit')}${cell('Δ profit')}${cell('price')}${cell('pays back', 11)}`);
  for (const id of UPGRADE_LIST) {
    const r = run(alone(id));
    const extra = r.profit - bare.profit;
    const payback = extra > 0 ? `${Math.ceil(UPGRADES[id].cost / extra)} days` : 'never';
    say(`${SHORT[id].padEnd(10)}${cell(cups(r.cups))}${cell(signed(r.cups - bare.cups, cups))}${cell(dollars(r.profit))}${cell(signed(extra, dollars))}${cell(dollars(UPGRADES[id].cost))}${cell(payback, 11)}`);
  }

  /** A matrix over the upgrades: the cell of two upgrades from `both`, the diagonal from `single`. */
  const matrix = (title: string, single: (id: UpgradeId) => string, both: (a: UpgradeId, b: UpgradeId) => string): void => {
    say(`\n${title}`);
    say(''.padEnd(10) + UPGRADE_LIST.map((id) => cell(SHORT[id])).join(''));
    for (const a of UPGRADE_LIST) {
      say(SHORT[a].padEnd(10) + UPGRADE_LIST.map((b) => cell(a === b ? single(a) : both(a, b))).join(''));
    }
  };
  /** What two together add beyond what each adds alone: > 0 they help each other, < 0 they do the same job. */
  const together = (a: UpgradeId, b: UpgradeId, f: (r: Result) => number): number =>
    f(run(pair(a, b))) - f(bare) - (f(run(alone(a))) - f(bare)) - (f(run(alone(b))) - f(bare));

  matrix('CUPS WITH TWO UPGRADES (diagonal: that one alone)', (id) => cups(run(alone(id)).cups), (a, b) => cups(run(pair(a, b)).cups));
  matrix('PROFIT WITH TWO UPGRADES', (id) => dollars(run(alone(id)).profit), (a, b) => dollars(run(pair(a, b)).profit));
  matrix(
    'TOGETHER VS APART, CUPS (two together minus both effects added up: + they help each other, - they overlap)',
    () => '·',
    (a, b) => signed(together(a, b, (r) => r.cups), cups),
  );

  say('\nHELPERS');
  say(`${'helpers'.padEnd(10)}${cell('no upgrades', 24)}${cell('all upgrades', 24)}`);
  say(`${''.padEnd(10)}${cell('cups')}${cell('profit', 15)}${cell('cups')}${cell('profit', 15)}`);
  for (const helpers of HELPERS) {
    const few = run({ ...none, helpers });
    const full = run({ ...all, helpers });
    say(`${String(helpers).padEnd(10)}${cell(cups(few.cups))}${cell(dollars(few.profit), 15)}${cell(cups(full.cups))}${cell(dollars(full.profit), 15)}`);
  }

  /** The set-ups whose days are taken apart below. */
  const examined: [string, SetUp][] = [
    ['nothing', none],
    ...UPGRADE_LIST.map((id): [string, SetUp] => [SHORT[id], alone(id)]),
    ['all', all],
    ...HELPERS.slice(1).flatMap((helpers): [string, SetUp][] => [[`${helpers} helper${helpers > 1 ? 's' : ''}`, { ...none, helpers }], [`all + ${helpers}`, { ...all, helpers }]]),
  ];

  say('\nCUSTOMERS WHO WENT WITHOUT (thirsty passers-by a day; unmet: their share of everyone who wanted a cup)');
  say(`${'set-up'.padEnd(12)}${cell('sold')}${cell('sold out')}${cell('too dear')}${cell('left line', 10)}${cell('unmet')}`);
  for (const [name, setUp] of examined) {
    const r = run(setUp);
    const unmet = r.soldOut + r.tooDear + r.leftLine;
    say(`${name.padEnd(12)}${cell(cups(r.cups))}${cell(cups(r.soldOut))}${cell(cups(r.tooDear))}${cell(cups(r.leftLine), 10)}${cell(share(unmet, unmet + r.cups))}`);
  }

  say('\nTHE JUG (share of opening hours: being filled, or why not)');
  say(`${'set-up'.padEnd(12)}${cell('brewing')}${cell('enough', 8)}${cell('shelf full', 11)}${cell('no ingredients', 15)}${cell('no hands')}`);
  for (const [name, setUp] of examined) {
    const { jug, openMinutes } = run(setUp).diagnosis;
    const of = (state: JugState): string => share(jug[state], openMinutes);
    say(`${name.padEnd(12)}${cell(of('brewing'))}${cell(of('enoughCups'), 8)}${cell(of('shelfFull'), 11)}${cell(of('noIngredients'), 15)}${cell(of('noHands'))}`);
  }

  say('\nTHE WORKERS (share of opening hours; busy: everything but waiting and time off; Sam first, then the helpers)');
  say(`${'set-up'.padEnd(12)}${'who'.padEnd(9)}${DOINGS.map((d) => cell(d, 7)).join('')}${cell('busy', 7)}`);
  for (const [name, setUp] of examined) {
    const { workers, openMinutes } = run(setUp).diagnosis;
    workers.forEach((w, i) => {
      const busy = w.walk + w.fetch + w.brew + w.sell;
      say(`${(i === 0 ? name : '').padEnd(12)}${(i === 0 ? 'Sam' : `helper ${i}`).padEnd(9)}${DOINGS.map((d) => cell(share(w[d], openMinutes), 7)).join('')}${cell(share(busy, openMinutes), 7)}`);
    });
  }

  const file = `reports/balance${noNeighbour ? '-no-neighbour' : ''}.txt`;
  mkdirSync('reports', { recursive: true });
  writeFileSync(file, `${lines.join('\n')}\n`);
  // Not in the file: it would change on every run.
  const count = [...games.values()].reduce((n, played) => n + played.length, 0);
  console.log(`\n${count} games played in ${(playedIn / 1000).toFixed(1)}s (--threads ${threads}), written to ${file}`);
}

if (isMainThread) await report();
else parentPort?.postMessage(runTask(workerData as Task));
