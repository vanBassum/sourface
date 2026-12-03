import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ITEM_SIZE } from '@game/play/balance';
import { Store, type Stored } from '@game/play/Storage';

const area = (item: Stored): number => ITEM_SIZE[item].w * ITEM_SIZE[item].h;

test('a store counts what goes in and out', () => {
  const s = new Store(4, 4);
  assert.equal(s.add('lemons'), true);
  assert.equal(s.add('lemons'), true);
  assert.equal(s.add('sugar'), true);
  assert.deepEqual({ ...s.stock }, { lemons: 2, sugar: 1, water: 0, cup: 0 });
  assert.equal(s.used, 2 * area('lemons') + area('sugar'));
  assert.equal(s.remove('lemons'), true);
  assert.equal(s.remove('water'), false);
  assert.equal(s.stock.lemons, 1);
  assert.equal(s.items.length, 2);
});

test('a store refuses what does not fit, and spaceFor says how much does', () => {
  const s = new Store(3, 2);
  const room = s.spaceFor('lemons');
  assert.equal(room, Math.floor(3 / ITEM_SIZE.lemons.w) * Math.floor(2 / ITEM_SIZE.lemons.h));
  for (let k = 0; k < room; k++) assert.equal(s.add('lemons'), true);
  assert.equal(s.add('lemons'), false);
  assert.equal(s.spaceFor('lemons'), 0);
  assert.equal(s.stock.lemons, room);
});

test('things never overlap, also after tidying and resizing', () => {
  const s = new Store(4, 3);
  for (const item of ['lemons', 'water', 'lemons', 'sugar', 'lemons', 'water', 'sugar'] as const) s.add(item);
  s.remove('lemons');
  s.add('water');
  s.resize(5, 4);
  const taken = new Set<number>();
  for (const p of s.items) {
    const { w, h } = ITEM_SIZE[p.item];
    assert.ok(p.x >= 0 && p.y >= 0 && p.x + w <= s.w && p.y + h <= s.h, 'inside the grid');
    for (let y = p.y; y < p.y + h; y++) {
      for (let x = p.x; x < p.x + w; x++) {
        assert.ok(!taken.has(y * s.w + x), 'cell taken twice');
        taken.add(y * s.w + x);
      }
    }
  }
  assert.equal(taken.size, s.used);
});

test('load puts everything back where it lay', () => {
  const a = new Store(4, 4);
  for (const item of ['water', 'lemons', 'sugar', 'cup'] as const) a.add(item);
  const b = new Store(1, 1);
  b.load(a.w, a.h, JSON.parse(JSON.stringify(a.items)));
  assert.deepEqual(b.items, a.items);
  assert.deepEqual({ ...b.stock }, { ...a.stock });
  assert.equal(b.spaceFor('water'), a.spaceFor('water'));
});

test('holds and canSwap look at an empty or changed grid', () => {
  const s = new Store(2, 2);
  const room = s.spaceFor('lemons');
  assert.equal(s.holds({ lemons: room }), true);
  assert.equal(s.holds({ lemons: room + 1 }), false);
  s.add('lemons');
  assert.equal(s.canSwap({ lemons: 2 }, {}), false);
  assert.equal(s.canSwap({ lemons: 1 }, { lemons: 1 }), true);
});
