import { ITEM_SIZE } from './balance';
import type { Recipe } from './Recipe';

export type Item = 'lemons' | 'sugar' | 'water';
export const ITEMS: readonly Item[] = ['lemons', 'sugar', 'water'];
export type Stock = Record<Item, number>;
export const emptyStock = (): Stock => ({ lemons: 0, sugar: 0, water: 0 });
export const stockTotal = (s: Stock): number => s.lemons + s.sugar + s.water;

/** Everything a storage grid can hold: the ingredients, and cups of lemonade (on the stand). */
export type Stored = Item | 'cup';
export const STORED: readonly Stored[] = [...ITEMS, 'cup'];
export type Contents = Record<Stored, number>;
const emptyContents = (): Contents => ({ lemons: 0, sugar: 0, water: 0, cup: 0 });

/** Something to put in a grid: cups remember the recipe they were made with. */
export interface Thing {
  item: Stored;
  recipe?: Recipe;
  /** A cup the girl next door put salt in. */
  salty?: boolean;
}

/** One thing lying in a storage grid; (x, y) is its top-left cell. */
export interface Placed extends Thing {
  x: number;
  y: number;
}

const things = (stock: Partial<Contents>): Thing[] => STORED.flatMap((item) => Array.from({ length: stock[item] ?? 0 }, () => ({ item })));

/** Whether a stock fits in an empty grid of a size, by `w,h,lemons,sugar,water,cup`: packing is slow, and planning asks the same few questions all day. */
const HOLDS = new Map<string, boolean>();
const UNKNOWN = -1;

/** Biggest first: the order things are packed in when the grid is tidied up. */
const PACK_ORDER: readonly Stored[] = [...STORED].sort((a, b) => ITEM_SIZE[b].w * ITEM_SIZE[b].h - ITEM_SIZE[a].w * ITEM_SIZE[a].h);

/**
 * Somewhere ingredients are kept, as a grid of cells. Nothing stacks: every lemon, bag of sugar and bucket of
 * water lies on its own cells, and its shape decides where it fits. New things go in the first free spot
 * (left to right, top to bottom); when nothing fits any more, the grid is tidied (biggest things first) and tried again.
 */
