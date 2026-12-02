import { Rng, hash01 } from '@engine';
import type { VillageSite } from '../World';
import { LOCAL_SCALE } from './scale';
import { objectKind } from './vegetation';

/** What the village made of a local tile. */
export const VillageCell = {
  None: 0,
  /** Open ground around the village: big trees and boulders are cleared. */
  Clearing: 1,
  Road: 2,
  Plaza: 3,
  /** Footpath from a front door to the road. */
  Path: 4,
  /** Under a building. */
  Building: 5,
  Garden: 6,
  /** Lawn of the player's home plot: nothing grows there by itself. */
  Yard: 7,
} as const;
export type VillageCell = (typeof VillageCell)[keyof typeof VillageCell];

/** An object the village puts on a tile; offsets are in local tiles from the tile centre. */
export interface VillageObject {
  kind: number;
  x: number;
  y: number;
}

/** A cell of the village grid. */
export interface Cell {
  x: number;
  y: number;
}

/** The player's home: a house with a front yard on the road and a hedged back yard. Cells are grid cells. */
export interface HomePlot {
  /** In front of the front door. */
  door: Cell;
  /** The lemon tree in the back yard. */
  tree: Cell;
  /** Where a second lemon tree can be planted. */
  tree2: Cell;
  /** The small well in the back yard. */
  well: Cell;
  /** The lemonade stand in the front yard, facing the road (drawn by the game, not by the layout). */
  stand: Cell;
  /** Where a storage crate can go, next to the stand. */
  shed: Cell;
  /** Where customers line up on the road: first in line first. */
  queue: Cell[];
}

/** Side of the square area (in local tiles) a village is laid out in. */
export const VILLAGE_SIZE = 96;
const SIZE = VILLAGE_SIZE;
const EDGE = 5;

/** House sprites: footprint width in tiles and the tile column of the front door (must match the art). */
const HOUSES = [
  { sprite: 'house_0', w: 4, door: 1 },
  { sprite: 'house_1', w: 4, door: 1 },
  { sprite: 'house_2', w: 4, door: 1 },
  { sprite: 'house_3', w: 5, door: 2 },
  { sprite: 'house_4', w: 5, door: 2 },
  { sprite: 'house_5', w: 4, door: 1 },
].map((h) => ({ ...h, kind: objectKind(h.sprite) }));
/** Footprint depth of every house, in tiles. */
const HOUSE_DEPTH = 3;

const WELL = objectKind('well');
const STALLS = [objectKind('stall_0'), objectKind('stall_1')];
const LAMP = objectKind('lamp');
const BARREL = objectKind('barrel');
const CRATE = objectKind('crate');
const BENCH = objectKind('bench');
const CROPS = [objectKind('crop_0'), objectKind('crop_1'), objectKind('crop_2')];
const LEMON_TREE = objectKind('lemon_tree');
const LEMON_TREE_BARE = objectKind('lemon_tree_bare');
const HEDGE = objectKind('hedge');
const HEDGE_SIDE = objectKind('hedge_side');
const YARD_FLOWERS = [objectKind('flowers_yellow'), objectKind('flowers_pink'), objectKind('flowers_white')];
const QUEUE_LENGTH = 4;
const YARD_TREES = [objectKind('oak_0'), objectKind('oak_1'), objectKind('bush_berry')];

/** One generated village: a grid of cells plus the objects standing on them. */
export class VillageLayout {
  readonly site: VillageSite;
  /** Local tile of the grid's top-left cell. */
  readonly x0: number;
  readonly y0: number;
  readonly cells = new Uint8Array(SIZE * SIZE);
  /** Object kind whose colour covers the cell when seen from afar (roofs), or -1. */
  readonly cover = new Int16Array(SIZE * SIZE).fill(-1);
  readonly objects = new Map<number, VillageObject>();
  houses = 0;
  /** In front of every front door (the player's home excluded). */
  readonly doors: Cell[] = [];
  /** The player's home, if the village has room for one. */
  home: HomePlot | null = null;
  /** The well on the square, and the market stall that sells lemons and sugar. */
  well: Cell | null = null;
  market: Cell | null = null;

  constructor(site: VillageSite) {
    this.site = site;
    this.x0 = Math.floor(site.x * LOCAL_SCALE) - SIZE / 2;
    this.y0 = Math.floor(site.y * LOCAL_SCALE) - SIZE / 2;
  }
}

