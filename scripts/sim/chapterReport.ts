/**
 * How every chapter plays as the game is now: a baseline to balance from. Each chapter is played on its own, with
 * only what it and the chapters before it bring: without any upgrade, with every upgrade of the earlier chapters
 * ("arrives": a player who bought all there was), then with the chapter's own upgrades added one by one; where there
 * is staff, with helpers too. Written to reports/chapters.txt.
 */
import { UPGRADE_IDS, type UpgradeId } from '@game/play/balance';
import { CHAPTERS, UPGRADES, chapterOf, isUpgrade } from '@game/play/progression';
import type { JugState, Result, SetUp } from './play';
import { type About, cell, cups, dollars, share, signed } from './table';

/**
 * Cups a day each chapter should get the player to, and the days an upgrade should take to earn its price back.
 * Proposed starting points for balancing, not decided: the report only holds the game up against them.
 */
const TARGET_CUPS = [10, 20, 40, 80];
const PAYBACK_DAYS = { from: 3, to: 10 };

/** Upgrades that only show things: they change nothing a day can measure. */
const SHOWS_ONLY: readonly UpgradeId[] = ['finances', 'marketResearch'];
const SHORT: Record<UpgradeId, string> = { jug: 'jug', shelf: 'shelf', shed: 'crate', tree: 'tree', stand: 'stand', yardWell: 'well', sign: 'sign', lemonBuying: 'lemons', finances: 'finances', marketResearch: 'research' };
const HELPERS = [1, 2, 3];

/** The upgrades chapter `chapter` (0-based) brings that change what the business can do. */
const upgradesOf = (chapter: number): UpgradeId[] => CHAPTERS[chapter].items.filter(isUpgrade).filter((id) => !SHOWS_ONLY.includes(id));

/** A row of a chapter's tables; `adds`: the upgrade it shows, bought on top of the set-up `over` (which holds what it requires). */
interface Row {
  name: string;
  setUp: SetUp;
  adds?: { id: UpgradeId; over: SetUp };
}

/** The set-ups of one chapter, named as its tables show them. */
function rowsOf(chapter: number): Row[] {
  const earlier = UPGRADE_IDS.filter((id) => chapterOf(id) < chapter && !SHOWS_ONLY.includes(id));
  const at = (build: readonly UpgradeId[], helpers = 0): SetUp => ({ chapter, build, helpers });
  const rows: Row[] = [{ name: 'nothing', setUp: at([]) }];
  if (earlier.length > 0) rows.push({ name: 'arrives', setUp: at(earlier) });
  // The chapter's own upgrades one after another, in the order progression.yaml lists them: each is bought on top of
  // the ones before it (and what it requires), as a player who buys them in that order would.
  let bought = earlier;
  for (const id of upgradesOf(chapter)) {
    const required = UPGRADES[id].requires;
    const under = required && !bought.includes(required) ? [...bought, required] : bought;
    bought = [...under, id];
    rows.push({ name: `+ ${SHORT[id]}`, setUp: at(bought), adds: { id, over: at(under) } });
  }
  if (chapter >= chapterOf('people')) {
    for (const helpers of HELPERS) {
      if (earlier.length > 0) rows.push({ name: `arrives + ${helpers}`, setUp: at(earlier, helpers) });
      rows.push({ name: `all + ${helpers}`, setUp: at(bought, helpers) });
    }
    // One helper of each kind looking for work: what experience is worth against the wage it asks.
    rows.push({ name: 'all + 1 new', setUp: { ...at(bought, 1), hire: 0 } });
    rows.push({ name: 'all + 1 some', setUp: { ...at(bought, 1), hire: 1 } });
    // Demand is far above what is sold: a player charges more, which is what pays the wages.
    for (const helpers of [0, 1, 2]) rows.push({ name: `all+${helpers} 70c`, setUp: { ...at(bought, helpers), price: 70 } });
  }
  return rows;
}

