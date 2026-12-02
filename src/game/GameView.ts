import type { Lemonade, Place, Villager } from './play/Lemonade';
import { ITEM_SIZE } from './play/balance';
import type { Item, Store } from './play/Storage';
import type { GameAssets } from './render/assets';
import type { Actor } from './render/SpriteRenderer';
import { ART_PER_WORLD } from './world/local/scale';
import { objectKind } from './world/local/vegetation';

const ART = 1 / ART_PER_WORLD;
/** Where the ripe lemons hang in a tree: art pixels right of and above the foot of the trunk. */
const LEMON_SPOTS: readonly [number, number][] = [[-4, 18], [2, 19], [-1, 15], [4, 15], [-5, 13], [0, 11]];
const LAMP = objectKind('lamp');
/** How one stored ingredient looks. */
const LOOK: Record<Item, string> = { lemons: 'lemon', sugar: 'sugar_bag', water: 'water_bucket' };

type RGB = readonly [number, number, number];
/** Light over the day: [minute, colour]. */
const DAYLIGHT: readonly [number, RGB][] = [
  [0, [0.3, 0.34, 0.58]],
  [5 * 60 + 30, [0.3, 0.34, 0.58]],
  [6 * 60 + 30, [0.88, 0.72, 0.66]],
  [8 * 60, [1, 1, 1]],
  [18 * 60 + 30, [1, 1, 1]],
  [20 * 60, [0.96, 0.7, 0.56]],
  [21 * 60 + 30, [0.3, 0.34, 0.58]],
  [24 * 60, [0.3, 0.34, 0.58]],
];

/** Colour the world is multiplied with at this time of day. */
export function daylight(minutes: number): RGB {
  for (let i = 1; i < DAYLIGHT.length; i++) {
    const [m1, c1] = DAYLIGHT[i];
    if (minutes > m1) continue;
    const [m0, c0] = DAYLIGHT[i - 1];
    const t = (minutes - m0) / Math.max(1, m1 - m0);
    return [c0[0] + (c1[0] - c0[0]) * t, c0[1] + (c1[1] - c0[1]) * t, c0[2] + (c1[2] - c0[2]) * t];
  }
  return DAYLIGHT[0][1];
}

/** What a click in the world hit. */
export type Pick = { kind: 'kid' } | { kind: 'villager'; villager: Villager } | { kind: 'place'; place: Place };

/**
 * The game as sprites: everybody who walks around, what they carry and feel, and every piece of the business
 * whose look follows the simulation (stand, crate, trees, well, stock, lamplight at night).
 */
export class GameView {
  private readonly assets: GameAssets;
  /** Lamps of the village, in cells. */
  private readonly lamps: { x: number; y: number }[] = [];

  constructor(assets: GameAssets, sim: Lemonade) {
    this.assets = assets;
    const size = Math.sqrt(sim.town.layout.cells.length);
    for (const [i, o] of sim.town.layout.objects) {
      if (o.kind === LAMP) this.lamps.push({ x: (i % size) + 0.5 + o.x, y: Math.floor(i / size) + 0.5 + o.y });
    }
  }

