import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import { test } from 'node:test';
import { MINUTES_PER_SECOND, type UpgradeId } from '@game/play/balance';
import type { Lemonade } from '@game/play/Lemonade';
import { chapterOf } from '@game/play/progression';
import { newGameFor } from '../scripts/headless';

/** Real seconds per simulation step: one game minute at speed 1. */
const STEP = 1 / MINUTES_PER_SECOND;
const SEEDS = ['sim-a', 'sim-b'];
const GOLDEN = new URL('./golden.json', import.meta.url);
const UPDATE = process.argv.includes('--update');

function maker(seed: string): () => Lemonade {
  const make = newGameFor(seed);
  assert.ok(make, `seed ${seed} has no village to play in`);
  return make;
}

/** A new game in which the player has mixed a first recipe, so the kid starts brewing. */
function newGame(make: () => Lemonade): Lemonade {
  const sim = make();
  sim.saveRecipe(0, { lemons: 1, sugar: 1, water: 2 });
  return sim;
}

function playUntilDay(sim: Lemonade, day: number): void {
  while (sim.day < day) sim.update(STEP, 1);
}

/** A game with everything in it: all upgrades, two helpers, buying, recipes and the girl next door. */
function fullGame(make: () => Lemonade): Lemonade {
  const sim = newGame(make);
  sim.money = 100_000;
  sim.jumpToChapter(chapterOf('people'));
  const upgrades: UpgradeId[] = ['jug', 'shelf', 'shed', 'tree', 'stand', 'lemonBuying'];
  for (const id of upgrades) sim.buildFree(id);
  sim.hire(sim.candidates.length - 1);
  sim.hire(0);
  return sim;
}

const digest = (sim: Lemonade): string => createHash('sha256').update(JSON.stringify(sim.save())).digest('hex');

/**
 * The whole state of a few games after some days, as a hash: any change in what the simulation does shows here.
 * A refactor must leave it alone; after a change that was meant, `npm test -- --update` writes the new hashes.
 */
test('the simulation plays out exactly as before', () => {
  const now: Record<string, string> = {};
  for (const seed of SEEDS) {
    const make = maker(seed);
    const fresh = newGame(make);
    playUntilDay(fresh, 4);
    now[`${seed} from the start, day 4`] = digest(fresh);
    const full = fullGame(make);
    playUntilDay(full, 5);
    now[`${seed} with everything, day 5`] = digest(full);
  }
  if (UPDATE) {
    writeFileSync(GOLDEN, `${JSON.stringify(now, null, 2)}\n`);
    return;
  }
  assert.deepEqual(now, JSON.parse(readFileSync(GOLDEN, 'utf8')));
});

test('a saved game continues exactly as the game it was saved from', () => {
  const make = maker(SEEDS[0]);
  const played = fullGame(make);
  // Mid-afternoon of day 3: people on their way, in line and at work.
  playUntilDay(played, 3);
  while (played.minutes < 15 * 60) played.update(STEP, 1);
  const loaded = make();
  loaded.load(JSON.parse(JSON.stringify(played.save())));
  assert.equal(JSON.stringify(loaded.save()), JSON.stringify(played.save()));
  playUntilDay(played, 5);
  playUntilDay(loaded, 5);
  assert.equal(digest(loaded), digest(played));
});

test('the books of a day add up', () => {
  const sim = fullGame(maker(SEEDS[1]));
  playUntilDay(sim, 4);
  assert.equal(sim.history.length, 3);
  for (const day of sim.history) {
    assert.ok(day.sold > 0, `nothing sold on day ${day.day}`);
    assert.equal(day.revenue, day.sold * sim.price);
    assert.ok(day.tips >= 0 && day.supplies >= 0 && day.wages >= 0);
  }
  assert.ok(sim.workers.every((w) => w.steps.length > 0), 'every worker always has something to do');
  assert.ok(sim.villagers.every((v) => v.liking >= -1 && v.liking <= 1 && v.thirst >= 0 && v.thirst <= 1));
});