export class Store {
  w: number;
  h: number;
  readonly items: Placed[] = [];
  /** How many of each are in the grid. Change it through `add` and `remove` only. */
  readonly stock: Contents = emptyContents();
  private grid: Int8Array;
  /** What `spaceFor` answered since the grid last changed, per item in the order of `STORED`; `UNKNOWN` if not asked yet. */
  private readonly spaceLeft = new Int16Array(STORED.length).fill(UNKNOWN);

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.grid = new Int8Array(w * h);
  }

  get cells(): number {
    return this.w * this.h;
  }

  get used(): number {
    let n = 0;
    for (const p of this.items) n += ITEM_SIZE[p.item].w * ITEM_SIZE[p.item].h;
    return n;
  }

  /** A bigger grid; what is in it is tidied into the new shape. */
  resize(w: number, h: number): void {
    this.w = w;
    this.h = h;
    this.tidy();
    this.spaceLeft.fill(UNKNOWN);
  }

  /** Replaces the grid and everything in it (a saved game): every thing lies where it lay. */
  load(w: number, h: number, items: readonly Placed[]): void {
    this.w = w;
    this.h = h;
    this.grid = new Int8Array(w * h);
    this.items.length = 0;
    for (const item of STORED) this.stock[item] = 0;
    for (const p of items) {
      const placed = { ...p };
      this.items.push(placed);
      this.mark(placed, 1);
      this.stock[p.item]++;
    }
    this.spaceLeft.fill(UNKNOWN);
  }

  /** Puts one `item` in (a cup with the `recipe` it was made with); false if it doesn't fit even after tidying up (with it). */
  add(item: Stored, recipe?: Recipe): boolean {
    const thing: Thing = recipe ? { item, recipe } : { item };
    if (this.place(thing)) {
      this.spaceLeft.fill(UNKNOWN);
      return true;
    }
    const trial = Store.packed(this.w, this.h, [...this.items, thing]);
    if (!trial) return false;
    this.spaceLeft.fill(UNKNOWN);
    this.items.splice(0, this.items.length, ...trial.items);
    this.grid = trial.grid;
    Object.assign(this.stock, trial.stock);
    return true;
  }

  /** `list` packed into an empty grid, biggest things first (otherwise in the same order); null if it doesn't all fit. */
  private static packed(w: number, h: number, list: readonly Thing[]): Store | null {
    const s = new Store(w, h);
    for (const item of PACK_ORDER) for (const t of list) if (t.item === item && !s.place(t)) return null;
    return s;
  }

  /** Takes one `item` out (the one put in last); false if there is none. */
  remove(item: Stored): boolean {
    for (let k = this.items.length - 1; k >= 0; k--) if (this.items[k].item === item) return this.take(this.items[k]);
    return false;
  }

  /** Takes out this very thing; false if it is not in the grid. */
  take(p: Placed): boolean {
    const k = this.items.indexOf(p);
    if (k < 0) return false;
    this.mark(p, 0);
    this.items.splice(k, 1);
    this.stock[p.item]--;
    this.spaceLeft.fill(UNKNOWN);
    return true;
  }

  /** How many more of `item` would fit, tidying allowed. */
  spaceFor(item: Stored): number {
    const k = STORED.indexOf(item);
    if (this.spaceLeft[k] === UNKNOWN) {
      const trial = this.clone();
      let n = 0;
      while (trial.add(item)) n++;
      this.spaceLeft[k] = n;
    }
    return this.spaceLeft[k];
  }

  /** Whether all of `stock` fits in an empty grid of this size. */
  holds(stock: Partial<Contents>): boolean {
    const key = `${this.w},${this.h},${stock.lemons ?? 0},${stock.sugar ?? 0},${stock.water ?? 0},${stock.cup ?? 0}`;
    let fits = HOLDS.get(key);
    if (fits === undefined) {
      fits = Store.packed(this.w, this.h, things(stock)) !== null;
      HOLDS.set(key, fits);
    }
    return fits;
  }

  /** Whether, after taking `out` away, `into` fits as well (tidying allowed). */
  canSwap(out: Partial<Contents>, into: Partial<Contents>): boolean {
    const after = { ...this.stock };
    for (const i of STORED) after[i] += (into[i] ?? 0) - (out[i] ?? 0);
    return STORED.every((i) => after[i] >= 0) && Store.packed(this.w, this.h, things(after)) !== null;
  }

  private clone(): Store {
    const s = new Store(this.w, this.h);
    for (const p of this.items) {
      s.items.push({ ...p });
      s.mark(p, 1);
      s.stock[p.item]++;
    }
    return s;
  }

  /** First-fit placement without moving anything. */
  private place(thing: Thing): boolean {
    const { item } = thing;
    const { w, h } = ITEM_SIZE[item];
    for (let y = 0; y + h <= this.h; y++) {
      for (let x = 0; x + w <= this.w; x++) {
        if (!this.free(x, y, w, h)) continue;
        const p: Placed = { ...thing, x, y };
        this.items.push(p);
        this.mark(p, 1);
        this.stock[item]++;
        return true;
      }
    }
    return false;
  }

  /** Packs everything again, biggest first (the grid only ever grows, so it all fits). */
  private tidy(): void {
    const trial = Store.packed(this.w, this.h, this.items);
    if (!trial) return;
    this.items.splice(0, this.items.length, ...trial.items);
    this.grid = trial.grid;
  }

  private free(x: number, y: number, w: number, h: number): boolean {
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (this.grid[j * this.w + i] !== 0) return false;
    return true;
  }

  private mark(p: Placed, v: number): void {
    const { w, h } = ITEM_SIZE[p.item];
    for (let j = p.y; j < p.y + h; j++) for (let i = p.x; i < p.x + w; i++) this.grid[j * this.w + i] = v;
  }
}
