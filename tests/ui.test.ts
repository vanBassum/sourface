import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';
import { test } from 'node:test';
import type { UpgradeId } from '@game/play/balance';
import { chapterOf } from '@game/play/progression';
import { DevelopmentWindow } from '@game/ui/DevelopmentWindow';
import { InsightsWindow } from '@game/ui/InsightsWindow';
import { PeopleWindow } from '@game/ui/PeopleWindow';
import { RecipeWorkshop } from '@game/ui/RecipeWorkshop';
import { StandWindow } from '@game/ui/StandWindow';
import { SupplyWindow } from '@game/ui/SupplyWindow';
import { newGameFor } from '../scripts/headless';

/** `--dump-ui <file>` writes the windows' HTML there, to compare by hand before and after a change to the interface. */
const dumpTo = process.argv.includes('--dump-ui') ? process.argv[process.argv.indexOf('--dump-ui') + 1] : null;

test('every window draws itself for a game in full swing, with a button to close it', () => {
  const make = newGameFor('sim-a');
  assert.ok(make);
  const sim = make();
  sim.money = 100_000;
  sim.jumpToChapter(chapterOf('people'));
  const upgrades: UpgradeId[] = ['jug', 'shed', 'finances', 'marketResearch'];
  for (const id of upgrades) sim.buildFree(id);
  sim.hire(0);
  while (sim.day < 2 || sim.minutes < 13 * 60) sim.update(0.5, 1);

  const workshop = new RecipeWorkshop();
  workshop.reset(sim);
  const hiring = new PeopleWindow();
  hiring.act('p-tab', 'hire');
  const windows: Record<string, string> = {
    stand: new StandWindow().html(sim),
    recipe: workshop.html(sim),
    team: new PeopleWindow().html(sim),
    hire: hiring.html(sim),
    supplies: new SupplyWindow().html(sim),
    insights: new InsightsWindow().html(sim),
    development: new DevelopmentWindow().html(sim),
  };
  for (const [name, html] of Object.entries(windows)) {
    assert.ok(html.length > 200, `${name} is empty`);
    assert.equal(html.split('data-a="close"').length - 1, 1, `${name} needs exactly one close button`);
    assert.ok(!html.includes('undefined') && !html.includes('NaN'), `${name} shows undefined or NaN`);
  }
  if (dumpTo) writeFileSync(dumpTo, Object.entries(windows).map(([name, html]) => `== ${name}\n${html.replaceAll('><', '>\n<')}`).join('\n'));
});
