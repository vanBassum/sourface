import type { Lemonade } from './play/Lemonade';
import type { Neighbour } from './play/Neighbour';
import type { Villager } from './play/VillageLife';
import { type Place, type Worker, carriedAs } from './play/Worker';
import { ITEM_SIZE, NIGHT_UNTIL, SUN_DOWN } from './play/balance';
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
/** Frames `roof_paint_1..n` of NO SUGAR! on the home's roof (see scripts/assets/iso-models.ts). */
const PAINT_LETTERS = 8;
/** Mum painting her roof: seconds from when she sets out, and how high (art pixels) she stands on the roof. */
const MUM = { climbFrom: 2, paintFrom: 6, paintUntil: 14, walkIn: 17.5, done: 19.5, roofLift: 30 } as const;
/** How one stored ingredient looks. */
const LOOK: Record<Stored, string> = { lemons: 'lemon', sugar: 'sugar_bag', water: 'water_bucket', cup: 'cup' };

/** Where a worker is drawn, in cells: employees stand a little aside of the `owner`, so two at the same spot do not overlap. */
export function workerSpot(w: Worker, owner: boolean): { x: number; y: number } {
  return owner ? { x: w.x, y: w.y } : { x: w.x + 0.45, y: w.y - 0.2 };
}

/** Where a villager out of doors stands, in cells; in line they stand straight behind each other. */
export function villagerSpot(v: Villager): { x: number; y: number } {
  return { x: v.x + v.offX, y: v.y + (v.state === 'queue' ? 0 : v.offY) };
}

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
export type Pick = { kind: 'worker'; worker: Worker } | { kind: 'villager'; villager: Villager } | { kind: 'place'; place: Place };

/**
 * The game as sprites: everybody who walks around, what they carry and feel, and every piece of the business
 * whose look follows the simulation (stand, crate, trees, well, stock, lamplight at night).
 */
export class GameView {
  private readonly assets: GameAssets;
  /** Lamps of the village, in cells. */
  private readonly lamps: { x: number; y: number }[] = [];
  /** Whether mum still gave her sugar away at some point while this view was showing. */
  private mumWasGiving = false;
  /** When (in `time`) mum set out to paint her roof; null if that was not seen (before, or not yet). */
  private paintStart: number | null = null;

  constructor(assets: GameAssets, sim: Lemonade) {
    this.assets = assets;
    const size = Math.sqrt(sim.town.layout.cells.length);
    for (const [i, o] of sim.town.layout.objects) {
      if (o.kind === LAMP) this.lamps.push({ x: (i % size) + 0.5 + o.x, y: Math.floor(i / size) + 0.5 + o.y });
    }
  }