  actors(sim: Lemonade, time: number): Actor[] {
    const { town, kid } = sim;
    const sprite = this.assets.sprite;
    const actors: Actor[] = [];
    const wx = (x: number): number => town.worldX(x);
    const wy = (y: number): number => town.worldY(y);
    const put = (name: string, x: number, y: number, lift = 0, extra: Partial<Actor> = {}): void => {
      actors.push({ sprite: sprite(name), x, y, lift, ...extra });
    };
    /** Walk cycle: step, stand, step (mirrored), stand. */
    const walker = (name: string, x: number, y: number, stride: number, moving: boolean): void => {
      const phase = moving ? Math.floor(stride * 2.5) % 4 : 1;
      actors.push({ sprite: sprite(`${name}_${phase % 2 === 0 ? 'b' : 'a'}`), x: wx(x), y: wy(y), flip: phase === 2 });
    };

    // --- the kid, and what they carry ---
    if (!kid.inside) {
      walker('kid', kid.x, kid.y, kid.stride, kid.walking);
      const carried = sim.carrying();
      if (carried) put(`carry_${carried}`, wx(kid.x) + 4 * ART, wy(kid.y) + ART * 0.5, 6);
      if (kid.exhausted || kid.energy < 0.25) put('bubble_tired', wx(kid.x), wy(kid.y), 19, { overlay: true });
    }

    // --- villagers ---
    for (const v of sim.villagers) {
      if (v.state === 'home' || v.state === 'inside') continue;
      const x = v.x + v.offX;
      const y = v.y + (v.state === 'queue' ? 0 : v.offY);
      walker(`person_${v.look}`, x, y, v.stride, v.state === 'walk');
      if (v.drinking > 0) put('cup', wx(x) + 5 * ART, wy(y) + ART * 0.5, 7);
      if (v.mood) put(`bubble_${v.mood}`, wx(x), wy(y), 19, { overlay: true });
    }

    const home = town.home;
    // --- trees: the old one is part of the village, a planted one is drawn here; lemons on both ---
    sim.trees.forEach((t, i) => {
      const x = wx(t.cell.x + 0.5);
      const y = wy(t.cell.y + 0.8);
      if (i > 0) put(t.growing > 0 ? 'sapling' : 'lemon_tree_bare', x, y);
      for (let k = 0; k < t.ripe && k < LEMON_SPOTS.length; k++) put('lemon', x + LEMON_SPOTS[k][0] * ART, y + ART, LEMON_SPOTS[k][1] + 1);
    });

    // --- the yard well shows whether there is water ---
    put(sim.yardWell.water > 0 ? 'well_yard' : 'well_yard_dry', wx(home.well.x + 0.5), wy(home.well.y + 0.8));

    // --- the stand and what is on it ---
    const big = sim.built.stand;
    const sx = wx(home.stand.x + 0.5);
    const sy = wy(home.stand.y + 0.8);
    put(big ? 'stand_big' : 'lemonade_stand', sx, sy);
    const top = big ? 15 : 13;
    const front = sy + ART;
    const half = big ? 19 : 12;
    // The stand's grid as laid out, on the shelf behind the counter.
    this.storeActors(sim.stand, sx, sy - 14 * ART, top, 3, actors);
    const step = kid.steps[0];
    const brewing = !kid.walking && step?.kind === 'brew';
    if (sim.cups > 0 || brewing) put(sim.built.jug ? 'pitcher_big' : 'pitcher', sx + (big ? 3 : 1) * ART, front, top);
    if (brewing) put('spoon', sx + (big ? 5 : 3) * ART, front + ART, top + 6 + Math.round(Math.sin(time * 12) * 1.5));
    const cupSlots = big ? 8 : 4;
    for (let k = 0; k < Math.min(cupSlots, Math.ceil(sim.cups / 2)); k++) put('cup', sx + ((big ? 9 : 6) + k * 3) * ART, front, top);
    // A cup on its way over the table while serving.
    if (!kid.walking && step?.kind === 'serve' && kid.workTotal > 0 && kid.work > 0) {
      const slot = home.queue[0];
      const t = Math.min(1, kid.work / kid.workTotal);
      put('cup', wx(kid.x + (slot.x + 0.5 - kid.x) * t), front + ART, top + 2);
    }
    if (!sim.open) put('sign_closed', sx + (half + 6) * ART, sy + 2 * ART);

    // --- the storage crate, with its contents on top ---
    if (sim.built.shed) {
      const cx = wx(home.shed.x + 0.5);
      const cy = wy(home.shed.y + 0.8);
      put('storage_crate', cx, cy);
      this.storeActors(sim.shed, cx, cy + 0.5 * ART, 9, 2, actors);
    }

    // --- lamplight at night ---
    const dark = sim.minutes >= 20 * 60 || sim.minutes < 6 * 60 + 30;
    if (dark) for (const l of this.lamps) put('glow', wx(l.x), wy(l.y + 0.3), 0, { overlay: true });
    return actors;
  }

  /**
   * A storage grid drawn in the world: each thing where it lies in the grid, centred on x, the front row `lift`
   * art pixels up, every row further back `rowPx` higher.
   */
  private storeActors(store: Store, x: number, y: number, lift: number, rowPx: number, out: Actor[]): void {
    const cellPx = 3;
    for (const p of store.items) {
      const { w, h } = ITEM_SIZE[p.item];
      const ax = x + (-(store.w * cellPx) / 2 + (p.x + w / 2) * cellPx) * ART;
      const back = store.h - (p.y + h);
      // Back rows a hair further back, so they are drawn first.
      out.push({ sprite: this.assets.sprite(LOOK[p.item]), x: ax, y: y - back * 0.001, lift: lift + back * rowPx });
    }
  }

  /** What is under the point (cx, cy), given in cells: people first, then the things of the business. */
  pick(sim: Lemonade, cx: number, cy: number): Pick | null {
    const person = (x: number, y: number): boolean => Math.abs(cx - x) < 0.5 && cy > y - 1.6 && cy < y + 0.25;
    const k = sim.kid;
    if (!k.inside && person(k.x, k.y)) return { kind: 'kid' };
    let best: Villager | null = null;
    for (const v of sim.villagers) {
      if (v.state === 'home' || v.state === 'inside') continue;
      if (person(v.x + v.offX, v.y + (v.state === 'queue' ? 0 : v.offY))) best = v;
    }
    if (best) return { kind: 'villager', villager: best };
    const home = sim.town.home;
    /** A thing standing on `cell`: `w` cells wide either side, `h` cells tall. */
    const thing = (c: { x: number; y: number } | null, w: number, h: number): boolean =>
      c !== null && Math.abs(cx - (c.x + 0.5)) < w && cy < c.y + 1 && cy > c.y + 1 - h;
    if (thing(home.stand, sim.built.stand ? 1.4 : 1, 1.6)) return { kind: 'place', place: 'stand' };
    if (sim.built.shed && thing(home.shed, 0.8, 1.2)) return { kind: 'place', place: 'shed' };
    if (thing(home.well, 0.6, 1.6)) return { kind: 'place', place: 'yardWell' };
    if (thing(home.tree, 1, 3)) return { kind: 'place', place: 'tree0' };
    if (sim.trees.length > 1 && thing(home.tree2, 1, 3)) return { kind: 'place', place: 'tree1' };
    const layout = sim.town.layout;
    if (thing(layout.market, 1, 2)) return { kind: 'place', place: 'market' };
    if (thing(layout.well, 0.8, 1.7)) return { kind: 'place', place: 'squareWell' };
    return null;
  }
}