interface Step {
  x: number;
  y: number;
  dx: number;
  dy: number;
  width: number;
}

/**
 * Lays out a village around its site: a cobbled square with a well, dirt roads leading out of it,
 * houses along the roads (front door to the south, as the sprites are drawn), footpaths, gardens and props.
 * `isWater` tells whether a local tile is water; roads stop there and nothing is built on it.
 */
export function buildVillage(site: VillageSite, seed: string, isWater: (lx: number, ly: number) => boolean): VillageLayout {
  const v = new VillageLayout(site);
  const rng = new Rng(seed).fork(`village:${Math.floor(site.x)},${Math.floor(site.y)}`);
  const { cells, cover, objects } = v;
  /** Cells that are spoken for (plots, props), so nothing else is put there. */
  const reserved = new Uint8Array(SIZE * SIZE);
  const wetMemo = new Int8Array(SIZE * SIZE);

  const at = (x: number, y: number): number => y * SIZE + x;
  const inside = (x: number, y: number, margin = EDGE): boolean => x >= margin && y >= margin && x < SIZE - margin && y < SIZE - margin;
  const wet = (x: number, y: number): boolean => {
    const i = at(x, y);
    if (wetMemo[i] === 0) wetMemo[i] = isWater(v.x0 + x, v.y0 + y) ? 1 : -1;
    return wetMemo[i] > 0;
  };
  /** Unused dry ground. */
  const free = (x: number, y: number): boolean => inside(x, y) && cells[at(x, y)] === VillageCell.None && reserved[at(x, y)] === 0 && !wet(x, y);
  const rectFree = (x0: number, y0: number, x1: number, y1: number): boolean => {
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!free(x, y)) return false;
    return true;
  };
  const put = (x: number, y: number, kind: number, ox = 0, oy = 0): void => {
    objects.set(at(x, y), { kind, x: ox, y: oy });
    reserved[at(x, y)] = 1;
  };

  // --- square ---
  const c = SIZE / 2;
  const P = 3;
  for (let y = c - P; y <= c + P; y++) {
    for (let x = c - P; x <= c + P; x++) {
      const corner = Math.abs(x - c) === P && Math.abs(y - c) === P;
      if (!corner && !wet(x, y)) cells[at(x, y)] = VillageCell.Plaza;
    }
  }

  // --- roads ---
  const steps: Step[] = [];
  const road = (sx: number, sy: number, dx: number, dy: number, length: number, width: number): Step[] => {
    const lx = Math.abs(dy);
    const ly = Math.abs(dx);
    const drift = rng.next() < 0.5 ? -1 : 1;
    const made: Step[] = [];
    let x = sx;
    let y = sy;
    for (let i = 0; i < length; i++) {
      if (i > 3 && rng.next() < 0.13) {
        const s = rng.next() < 0.75 ? drift : -drift;
        x += lx * s;
        y += ly * s;
      }
      let ok = true;
      for (let k = 0; k < width; k++) {
        const cx = x + lx * k;
        const cy = y + ly * k;
        if (!inside(cx, cy, EDGE + 1) || wet(cx, cy)) ok = false;
      }
      if (!ok) break;
      for (let k = 0; k < width; k++) {
        const i2 = at(x + lx * k, y + ly * k);
        if (cells[i2] === VillageCell.None) cells[i2] = VillageCell.Road;
      }
      made.push({ x, y, dx, dy, width });
      x += dx;
      y += dy;
    }
    steps.push(...made);
    return made;
  };

  const dirs: [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];
  for (let i = dirs.length - 1; i > 0; i--) {
    const j = rng.int(0, i + 1);
    [dirs[i], dirs[j]] = [dirs[j], dirs[i]];
  }
  const arms = rng.next() < 0.6 ? 4 : 3;
  for (let a = 0; a < arms; a++) {
    const [dx, dy] = dirs[a];
    // Two tiles wide, starting just outside the square.
    const main = road(c + dx * (P + 1) - Math.abs(dy), c + dy * (P + 1) - Math.abs(dx), dx, dy, rng.int(22, 38), 2);
    if (main.length >= 16 && rng.next() < 0.75) {
      // A side lane.
      const from = main[rng.int(8, main.length - 5)];
      const s = rng.next() < 0.5 ? -1 : 1;
      const px = Math.abs(dy) * s;
      const py = Math.abs(dx) * s;
      const off = s > 0 ? 2 : 1;
      road(from.x + px * off, from.y + py * off, px, py, rng.int(10, 20), rng.next() < 0.5 ? 2 : 1);
    }
  }

  // --- houses ---
  interface House {
    left: number;
    bottom: number;
    w: number;
    doorX: number;
  }
  const houses: House[] = [];
  const tryHouse = (left: number, bottom: number, type: (typeof HOUSES)[number]): boolean => {
    const top = bottom - HOUSE_DEPTH + 1;
    // The plot: footprint, a row for the roof behind it, and a tile of breathing space all around.
    if (!rectFree(left - 1, top - 2, left + type.w, bottom + 1)) return false;
    for (let y = top - 2; y <= bottom + 1; y++) {
      for (let x = left - 1; x <= left + type.w; x++) reserved[at(x, y)] = 1;
    }
    for (let y = top - 1; y <= bottom; y++) {
      for (let x = left; x < left + type.w; x++) {
        if (y >= top) cells[at(x, y)] = VillageCell.Building;
        cover[at(x, y)] = type.kind;
      }
    }
    // Sprite anchor: the middle of the front wall's base.
    const ax = left + Math.floor(type.w / 2);
    objects.set(at(ax, bottom), { kind: type.kind, x: left + type.w / 2 - (ax + 0.5), y: 0.5 });
    houses.push({ left, bottom, w: type.w, doorX: left + type.door });
    return true;
  };

  // --- the player's home: on the north side of an east-west road, as close to the square as it fits ---
  const HOME = HOUSES[0];
  const homeSteps = steps.filter((s) => s.dy === 0 && s.width === 2 && Math.abs(s.x - c) >= 8).sort((a, b) => Math.abs(a.x - c) - Math.abs(b.x - c));
  for (const s of homeSteps) {
    // From the road northwards: 3 rows of front yard, the house, 4 rows of back yard, a hedge.
    const left = s.x - HOME.door;
    const bottom = s.y - 4;
    const top = bottom - HOUSE_DEPTH + 1;
    const L = left - 2;
    const R = left + HOME.w + 1;
    const T = top - 6;
    const standX = left + HOME.door + 2;
    let roadFront = true;
    for (let x = L; x <= standX + QUEUE_LENGTH; x++) if (!inside(x, s.y) || cells[at(x, s.y)] !== VillageCell.Road) roadFront = false;
    if (!roadFront || !rectFree(L, T, R, s.y - 1) || !tryHouse(left, bottom, HOME)) continue;
    houses.pop();
    for (let y = T; y <= s.y - 1; y++) {
      for (let x = L; x <= R; x++) {
        reserved[at(x, y)] = 1;
        if (cells[at(x, y)] === VillageCell.None) cells[at(x, y)] = VillageCell.Yard;
        const hedge = y < top - 1 && (y === T || x === L || x === R);
        if (hedge) put(x, y, y === T ? HEDGE : HEDGE_SIDE, 0, 0.2);
      }
    }
    const doorX = left + HOME.door;
    for (let y = bottom + 1; y < s.y; y++) cells[at(doorX, y)] = VillageCell.Path;
    const tree = { x: left + HOME.w - 1, y: top - 3 };
    put(tree.x, tree.y, LEMON_TREE_BARE, 0, 0.3);
    const stand = { x: standX, y: s.y - 1 };
    put(left - 1, s.y - 1, YARD_FLOWERS[0]);
    put(left - 1, s.y - 2, YARD_FLOWERS[1]);
    put(R, s.y - 3, YARD_FLOWERS[2]);
    put(left - 1, top - 2, YARD_FLOWERS[1]);
    v.home = {
      door: { x: doorX, y: bottom + 1 },
      tree,
      tree2: { x: left + 1, y: top - 4 },
      well: { x: left - 1, y: top - 4 },
      stand,
      shed: { x: standX + 2, y: s.y - 2 },
      queue: Array.from({ length: QUEUE_LENGTH }, (_, k) => ({ x: stand.x + k, y: s.y })),
    };
    break;
  }

  // Walk each road; on each side keep trying until a house fits, then skip past it.
  const nextTry = new Map<string, number>();
  let roadId = 0;
  let prev: Step | null = null;
  let along = 0;
  for (const s of steps) {
    if (!prev || prev.dx !== s.dx || prev.dy !== s.dy || Math.abs(prev.x - s.x) + Math.abs(prev.y - s.y) > 2) {
      roadId++;
      along = 0;
    }
    prev = s;
    along++;
    // Houses face south: along an east-west road they only stand on the north side.
    const sides = s.dy === 0 ? [-1] : [-1, 1];
    for (const side of sides) {
      const key = `${roadId}:${side}`;
      if (along < (nextTry.get(key) ?? 2)) continue;
      const type = HOUSES[rng.int(0, HOUSES.length)];
      let placed = false;
      for (let gap = 1; gap <= 3 && !placed; gap++) {
        if (s.dy === 0) placed = tryHouse(s.x - type.door, s.y - 1 - gap, type);
        else if (side < 0) placed = tryHouse(s.x - 1 - gap - type.w, s.y + 1, type);
        else placed = tryHouse(s.x + s.width + 1 + gap, s.y + 1, type);
      }
      if (placed) nextTry.set(key, along + (s.dy === 0 ? type.w + 2 : HOUSE_DEPTH + 3) + rng.int(0, 4));
    }
  }
  v.houses = houses.length + (v.home ? 1 : 0);
  for (const h of houses) v.doors.push({ x: h.doorX, y: h.bottom + 1 });

  // --- footpaths: from each front door to the nearest road ---
  const parent = new Int32Array(SIZE * SIZE);
  const walkable = (i: number): boolean =>
    cells[i] !== VillageCell.Building && cells[i] !== VillageCell.Garden && cells[i] !== VillageCell.Yard && wetMemo[i] <= 0;
  const isRoad = (i: number): boolean => cells[i] === VillageCell.Road || cells[i] === VillageCell.Plaza || cells[i] === VillageCell.Path;
  for (const h of houses) {
    const start = at(h.doorX, h.bottom + 1);
    parent.fill(-1);
    parent[start] = start;
    const queue = [start];
    let goal = -1;
    for (let q = 0; q < queue.length && goal < 0; q++) {
      const i = queue[q];
      if (isRoad(i)) {
        goal = i;
        break;
      }
      const x = i % SIZE;
      const y = (i - x) / SIZE;
      // Straight ahead (south) first, so paths leave the door before turning.
      for (const [nx, ny] of [[x, y + 1], [x - 1, y], [x + 1, y], [x, y - 1]]) {
        if (!inside(nx, ny, 1)) continue;
        const n = at(nx, ny);
        if (parent[n] >= 0 || !walkable(n) || wet(nx, ny)) continue;
        parent[n] = i;
        queue.push(n);
      }
    }
    if (goal < 0) continue;
    for (let i = goal; ; i = parent[i]) {
      if (!isRoad(i)) cells[i] = VillageCell.Path;
      if (i === start) break;
    }
  }

  // --- gardens, yard trees and clutter around the houses ---
  for (const h of houses) {
    const gardenSide = rng.next() < 0.5 ? -1 : 1;
    if (rng.next() < 0.65) {
      const gw = rng.int(2, 5);
      const gd = rng.int(2, 4);
      for (const side of [gardenSide, -gardenSide]) {
        const gx0 = side < 0 ? h.left - 1 - gw : h.left + h.w + 1;
        if (!rectFree(gx0, h.bottom - gd + 1, gx0 + gw - 1, h.bottom)) continue;
        const crop = CROPS[rng.int(0, CROPS.length)];
        for (let y = h.bottom - gd + 1; y <= h.bottom; y++) {
          for (let x = gx0; x < gx0 + gw; x++) {
            cells[at(x, y)] = VillageCell.Garden;
            put(x, y, crop, 0, 0.25);
          }
        }
        break;
      }
    }
    if (rng.next() < 0.7) {
      const tx = gardenSide < 0 ? h.left + h.w + 2 : h.left - 3;
      const ty = h.bottom - 1;
      if (free(tx, ty) && free(tx, ty + 1)) put(tx, ty, rng.next() < 0.45 ? LEMON_TREE : YARD_TREES[rng.int(0, YARD_TREES.length)]);
    }
    if (rng.next() < 0.45) {
      // Against the front wall, away from the door.
      const bx = h.doorX === h.left + 1 ? h.left + h.w - 1 : h.left;
      if (cells[at(bx, h.bottom + 1)] === VillageCell.None && !objects.has(at(bx, h.bottom + 1))) {
        put(bx, h.bottom + 1, rng.next() < 0.5 ? BARREL : CRATE, rng.range(-0.2, 0.2), -0.3);
      }
    }
  }

  // --- square furniture ---
  if (cells[at(c, c)] === VillageCell.Plaza) {
    put(c, c, WELL, 0, 0.3);
    v.well = { x: c, y: c };
  }
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) {
    const x = c + sx * P;
    const y = c + sy * P;
    if (free(x, y)) put(x, y, LAMP);
  }
  const spots: [number, number][] = [[c - 2, c - 2], [c + 2, c - 2], [c - 2, c + 2], [c + 2, c + 2]];
  const first = rng.int(0, spots.length);
  spots.forEach(([x, y], k) => {
    if (cells[at(x, y)] !== VillageCell.Plaza) return;
    const n = (k - first + spots.length) % spots.length;
    if (n === 0) {
      put(x, y, STALLS[0]);
      v.market = { x, y };
    }
    else if (n === 1 && rng.next() < 0.7) put(x, y, STALLS[1]);
    else if (n === 2) put(x, y, BENCH, 0, y < c ? -0.2 : 0.2);
  });

  // --- street lamps ---
  steps.forEach((s, k) => {
    if (k % 11 !== 5 || s.width < 2) return;
    const side = rng.next() < 0.5 ? -1 : s.width;
    const x = s.x + Math.abs(s.dy) * side;
    const y = s.y + Math.abs(s.dx) * side;
    if (free(x, y)) put(x, y, LAMP);
  });

  // --- clearing: open ground a few tiles around everything, with a ragged edge ---
  const dist = new Uint8Array(SIZE * SIZE).fill(255);
  const queue: number[] = [];
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] !== VillageCell.None || reserved[i] !== 0) {
      dist[i] = 0;
      queue.push(i);
    }
  }
  const REACH = 5;
  for (let q = 0; q < queue.length; q++) {
    const i = queue[q];
    if (dist[i] >= REACH) continue;
    const x = i % SIZE;
    const y = (i - x) / SIZE;
    for (const [nx, ny] of [[x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]]) {
      if (!inside(nx, ny, 0)) continue;
      const n = at(nx, ny);
      if (dist[n] <= dist[i] + 1) continue;
      dist[n] = dist[i] + 1;
      queue.push(n);
    }
  }
  for (let i = 0; i < cells.length; i++) {
    if (cells[i] !== VillageCell.None) continue;
    const x = i % SIZE;
    const y = (i - x) / SIZE;
    if (dist[i] <= 2 + Math.floor(hash01(v.x0 + x, v.y0 + y, 777) * 3)) cells[i] = VillageCell.Clearing;
  }

  return v;
}