  actors(sim: Lemonade, time: number): Actor[] {
    const { town } = sim;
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

    // --- the workers, and what they carry ---
    for (const w of sim.workers) {
      if (w.inside) continue;
      const { x, y } = workerSpot(w, w === sim.kid);
      walker(w.look, x, y, w.stride, w.walking);
      const carried = carriedAs(w);
      if (carried) put(`carry_${carried}`, wx(x), wy(y), 6, { shift: 4, bias: 0.5 });
      // Workers are kids, shorter than the grown-ups: their bubble sits lower.
      if (w.exhausted || w.energy < 0.25) put('bubble_tired', wx(x), wy(y), 15, { overlay: true });
    }

    // --- villagers ---
    for (const v of sim.villagers) {
      if (v.state === 'home' || v.state === 'inside') continue;
      const { x, y } = villagerSpot(v);
      walker(`person_${v.look}`, x, y, v.stride, v.state === 'walk');
      if (v.drinking > 0) put('cup', wx(x), wy(y), 10, { shift: 5, bias: 0.5 });
      if (v.mood) put(`bubble_${v.mood}`, wx(x), wy(y), 22, { overlay: true });
    }

    const home = town.home;
    // --- trees: the old one is part of the village, a planted one is drawn here; lemons on both ---
    sim.trees.forEach((t, i) => {
      const x = wx(t.cell.x + 0.5);
      const y = wy(t.cell.y + 0.8);
      if (i > 0) put(t.growing > 0 ? 'sapling' : 'lemon_tree_bare', x, y);
      for (let k = 0; k < t.ripe && k < LEMON_SPOTS.length; k++) put('lemon', x, y, LEMON_SPOTS[k][1], { shift: LEMON_SPOTS[k][0], bias: 1 });
    });

    // --- mum has had enough of Sam taking her sugar ---
    if (sim.mumGivesSugar) this.mumWasGiving = true;
    else {
      if (this.mumWasGiving && this.paintStart === null) this.paintStart = time;
      this.mumActors(sim, time, put, walker);
    }


    // --- the stand and what is on it (the anchor is the middle of the counter's front edge) ---
    const big = sim.built.stand;
    const counter = big ? STAND.big : STAND.small;
    const sx = wx(home.stand.x + 0.5);
    const sy = wy(home.stand.y + 0.8);
    put(big ? 'stand_big' : 'lemonade_stand', sx, sy);
    // The stand's grid as laid out, at the back of the counter; poured cups in a row along its front.
    this.storeActors(sim.stand, sx, sy - 3 * ART, counter.h, counter.w - 6, counter.d - 4, actors);
    this.storeActors(sim.output, sx, sy - 1.5 * ART, counter.h, counter.w - 6, 1, actors);
    const brewing = sim.workerAt('brew') !== null;
    const jugX = sx + (counter.w / 2 - 4) * ART;
    if (sim.cups > 0 || brewing) put(sim.built.jug ? 'pitcher_big' : 'pitcher', jugX, sy - 2 * ART, counter.h);
    if (brewing) put('spoon', jugX + 2 * ART, sy - 1 * ART, counter.h + 6 + Math.round(Math.sin(time * 12) * 1.5));
    // A cup on its way over the counter to each customer being served.
    for (const server of sim.workers) {
      const step = server.steps[0];
      if (server.walking || step.kind !== 'serve' || server.workTotal <= 0 || server.work <= 0) continue;
      const at = sim.queue.indexOf(sim.villagers[step.customer]);
      if (at < 0) continue;
      const slot = home.queue[at];
      const t = Math.min(1, server.work / server.workTotal);
      const from = workerSpot(server, server === sim.kid).x;
      put('cup', wx(from + (slot.x + 0.5 - from) * t), sy - (1 - t) * counter.d * ART, counter.h + 2);
    }
    if (!sim.open) put('sign_closed', sx + (counter.w / 2 + 6) * ART, sy + 2 * ART);

    // --- the storage crate, with its contents on top ---
    if (sim.built.shed) {
      const cx = wx(home.shed.x + 0.5);
      const cy = wy(home.shed.y + 0.8);
      put('storage_crate', cx, cy);
      this.storeActors(sim.shed, cx, cy - ART, CRATE.h, CRATE.w, CRATE.d, actors);
    }
    const square = sim.well.cell;
    if (sim.built.sign) put('noticeboard', wx(square.x + 1.5), wy(square.y + 1.8));
    if (sim.built.yardWell) put(sim.yardWell.water > 0 ? 'well_yard' : 'well_yard_dry', wx(home.well.x + 0.5), wy(home.well.y + 0.8));

    // --- the girl next door, and what she leaves behind ---
    this.neighbourActors(sim, time, put);
    for (const s of sim.spills) put('spilled_cup', wx(s.x), wy(s.y), 0, { bias: -4 });

    // --- lamplight at night ---
    const dark = sim.minutes >= SUN_DOWN || sim.minutes < NIGHT_UNTIL;
    if (dark) for (const l of this.lamps) put('glow', wx(l.x), wy(l.y + 0.3), 0, { overlay: true });
    return actors;
  }

