import type { Lemonade, Place, Villager } from './play/Lemonade';
import { ITEM_SIZE } from './play/balance';
import type { Store, Stored } from './play/Storage';
import type { GameAssets } from './render/assets';
import type { Actor } from './render/SpriteRenderer';
import { ART_PER_WORLD } from './world/local/scale';
import { objectKind } from './world/local/vegetation';

const ART = 1 / ART_PER_WORLD;
/** Counter of each stand (see scripts/assets/iso-models.ts), art pixels: width, depth (back from the front edge), height. */
const STAND = { small: { w: 28, d: 10, h: 12 }, big: { w: 40, d: 12, h: 14 } } as const;
/** The storage crate: inside width and depth, and the height its contents rest at. */
const CRATE = { w: 20, d: 10, h: 9 } as const;

/** Where the ripe lemons hang in a tree: art pixels right of and above the foot of the trunk. */
const LEMON_SPOTS: readonly [number, number][] = [[-4, 18], [2, 19], [-1, 15], [4, 15], [-5, 13], [0, 11]];
const LAMP = objectKind('lamp');
/** How one stored ingredient looks. */
const LOOK: Record<Stored, string> = { lemons: 'lemon', sugar: 'sugar_bag', water: 'water_bucket', cup: 'cup' };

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
      if (carried) put(`carry_${carried}`, wx(kid.x), wy(kid.y), 6, { shift: 4, bias: 0.5 });
      if (kid.exhausted || kid.energy < 0.25) put('bubble_tired', wx(kid.x), wy(kid.y), 19, { overlay: true });
    }

    // --- villagers ---
    for (const v of sim.villagers) {
      if (v.state === 'home' || v.state === 'inside') continue;
      const x = v.x + v.offX;
      const y = v.y + (v.state === 'queue' ? 0 : v.offY);
      walker(`person_${v.look}`, x, y, v.stride, v.state === 'walk');
      if (v.drinking > 0) put('cup', wx(x), wy(y), 7, { shift: 5, bias: 0.5 });
      if (v.mood) put(`bubble_${v.mood}`, wx(x), wy(y), 19, { overlay: true });
    }

    const home = town.home;
    // --- trees: the old one is part of the village, a planted one is drawn here; lemons on both ---
    sim.trees.forEach((t, i) => {
      const x = wx(t.cell.x + 0.5);
      const y = wy(t.cell.y + 0.8);
      if (i > 0) put(t.growing > 0 ? 'sapling' : 'lemon_tree_bare', x, y);
      for (let k = 0; k < t.ripe && k < LEMON_SPOTS.length; k++) put('lemon', x, y, LEMON_SPOTS[k][1], { shift: LEMON_SPOTS[k][0], bias: 1 });
    });

    // --- the yard well shows whether there is water ---
    put(sim.yardWell.water > 0 ? 'well_yard' : 'well_yard_dry', wx(home.well.x + 0.5), wy(home.well.y + 0.8));

    // --- the stand and what is on it (the anchor is the middle of the counter's front edge) ---
    const big = sim.built.stand;
    const counter = big ? STAND.big : STAND.small;
    const sx = wx(home.stand.x + 0.5);
    const sy = wy(home.stand.y + 0.8);
    put(big ? 'stand_big' : 'lemonade_stand', sx, sy);
    // The stand's grid as laid out, at the back of the counter; poured cups in a row along its front.
    this.storeActors(sim.stand, sx, sy - 3 * ART, counter.h, counter.w - 6, counter.d - 4, actors);
    this.storeActors(sim.output, sx, sy - 1.5 * ART, counter.h, counter.w - 6, 1, actors);
    const step = kid.steps[0];
    const brewing = !kid.walking && step?.kind === 'brew';
    const jugX = sx + (counter.w / 2 - 4) * ART;
    if (sim.cups > 0 || brewing) put(sim.built.jug ? 'pitcher_big' : 'pitcher', jugX, sy - 2 * ART, counter.h);
    if (brewing) put('spoon', jugX + 2 * ART, sy - 1 * ART, counter.h + 6 + Math.round(Math.sin(time * 12) * 1.5));
    // A cup on its way over the counter while serving.
    if (!kid.walking && step?.kind === 'serve' && kid.workTotal > 0 && kid.work > 0) {
      const slot = home.queue[0];
      const t = Math.min(1, kid.work / kid.workTotal);
      put('cup', wx(kid.x + (slot.x + 0.5 - kid.x) * t), sy - (1 - t) * counter.d * ART, counter.h + 2);
    }
    if (!sim.open) put('sign_closed', sx + (counter.w / 2 + 6) * ART, sy + 2 * ART);

    // --- the storage crate, with its contents on top ---
    if (sim.built.shed) {
      const cx = wx(home.shed.x + 0.5);
      const cy = wy(home.shed.y + 0.8);
      put('storage_crate', cx, cy);
      this.storeActors(sim.shed, cx, cy - ART, CRATE.h, CRATE.w, CRATE.d, actors);
    }

    // --- lamplight at night ---
    const dark = sim.minutes >= 20 * 60 || sim.minutes < 6 * 60 + 30;
    if (dark) for (const l of this.lamps) put('glow', wx(l.x), wy(l.y + 0.3), 0, { overlay: true });
    return actors;
  }

  /**
   * A storage grid laid out on a surface `lift` art pixels up: the grid fills `width` art pixels east-west centred on
   * world point (x, y), its front row on that point and its back row `depth` art pixels further north.
   */
  private storeActors(store: Store, x: number, y: number, lift: number, width: number, depth: number, out: Actor[]): void {
    const cellX = Math.min(3, width / store.w);
    const cellY = store.h > 1 ? depth / (store.h - 1) : 0;
    for (const p of store.items) {
      const { w, h } = ITEM_SIZE[p.item];
      const along = -(store.w * cellX) / 2 + (p.x + w / 2) * cellX;
      const back = store.h - (p.y + h);
      out.push({ sprite: this.assets.sprite(LOOK[p.item]), x: x + along * ART, y: y - back * cellY * ART, lift });
    }
  }

  /**
   * What is under the pointer: people first, then the things of the business.
   * `at` gives where a point (in cells) is on screen relative to the pointer, in art pixels.
   */
  pick(sim: Lemonade, at: (cx: number, cy: number) => { x: number; y: number }): Pick | null {
    /** Whether the pointer is in the box `w` art pixels either side of the point, `up` above and `down` below it. */
    const box = (x: number, y: number, w: number, up: number, down: number): boolean => {
      const p = at(x, y);
      return Math.abs(p.x) < w && p.y > -down && p.y < up;
    };
    const person = (x: number, y: number): boolean => box(x, y, 7, 26, 4);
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
      c !== null && box(c.x + 0.5, c.y + 0.8, w * 16, (h - 0.2) * 16, 4);
    if (thing(home.stand, sim.built.stand ? 1.7 : 1.3, sim.built.stand ? 2.6 : 2.1)) return { kind: 'place', place: 'stand' };
    if (sim.built.shed && thing(home.shed, 1.1, 1.2)) return { kind: 'place', place: 'shed' };
    if (thing(home.well, 0.6, 1.6)) return { kind: 'place', place: 'yardWell' };
    if (thing(home.tree, 1, 3)) return { kind: 'place', place: 'tree0' };
    if (sim.trees.length > 1 && thing(home.tree2, 1, 3)) return { kind: 'place', place: 'tree1' };
    const layout = sim.town.layout;
    if (thing(layout.market, 1, 2)) return { kind: 'place', place: 'market' };
    if (thing(layout.well, 0.8, 1.7)) return { kind: 'place', place: 'squareWell' };
    return null;
  }
}
