/**
 * What upgrades and helpers do in the chapter that brings staff (everything can be built, sugar is bought): each
 * upgrade alone (with the one it requires), every pair of upgrades (do they help each other, or does one make the other
 * useless?), helpers with and without upgrades, and where the day goes. Written to reports/balance.txt.
 */
import type { UpgradeId } from '@game/play/balance';
import { CHAPTERS, UPGRADES, chapterOf } from '@game/play/progression';
import { DOINGS, type JugState, type Result, type SetUp } from './play';
import { type About, cell, cups, dollars, share, signed } from './table';

/** The upgrades that change what the business can do (finances and market research only show things). */
const UPGRADE_LIST: readonly UpgradeId[] = ['jug', 'shelf', 'shed', 'tree', 'stand', 'yardWell', 'sign', 'lemonBuying'];
const SHORT: Record<string, string> = { jug: 'jug', shelf: 'shelf', shed: 'crate', tree: 'tree', stand: 'stand', yardWell: 'well', sign: 'sign', lemonBuying: 'lemons' };
const CHAPTER = chapterOf('people');
const HELPERS = [0, 1, 2, 3];

const none: SetUp = { chapter: CHAPTER, build: [], helpers: 0 };
const all: SetUp = { chapter: CHAPTER, build: UPGRADE_LIST, helpers: 0 };
const alone = (id: UpgradeId): SetUp => ({ ...none, build: [id] });
const pair = (a: UpgradeId, b: UpgradeId): SetUp => ({ ...none, build: [a, b] });

export function balanceSetUps(): SetUp[] {
  return [
    none,
    ...UPGRADE_LIST.map(alone),
    ...UPGRADE_LIST.flatMap((a) => UPGRADE_LIST.filter((b) => b !== a).map((b) => pair(a, b))),
    ...HELPERS.flatMap((helpers) => [{ ...none, helpers }, { ...all, helpers }]),
  ];
}

export function writeBalance(run: (setUp: SetUp) => Result, say: (text: string) => void, about: About): void {
  const bare = run(none);
  say(`${about.villages} villages, days 2-${about.days}${about.noNeighbour ? ', no girl next door' : ''}, chapter "${CHAPTERS[CHAPTER].title}", best recipe, price 50c. Per day.\n`);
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
  say(`${'set-up'.padEnd(12)}${cell('sold')}${cell('sold out')}${cell('too dear')}${cell('left line', 10)}${cell('line full', 10)}${cell('unmet')}`);
  for (const [name, setUp] of examined) {
    const r = run(setUp);
    say(`${name.padEnd(12)}${cell(cups(r.cups))}${cell(cups(r.soldOut))}${cell(cups(r.tooDear))}${cell(cups(r.leftLine), 10)}${cell(cups(r.lineFull), 10)}${cell(share(r.wanted - r.cups, r.wanted))}`);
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
}