  /**
   * The girl next door: her lamp while she is up, tiptoeing to the stand and back (bobbing on her toes), shaking salt
   * over the cups or pocketing coins, her footprints, her looking out of the skylight, giggling, when someone drinks a
   * salted cup, and her day out for sweets.
   */
  private neighbourActors(sim: Lemonade, time: number, put: (name: string, x: number, y: number, lift?: number, extra?: Partial<Actor>) => void): void {
    const { town, neighbour: n } = sim;
    const wx = (x: number): number => town.worldX(x);
    const wy = (y: number): number => town.worldY(y);
    for (const f of n.footprints) put(f.left ? 'footprint_l' : 'footprint_r', wx(f.x), wy(f.y), 0, { bias: -4 });
    if (n.house) {
      const peeking = n.giggle > 0 && !n.outside;
      const name = `skylight_${n.house.sprite}${peeking ? '_peek' : n.up ? '_lit' : ''}`;
      // Lamplight is not darkened by the night: drawn over everything, as the street lamps' glow is.
      put(name, wx(n.house.x), wy(n.house.y), 0, { bias: 1, overlay: n.up });
      if (peeking && time % 1.2 < 0.8) {
        // Over the top of the skylight sprite.
        const f = this.assets.sprite(name);
        put('bubble_giggle', wx(n.house.x), wy(n.house.y), f.ay + 2, { shift: f.w / 2 - f.ax, overlay: true });
      }
    }
    if (n.treat !== null) return this.girlWithSweets(n, time, (name, x, y, lift, extra) => put(name, wx(x), wy(y), lift, extra));
    if (!n.outside) return;

    if (n.prank === 'stealing') {
      put('neighbour_a', wx(n.x), wy(n.y));
      // Coins going from the box into her hand, one after another.
      put('stolen_coin', wx(n.x), wy(n.y), 10 + Math.round((time * 6) % 6), { shift: 5, bias: 2 });
      return;
    }
    if (n.prank === 'salting') {
      put('neighbour_a', wx(n.x), wy(n.y));
      const shake = Math.round(Math.sin(time * 18) * 1.5);
      put('salt_shaker', wx(n.x), wy(n.y), 16 + shake, { shift: 5, bias: 2 });
      if (time % 0.4 < 0.2) put('salt_grains', wx(n.x), wy(n.y), 11, { shift: 5, bias: 2 });
      return;
    }
    // On tiptoe: up on every step.
    const phase = Math.floor(n.stride * 2.5) % 4;
    const bob = Math.round(Math.abs(Math.sin(n.stride * Math.PI * 1.25)) * 2);
    put(`neighbour_${phase % 2 === 0 ? 'b' : 'a'}`, wx(n.x), wy(n.y), bob, { flip: phase === 2 });
  }

  /** The day after she took money: walking to the market and back in her day clothes, then licking a lollipop in her front yard. */
  private girlWithSweets(n: Neighbour, time: number, put: (name: string, x: number, y: number, lift?: number, extra?: Partial<Actor>) => void): void {
    if (n.treat === 'eating') {
      put('neighbour_day_a', n.x, n.y);
      // Up to her mouth for a lick now and then.
      const lick = time % 1.6 < 0.4 ? 3 : 0;
      put('lollipop', n.x, n.y, 10 + lick, { shift: 5, bias: 2 });
      return;
    }
    const phase = Math.floor(n.stride * 2) % 4;
    put(`neighbour_day_${phase % 2 === 0 ? 'b' : 'a'}`, n.x, n.y, 0, { flip: phase === 2 });
  }