/** All villages of a world; layouts are generated the first time something looks at them. */
export class Villages {
  private readonly sites: readonly VillageSite[];
  private readonly layouts: (VillageLayout | null)[];
  private readonly seed: string;
  private readonly isWater: (lx: number, ly: number) => boolean;
  /** Per site: grid origin in local tiles. */
  private readonly origins: Int32Array;

  constructor(sites: readonly VillageSite[], seed: string, isWater: (lx: number, ly: number) => boolean) {
    this.sites = sites;
    this.seed = seed;
    this.isWater = isWater;
    this.layouts = sites.map(() => null);
    this.origins = new Int32Array(sites.length * 2);
    sites.forEach((s, i) => {
      this.origins[i * 2] = Math.floor(s.x * LOCAL_SCALE) - SIZE / 2;
      this.origins[i * 2 + 1] = Math.floor(s.y * LOCAL_SCALE) - SIZE / 2;
    });
  }

  /** The village whose area contains local tile (lx, ly), if any. */
  at(lx: number, ly: number): VillageLayout | null {
    const o = this.origins;
    for (let i = 0; i < this.layouts.length; i++) {
      const dx = lx - o[i * 2];
      const dy = ly - o[i * 2 + 1];
      if (dx < 0 || dy < 0 || dx >= SIZE || dy >= SIZE) continue;
      return (this.layouts[i] ??= buildVillage(this.sites[i], this.seed, this.isWater));
    }
    return null;
  }
}
