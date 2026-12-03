import assert from 'node:assert/strict';
import { test } from 'node:test';
import { Town } from '@game/play/Town';
import { villageOf } from '../scripts/headless';

test('towns on the same ground share ways only while the same cells are blocked', () => {
  const village = villageOf('sim-a');
  assert.ok(village);
  const { layout, ground } = village;
  const home = layout.home;
  assert.ok(home);
  const make = (): Town => new Town(layout, home, ground);
  const open = make();
  const built = make();
  const from = open.index(home.door);
  const to = open.index(home.queue[home.queue.length - 1]);

  const way = open.path(from, to);
  assert.ok(way && way.length > 2, 'there is a way from the door to the end of the line');
  assert.equal(make().path(from, to), way, 'another town on the same ground gets the way found before');

  // Something built in the middle of that way: this town walks round it, the other still walks through.
  const inTheWay = way[Math.floor(way.length / 2)];
  built.block({ x: built.cellX(inTheWay), y: built.cellY(inTheWay) });
  const round = built.path(from, to);
  assert.ok(round === null || !round.includes(inTheWay), 'the blocked cell is not walked on');
  assert.deepEqual(open.path(from, to), way);
  assert.equal(built.walkableCell({ x: built.cellX(inTheWay), y: built.cellY(inTheWay) }), false);
  assert.equal(ground.cost[inTheWay] > 0, true, 'the ground itself is not changed by building on it');
});