  /**
   * Mum, once she stops giving her sugar away: a mousetrap baited with a sugar cube in front of her door, her ladder
   * against the house and NO SUGAR! painted on the roof. Seen as it happens, she first carries the ladder out, climbs
   * onto the roof, paints it letter by letter (fuming) and goes back in; the ladder stays.
   */
  private mumActors(
    sim: Lemonade,
    time: number,
    put: (name: string, x: number, y: number, lift?: number, extra?: Partial<Actor>) => void,
    walker: (name: string, x: number, y: number, stride: number, moving: boolean) => void,
  ): void {
    const { town } = sim;
    const { door, house, ladder } = town.home;
    const wx = (x: number): number => town.worldX(x);
    const wy = (y: number): number => town.worldY(y);
    put('mousetrap', wx(door.x + 0.5), wy(door.y + 0.55));
    put('ladder', wx(ladder.x), wy(ladder.y), 0, { bias: 1 });

    const s = this.paintStart === null ? Infinity : time - this.paintStart;
    const letters = Math.max(0, Math.min(PAINT_LETTERS, Math.floor(((s - MUM.paintFrom) / (MUM.paintUntil - MUM.paintFrom)) * PAINT_LETTERS) + 1));
    if (s >= MUM.paintFrom) put(`roof_paint_${s >= MUM.paintUntil ? PAINT_LETTERS : letters}`, wx(house.x), wy(house.y), 0, { bias: 1 });
    if (s >= MUM.done) return;

    const at = (from: number, to: number): number => Math.max(0, Math.min(1, (s - from) / (to - from)));
    const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;
    const doorX = door.x + 0.5;
    const roofFrom = house.x - 1.3;
    const roofTo = house.x + 0.9;
    const onRoof = (x: number, lift: number, sprite: string): void => put(sprite, wx(x), wy(house.y), lift, { bias: 2 });
    if (s < MUM.climbFrom) {
      walker('mum', lerp(doorX, ladder.x, at(0, MUM.climbFrom)), lerp(door.y + 0.3, ladder.y + 0.15, at(0, MUM.climbFrom)), time * 3, true);
    } else if (s < MUM.paintFrom - 0.5) {
      put('mum_climb', wx(ladder.x), wy(ladder.y + 0.15), Math.round(lerp(0, MUM.roofLift - 4, at(MUM.climbFrom, MUM.paintFrom - 1))), { bias: 2 });
    } else if (s < MUM.paintFrom) {
      onRoof(lerp(ladder.x, roofFrom, at(MUM.paintFrom - 0.5, MUM.paintFrom)), MUM.roofLift, 'mum_a');
    } else if (s < MUM.paintUntil) {
      const x = lerp(roofFrom, roofTo, at(MUM.paintFrom, MUM.paintUntil));
      onRoof(x, MUM.roofLift + Math.round(Math.sin(time * 14)), 'mum_paint');
      if (s % 3 < 1.5) put('bubble_angry', wx(x), wy(house.y), MUM.roofLift + 24, { overlay: true });
    } else if (s < MUM.paintUntil + 1) {
      onRoof(lerp(roofTo, ladder.x, at(MUM.paintUntil, MUM.paintUntil + 1)), MUM.roofLift, 'mum_b');
    } else if (s < MUM.walkIn) {
      put('mum_climb', wx(ladder.x), wy(ladder.y + 0.15), Math.round(lerp(MUM.roofLift - 4, 0, at(MUM.paintUntil + 1, MUM.walkIn))), { bias: 2 });
    } else {
      walker('mum', lerp(ladder.x, doorX, at(MUM.walkIn, MUM.done)), lerp(ladder.y + 0.15, door.y + 0.3, at(MUM.walkIn, MUM.done)), time * 3, true);
    }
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
    for (const w of sim.workers) {
      const at = workerSpot(w, w === sim.kid);
      if (!w.inside && person(at.x, at.y)) return { kind: 'worker', worker: w };
    }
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
    if (thing(home.tree, 1, 3)) return { kind: 'place', place: 'tree0' };
    if (sim.trees.length > 1 && thing(home.tree2, 1, 3)) return { kind: 'place', place: 'tree1' };
    const layout = sim.town.layout;
    if (thing(layout.market, 1, 2)) return { kind: 'place', place: 'market' };
    if (thing(layout.well, 0.8, 1.7)) return { kind: 'place', place: 'well' };
    return null;
  }
}