/** The chapters that have a target: the last one of the game has no objectives yet. */
const chapters = (): number[] => TARGET_CUPS.map((_, chapter) => chapter).filter((chapter) => chapter < CHAPTERS.length);

export function chapterSetUps(): SetUp[] {
  return chapters().flatMap((chapter) => rowsOf(chapter).map((row) => row.setUp));
}

/**
 * What held the day back most: the reason the jug stood still, if it did so a fair part of the opening hours;
 * otherwise the line (customers who found it full or left it), if that turned a fair share of them away; otherwise
 * there were cups ready and nobody else to sell them to.
 */
function limitOf(r: Result): string {
  const { jug, openMinutes } = r.diagnosis;
  const reasons: [JugState, string][] = [['shelfFull', 'shelf full'], ['noIngredients', 'no ingredients'], ['noHands', 'no hands']];
  const [state, name] = reasons.reduce((a, b) => (jug[b[0]] > jug[a[0]] ? b : a));
  if (jug[state] / openMinutes >= 0.15) return name;
  return (r.lineFull + r.leftLine) / r.wanted >= 0.08 ? 'the line' : 'demand';
}

export function writeChapters(run: (setUp: SetUp) => Result, say: (text: string) => void, about: About): void {
  say(`BASELINE PER CHAPTER. ${about.villages} villages, days 2-${about.days}${about.noNeighbour ? ', no girl next door' : ''}, price 50c, the best recipe once recipes can be made. Per day.`);
  say('Money is no object and upgrades are free: the numbers show what a set-up does, not whether the player can pay for it.');
  say(`Targets (cups a day per chapter, upgrades paying back in ${PAYBACK_DAYS.from}-${PAYBACK_DAYS.to} days) are proposed, not decided.`);
  say('"arrives": every upgrade of the earlier chapters. "wanted": everyone who came for a cup. "best": the best single day.');

  for (const chapter of chapters()) {
    const rows = rowsOf(chapter);
    const target = TARGET_CUPS[chapter];
    const sugar = chapter >= chapterOf('supplies') ? 'sugar is bought' : "mum's sugar is free";
    const recipe = chapter >= chapterOf('recipe') ? 'best recipe, taste counts' : 'the first recipe, taste does not count';
    say(`\n\nCHAPTER ${chapter + 1}: ${CHAPTERS[chapter].title.toUpperCase()} (target ${target} cups)`);
    say(`${recipe}; ${sugar}. The game asks: ${CHAPTERS[chapter].objectives.map((o) => o.text).join('; ') || 'nothing yet'}.`);

    say(`\n${'set-up'.padEnd(13)}${cell('cups')}${cell('of target', 10)}${cell('best', 6)}${cell('profit')}${cell('wanted')}${cell('unmet', 7)}${cell('sold out')}${cell('too dear')}${cell('left line', 10)}${cell('line full', 10)}`);
    for (const { name, setUp } of rows) {
      const r = run(setUp);
      say(
        `${name.padEnd(13)}${cell(cups(r.cups))}${cell(share(r.cups, target), 10)}${cell(String(r.bestDay), 6)}${cell(dollars(r.profit))}${cell(cups(r.wanted))}${cell(share(r.wanted - r.cups, r.wanted), 7)}` +
          `${cell(cups(r.soldOut))}${cell(cups(r.tooDear))}${cell(cups(r.leftLine), 10)}${cell(cups(r.lineFull), 10)}`,
      );
    }

    say(`\n${'set-up'.padEnd(13)}${cell('jug: brews', 11)}${cell('enough', 8)}${cell('shelf full', 11)}${cell('no ingr.')}${cell('no hands')}  ${'limit'.padEnd(15)}${cell('Sam: walk', 10)}${cell('fetch', 7)}${cell('brew', 6)}${cell('sell', 6)}${cell('wait', 6)}${cell('helpers busy', 14)}`);
    for (const { name, setUp } of rows) {
      const r = run(setUp);
      const { jug, openMinutes, workers } = r.diagnosis;
      const of = (state: JugState): string => share(jug[state], openMinutes);
      const [sam, ...helpers] = workers;
      const helpersBusy = helpers.reduce((n, w) => n + w.walk + w.fetch + w.brew + w.sell, 0);
      say(
        `${name.padEnd(13)}${cell(of('brewing'), 11)}${cell(of('enoughCups'), 8)}${cell(of('shelfFull'), 11)}${cell(of('noIngredients'))}${cell(of('noHands'))}  ${limitOf(r).padEnd(15)}` +
          `${cell(share(sam.walk, openMinutes), 10)}${cell(share(sam.fetch, openMinutes), 7)}${cell(share(sam.brew, openMinutes), 6)}${cell(share(sam.sell, openMinutes), 6)}${cell(share(sam.wait, openMinutes), 6)}` +
          `${cell(helpers.length > 0 ? share(helpersBusy, openMinutes * helpers.length) : '-', 14)}`,
      );
    }

    const added = rows.filter((row) => row.adds !== undefined);
    if (added.length > 0) {
      say(`\n${'new upgrade'.padEnd(13)}${cell('Δ cups')}${cell('Δ profit')}${cell('price')}${cell('pays back', 11)}  within ${PAYBACK_DAYS.from}-${PAYBACK_DAYS.to} days?`);
      for (const { adds, setUp } of added) {
        if (!adds) continue;
        const { id, over } = adds;
        const base = run(over);
        const r = run(setUp);
        const extra = r.profit - base.profit;
        const days = extra > 0 ? Math.ceil(UPGRADES[id].cost / extra) : Infinity;
        const verdict = days < PAYBACK_DAYS.from ? 'faster' : days <= PAYBACK_DAYS.to ? 'yes' : 'no';
        say(`${SHORT[id].padEnd(13)}${cell(signed(r.cups - base.cups, cups))}${cell(signed(extra, dollars))}${cell(dollars(UPGRADES[id].cost))}${cell(Number.isFinite(days) ? `${days} days` : 'never', 11)}  ${verdict}`);
      }
    }

    const staffed = rows.filter((row) => row.setUp.helpers > 0);
    if (staffed.length > 0) {
      say(`\n${'staff'.padEnd(13)}${cell('Δ cups')}${cell('Δ profit')}${cell('wages')}  against the same upgrades without helpers ("new": a beginner, "some": some experience, else the most experienced)`);
      for (const { name, setUp } of staffed) {
        const alone = run({ ...setUp, helpers: 0, hire: undefined });
        const r = run(setUp);
        say(`${name.padEnd(13)}${cell(signed(r.cups - alone.cups, cups))}${cell(signed(r.profit - alone.profit, dollars))}${cell(dollars(r.wages))}`);
      }
      // What the chapter's own upgrades are worth to a business with staff: some only pay off with more hands.
      const price = added.reduce((sum, row) => sum + (row.adds ? UPGRADES[row.adds.id].cost : 0), 0);
      const own = staffed.filter((row) => row.name.startsWith('all') && row.setUp.hire === undefined && row.setUp.price === undefined);
      if (added.length > 0 && own.length > 0) {
        say(`\n${'upgrades'.padEnd(13)}${cell('Δ cups')}${cell('Δ profit')}${cell('price')}${cell('pays back', 11)}  the chapter's upgrades together, against "arrives" with as many helpers`);
        for (const { name, setUp } of own) {
          const without = run({ ...setUp, build: setUp.build.filter((id) => chapterOf(id) < chapter) });
          const r = run(setUp);
          const extra = r.profit - without.profit;
          const days = extra > 0 ? Math.ceil(price / extra) : Infinity;
          say(`${name.padEnd(13)}${cell(signed(r.cups - without.cups, cups))}${cell(signed(extra, dollars))}${cell(dollars(price))}${cell(Number.isFinite(days) ? `${days} days` : 'never', 11)}`);
        }
      }
    }
  }
}
