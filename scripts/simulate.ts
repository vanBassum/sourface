/**
 * Balance check without the game: plays the lemonade simulation headless, day after day, in a few villages, and
 * writes a report of what it measured to the terminal and to reports/, kept in git so a change in balance shows as a
 * change in the file.
 *
 *   npm run simulate   what upgrades and helpers do once everything can be built    reports/balance.txt
 *   npm run baseline   how every chapter plays, with what it brings                 reports/chapters.txt
 *
 * `-- --days 12 --seeds a,b,c,d --threads 8` changes what is run; `-- --no-neighbour` keeps the girl next door in
 * bed, to see what her salt costs (written to a file of its own, `-no-neighbour`).
 *
 * The games do not depend on each other, so they are played on several processor cores at once: this file is both
 * the main thread (which hands out the work and writes the report) and its workers (which do it); see the end.
 * What a game is played with and what is measured is in sim/play.ts, the reports are in sim/*Report.ts.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { availableParallelism } from 'node:os';
import { Worker as Thread, isMainThread, parentPort, workerData } from 'node:worker_threads';
import { type Village, newGame, villageOf } from './headless';
import { balanceSetUps, writeBalance } from './sim/balanceReport';
import { chapterSetUps, writeChapters } from './sim/chapterReport';
import { type Options, type Played, type Result, type SetUp, keyOf, play, summarise } from './sim/play';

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

// --- the main thread ---

function arg(name: string, fallback: string): string {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 && process.argv[i + 1] ? process.argv[i + 1] : fallback;
}

const REPORTS = {
  balance: { setUps: balanceSetUps, write: writeBalance },
  chapters: { setUps: chapterSetUps, write: writeChapters },
};

async function main(): Promise<void> {
  const name = arg('report', 'balance');
  if (name !== 'balance' && name !== 'chapters') throw new Error(`--report is balance or chapters, not ${name}`);
  const report = REPORTS[name];
  const days = Number(arg('days', '12'));
  const seeds = arg('seeds', 'sim-a,sim-b,sim-c,sim-d,sim-e,sim-f,sim-g,sim-h').split(',');
  const noNeighbour = process.argv.includes('--no-neighbour');
  // Half the logical processors: more threads than cores to run them at full speed only slow each other down.
  const threads = Number(arg('threads', String(Math.ceil(availableParallelism() / 2))));

  // Every set-up once: a report may ask for the same one under two names.
  const setUps = [...new Map(report.setUps().map((s) => [keyOf(s), s])).values()];
  const t0 = performance.now();
  const { villages, games } = await playAll(seeds, setUps, { days, noNeighbour }, threads);
  const playedIn = performance.now() - t0;
  if (villages === 0) throw new Error(`None of the seeds ${seeds.join(', ')} has a village to play in.`);
  const results = new Map([...games].map(([key, played]) => [key, summarise(played)]));
  const run = (setUp: SetUp): Result => {
    const result = results.get(keyOf(setUp));
    if (!result) throw new Error(`The report asks for a set-up it did not list: ${keyOf(setUp)}`);
    return result;
  };

  const lines: string[] = [];
  const say = (text: string): void => {
    console.log(text);
    lines.push(...text.split('\n'));
  };
  report.write(run, say, { villages, days, noNeighbour });

  const file = `reports/${name}${noNeighbour ? '-no-neighbour' : ''}.txt`;
  mkdirSync('reports', { recursive: true });
  writeFileSync(file, `${lines.join('\n')}\n`);
  // Not in the file: it would change on every run.
  const count = [...games.values()].reduce((n, played) => n + played.length, 0);
  console.log(`\n${count} games played in ${(playedIn / 1000).toFixed(1)}s (--threads ${threads}), written to ${file}`);
}

if (isMainThread) await main();
else parentPort?.postMessage(runTask(workerData as Task));
