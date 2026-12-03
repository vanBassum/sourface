import { Rng, hash01 } from '@engine';
import type { VillageSite } from '../World';
import { LOCAL_SCALE } from './scale';
import { JOIN_SIDES, joinNames, objectKind } from './vegetation';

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
  /** Fenced grazing ground: grass kept short by the animals. */
  Pasture: 8,
  /** A village pond. */
  Pond: 9,
} as const;
export type VillageCell = (typeof VillageCell)[keyof typeof VillageCell];

/** An object the village puts on a tile; offsets are in local tiles from the tile centre. */
export interface VillageObject {
  kind: number;
  x: number;
  y: number;
  /** Mirrored. */
  flip?: boolean;
}

/** A fenced area where animals wander about. Cells inclusive. */
export interface Pen {
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  animal: 'chicken' | 'sheep';
  count: number;
}

/** A cell of the village grid. */
export interface Cell {
  x: number;
  y: number;
}

/** The player's home: a house with a front yard on the road and a hedged back yard. Cells are grid cells. */
export interface HomePlot {
  /** The middle of the house's front wall at the ground (where its sprite is anchored), in cells. */
  house: { x: number; y: number };
  /** Where mum's ladder leans against the east end of the house, in cells. */
  ladder: { x: number; y: number };
  /** In front of the front door. */
  door: Cell;
  /** The lemon tree in the back yard. */
  tree: Cell;
  /** Where a second lemon tree can be planted. */
  tree2: Cell;
  /** The lemonade stand in the front yard, facing the road (drawn by the game, not by the layout). */
  stand: Cell;
  /** Where a well of their own can be dug, in the back yard. */
  well: Cell;
  /** Where a storage crate can go, next to the stand. */
  shed: Cell;
  /** Where customers line up on the road: first in line first. */
  queue: Cell[];
}

/** Side of the square area (in local tiles) a village is laid out in. */
export const VILLAGE_SIZE = 96;
const SIZE = VILLAGE_SIZE;
const EDGE = 5;

/** Which way a house faces: its front (with the door) to the south, east, north or west. */
const Face = { South: 0, East: 1, North: 2, West: 3 } as const;
type Face = (typeof Face)[keyof typeof Face];
/** Sprite name suffix per facing (see scripts/assets/iso-models.ts). */
const FACINGS = ['', '_e', '_n', '_w'];

/**
 * House sprites (facing south): footprint width and depth in tiles and the tile column of the front door (must match the art,
 * scripts/assets/iso-models.ts), how often they are built, and the urbanity they belong to (0 farmland .. 1 town centre).
 */
const HOUSES = [
  { sprite: 'house_0', w: 4, d: 3, door: 1, weight: 7, urban: 0.5 },
  { sprite: 'house_1', w: 4, d: 3, door: 1, weight: 8, urban: 0.2 },
  { sprite: 'house_2', w: 4, d: 3, door: 1, weight: 8, urban: 0.6 },
  { sprite: 'house_3', w: 5, d: 3, door: 2, weight: 8, urban: 0.85 },
  { sprite: 'house_4', w: 5, d: 3, door: 1, weight: 7, urban: 0.3 },
  { sprite: 'house_5', w: 3, d: 3, door: 1, weight: 8, urban: 0.9 },
  { sprite: 'house_6', w: 5, d: 4, door: 2, weight: 6, urban: 0.8 },
  { sprite: 'cottage_0', w: 3, d: 2, door: 1, weight: 7, urban: 0.05 },
  { sprite: 'cottage_1', w: 3, d: 2, door: 1, weight: 6, urban: 0.1 },
  { sprite: 'cottage_2', w: 3, d: 2, door: 1, weight: 6, urban: 0.25 },
  { sprite: 'workshop', w: 4, d: 3, door: 1, weight: 4, urban: 0.6 },
].map((h) => ({ ...h, kinds: FACINGS.map((f) => objectKind(h.sprite + f)) }));
type HouseType = (typeof HOUSES)[number];

/** A house type for a plot of the given urbanity: weighted towards the ones that belong there. */
function pickHouse(urban: number, r: number): HouseType {
  const weights = HOUSES.map((h) => h.weight * Math.exp(-(((urban - h.urban) / 0.28) ** 2)));
  let pick = r * weights.reduce((a, b) => a + b, 0);
  for (let i = 0; i < HOUSES.length; i++) {
    if (pick < weights[i]) return HOUSES[i];
    pick -= weights[i];
  }
  return HOUSES[HOUSES.length - 1];
}

const WELL = objectKind('well');
const STALLS = [objectKind('stall_0'), objectKind('stall_1')];
const LAMP = objectKind('lamp');
const BARREL = objectKind('barrel');
const CRATE = objectKind('crate');
const BENCH = objectKind('bench');
const CROPS = [objectKind('crop_0'), objectKind('crop_1'), objectKind('crop_2')];
const LEMON_TREE = objectKind('lemon_tree');
const LEMON_TREE_BARE = objectKind('lemon_tree_bare');
const YARD_FLOWERS = [objectKind('flowers_yellow'), objectKind('flowers_pink'), objectKind('flowers_white')];
const QUEUE_LENGTH = 4;
const YARD_TREES = [objectKind('oak_0'), objectKind('oak_1'), objectKind('bush_berry')];
const FIELD_CROPS = [objectKind('wheat'), objectKind('cabbage'), objectKind('sunflowers'), ...CROPS];
const SHED = objectKind('shed');
const COOP = objectKind('coop');
const WOODPILE = objectKind('woodpile');
const HAYSTACK = objectKind('haystack');
const CART = objectKind('cart');
const BANNERS = [objectKind('banner_red'), objectKind('banner_blue')];
const SIGNPOST = objectKind('signpost');
const PLANTERS = [objectKind('planter'), objectKind('planter_purple')];
const FLOWER_POT = objectKind('flower_pot');
const LILIES = objectKind('lilies');
const REEDS = [objectKind('reeds_0'), objectKind('reeds_1')];
const ROCKS = [objectKind('rock_0'), objectKind('rock_1')];
const BUSHES = [objectKind('bush_0'), objectKind('bush_1'), objectKind('bush_berry')];
const FLOWERS = [...YARD_FLOWERS, objectKind('flowers_purple')];
const GRASS = [objectKind('grass_0'), objectKind('grass_1')];
const CRATE_STACK = objectKind('crate_stack');
const FLOWERBEDS = [objectKind('flowerbed_0'), objectKind('flowerbed_1')];
const NOTICEBOARD = objectKind('noticeboard');
const BUNTING_X = objectKind('bunting_x');
const BUNTING_Y = objectKind('bunting_y');
const BUSH_BIG = objectKind('bush_big');
const BUSH_FLOWER = objectKind('bush_flower');
/** Trees planted in and around the village, with weights; the big ones want room around them. */
const VILLAGE_TREES: readonly [number, number][] = [
  [objectKind('oak_0'), 16], [objectKind('oak_1'), 16], [objectKind('oak_2'), 10], [objectKind('young_tree'), 12],
  [objectKind('apple_tree'), 12], [objectKind('pear_tree'), 7], [objectKind('blossom_tree'), 8], [objectKind('pine_0'), 3],
  [objectKind('oak_big_0'), 22], [objectKind('oak_big_1'), 16], [objectKind('poplar'), 9], [objectKind('blossom_big'), 7],
];
const BIG_TREES: ReadonlySet<number> = new Set(['oak_big_0', 'oak_big_1', 'blossom_big'].map(objectKind));
type FenceStyle = 'fence' | 'hedge' | 'wall';
/** Pieces of each style by join mask (see JOIN_SIDES). */
const JOINS: Record<FenceStyle, number[]> = {
  fence: joinNames('fence').map(objectKind),
  wall: joinNames('wall').map(objectKind),
  hedge: joinNames('hedge').map(objectKind),
};
/** The pieces a fence, wall or hedge piece belongs with. */
const JOIN_FAMILY = new Map<number, number[]>(Object.values(JOINS).flatMap((kinds) => kinds.map((k) => [k, kinds] as [number, number[]])));
const FENCES: ReadonlySet<number> = new Set(JOIN_FAMILY.keys());
/** Small things that don't keep a tree from growing next to them. */
const GROUND_COVER: ReadonlySet<number> = new Set([...FLOWERS, ...GRASS, ...CROPS]);
const NEIGHBOURS: readonly [number, number][] = [[1, 0], [-1, 0], [0, 1], [0, -1]];

/** Smooth value noise in [0, 1] over local tiles, one random value every `scale` tiles. */
function valueNoise(x: number, y: number, scale: number, salt: number): number {
  const gx = x / scale;
  const gy = y / scale;
  const ix = Math.floor(gx);
  const iy = Math.floor(gy);
  const fx = gx - ix;
  const fy = gy - iy;
  const sx = fx * fx * (3 - 2 * fx);
  const sy = fy * fy * (3 - 2 * fy);
  const a = hash01(ix, iy, salt);
  const b = hash01(ix + 1, iy, salt);
  const c = hash01(ix, iy + 1, salt);
  const d = hash01(ix + 1, iy + 1, salt);
  return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
}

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
  /** In front of the door of the house next to the home, where the girl next door lives; null if none fitted. */
  neighbourDoor: Cell | null = null;
  /** The well on the square, and the market stall that sells lemons and sugar. */
  well: Cell | null = null;
  market: Cell | null = null;
  /** Where farm animals wander. */
  readonly pens: Pen[] = [];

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
  const put = (x: number, y: number, kind: number, ox = 0, oy = 0, flip = false): void => {
    objects.set(at(x, y), flip ? { kind, x: ox, y: oy, flip } : { kind, x: ox, y: oy });
    reserved[at(x, y)] = 1;
  };
  /** Ground a fence may run over: plain, dry, nothing on it (it may belong to a plot). */
  const fenceable = (x: number, y: number): boolean => inside(x, y, 1) && cells[at(x, y)] === VillageCell.None && !objects.has(at(x, y)) && !wet(x, y);
  /** The border cells of a rectangle (inclusive), minus the gate cells. */
  const ring = (x0: number, y0: number, x1: number, y1: number, gate: (x: number, y: number) => boolean = () => false): Cell[] => {
    const out: Cell[] = [];
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        if ((x === x0 || x === x1 || y === y0 || y === y1) && !gate(x, y)) out.push({ x, y });
      }
    }
    return out;
  };
  const fenceAt = (x: number, y: number): boolean => FENCES.has(objects.get(at(x, y))?.kind ?? -1);
  /**
   * The border of a rectangle to fence in, minus the gate cells and minus the stretches along which a neighbour's
   * fence already runs right beside it or one free tile off: two plots share that fence instead of standing two side
   * by side. The pieces at the ends of a shared stretch stay, and `bridge` joins a piece up with a fence one tile off.
   */
  const fenceRing = (
    x0: number,
    y0: number,
    x1: number,
    y1: number,
    gate?: (x: number, y: number) => boolean,
  ): { border: Cell[]; bridge: (p: Cell, kind: number) => void } => {
    const all = ring(x0, y0, x1, y1, gate);
    const onBorder = new Set(all.map((p) => at(p.x, p.y)));
    const outside = (x: number, y: number): boolean => x < x0 || x > x1 || y < y0 || y > y1;
    /** The way out from a cell on one of the sides; null at a corner. */
    const outward = (p: Cell): readonly [number, number] | null => {
      const dirs = NEIGHBOURS.filter(([dx, dy]) => outside(p.x + dx, p.y + dy));
      return dirs.length === 1 ? dirs[0] : null;
    };
    /** A neighbour's fence that way: 1 or 2 tiles out, else 0. */
    const neighbourFence = (p: Cell, d: readonly [number, number]): number => {
      if (fenceAt(p.x + d[0], p.y + d[1])) return 1;
      return fenceable(p.x + d[0], p.y + d[1]) && fenceAt(p.x + 2 * d[0], p.y + 2 * d[1]) ? 2 : 0;
    };
    const besideFence = (p: Cell): boolean => {
      const d = outward(p);
      return d !== null && neighbourFence(p, d) > 0;
    };
    const shared = new Set(all.filter(besideFence).map((p) => at(p.x, p.y)));
    const border = all.filter((p) => {
      if (!shared.has(at(p.x, p.y))) return true;
      // The end of a shared stretch, next to a stretch of its own: it stays to join the two.
      const [dx, dy] = outward(p)!;
      return [1, -1].some((s) => {
        const q = { x: p.x + s * dy, y: p.y + s * dx };
        return onBorder.has(at(q.x, q.y)) && outward(q) !== null && !shared.has(at(q.x, q.y));
      });
    });
    const bridge = (p: Cell, kind: number): void => {
      for (const d of NEIGHBOURS) if (outside(p.x + d[0], p.y + d[1]) && neighbourFence(p, d) === 2) put(p.x + d[0], p.y + d[1], kind);
    };
    return { border, bridge };
  };
  /** Fences a rectangle in (see fenceRing); at the end every piece is joined up with the pieces next to it (joinFences). */
  const buildFence = (x0: number, y0: number, x1: number, y1: number, gate: (x: number, y: number) => boolean, style: FenceStyle): void => {
    const { border, bridge } = fenceRing(x0, y0, x1, y1, gate);
    for (const p of border) {
      if (!fenceable(p.x, p.y)) continue;
      put(p.x, p.y, JOINS[style][0]);
      bridge(p, JOINS[style][0]);
    }
  };

  // --- square ---
  const c = SIZE / 2;
  const P = 3;
  /**
   * Urbanity, like the climate layers of the world: 1 at the square, falling off outwards, with a wobble so the
   * edge of the centre is not a circle. Town houses stand in the middle, cottages and farms at the edge.
   */
  const urban = (x: number, y: number): number =>
    Math.max(0, Math.min(1, 1.12 - Math.hypot(x - c, y - c) / 24 + (valueNoise(v.x0 + x, v.y0 + y, 9, 4711) - 0.5) * 0.4));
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
  /** Last step of every main road. */
  const roadEnds: Step[] = [];
  for (let a = 0; a < arms; a++) {
    const [dx, dy] = dirs[a];
    // Two tiles wide, starting just outside the square.
    const main = road(c + dx * (P + 1) - Math.abs(dy), c + dy * (P + 1) - Math.abs(dx), dx, dy, rng.int(22, 38), 2);
    if (main.length > 0) roadEnds.push(main[main.length - 1]);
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
    /** Footprint as laid out: west column, bottom row (cells), width and depth in cells. */
    left: number;
    bottom: number;
    w: number;
    d: number;
    face: Face;
    /** In front of the front door. */
    door: Cell;
    /** The cells along the outside of the front wall, the door's among them. */
    front: Cell[];
    doorIdx: number;
    /** Urbanity where it stands. */
    urban: number;
    /** Columns of the vegetable garden beside the house, if it has one. */
    garden?: { x0: number; x1: number };
  }
  const houses: House[] = [];
  /** Builds a house of `type` facing `face` with the north-west cell of its footprint at (fx0, fy0), if there is room. */
  const tryHouse = (type: HouseType, face: Face, fx0: number, fy0: number): boolean => {
    const side = face === Face.East || face === Face.West;
    const fw = side ? type.d : type.w;
    const fd = side ? type.w : type.d;
    // The plot: footprint, a row for the roof behind it, and a tile of breathing space all around.
    if (!rectFree(fx0 - 1, fy0 - 2, fx0 + fw, fy0 + fd)) return false;
    for (let y = fy0 - 2; y <= fy0 + fd; y++) {
      for (let x = fx0 - 1; x <= fx0 + fw; x++) reserved[at(x, y)] = 1;
    }
    const kind = type.kinds[face];
    for (let y = fy0 - 1; y < fy0 + fd; y++) {
      for (let x = fx0; x < fx0 + fw; x++) {
        if (y >= fy0) cells[at(x, y)] = VillageCell.Building;
        cover[at(x, y)] = kind;
      }
    }
    // Sprite anchor: the middle of the front wall's base; the object goes on the footprint cell under it.
    const ax = face === Face.East ? fx0 + fw : face === Face.West ? fx0 : fx0 + fw / 2;
    const ay = face === Face.South ? fy0 + fd : face === Face.North ? fy0 : fy0 + fd / 2;
    const cx = Math.min(fx0 + fw - 1, Math.max(fx0, Math.floor(ax - 0.01)));
    const cy = Math.min(fy0 + fd - 1, Math.max(fy0, Math.floor(ay - 0.01)));
    objects.set(at(cx, cy), { kind, x: ax - (cx + 0.5), y: ay - (cy + 0.5) });
    // The front wall's outside, west to east or north to south, and the door in it.
    const front: Cell[] = [];
    for (let k = 0; k < (side ? fd : fw); k++) {
      if (face === Face.South) front.push({ x: fx0 + k, y: fy0 + fd });
      else if (face === Face.North) front.push({ x: fx0 + k, y: fy0 - 1 });
      else if (face === Face.East) front.push({ x: fx0 + fw, y: fy0 + k });
      else front.push({ x: fx0 - 1, y: fy0 + k });
    }
    const doorIdx = face === Face.South || face === Face.West ? type.door : type.w - 1 - type.door;
    houses.push({ left: fx0, bottom: fy0 + fd - 1, w: fw, d: fd, face, door: front[doorIdx], front, doorIdx, urban: urban(fx0 + fw / 2, fy0 + fd / 2) });
    return true;
  };

  // --- the player's home: on the north side of an east-west road, as close to the square as it fits ---
  const HOME = HOUSES[0];
  const homeSteps = steps.filter((s) => s.dy === 0 && s.width === 2 && Math.abs(s.x - c) >= 8).sort((a, b) => Math.abs(a.x - c) - Math.abs(b.x - c));
  for (const s of homeSteps) {
    // From the road northwards: 3 rows of front yard, the house, 4 rows of back yard, a hedge.
    const left = s.x - HOME.door;
    const bottom = s.y - 4;
    const top = bottom - HOME.d + 1;
    const L = left - 2;
    const R = left + HOME.w + 1;
    const T = top - 6;
    const standX = left + HOME.door + 2;
    let roadFront = true;
    for (let x = L; x <= standX + QUEUE_LENGTH; x++) if (!inside(x, s.y) || cells[at(x, s.y)] !== VillageCell.Road) roadFront = false;
    if (!roadFront || !rectFree(L, T, R, s.y - 1) || !tryHouse(HOME, Face.South, left, top)) continue;
    houses.pop();
    for (let y = T; y <= s.y - 1; y++) {
      for (let x = L; x <= R; x++) {
        reserved[at(x, y)] = 1;
        if (cells[at(x, y)] === VillageCell.None) cells[at(x, y)] = VillageCell.Yard;
        const hedge = y < top - 1 && (y === T || x === L || x === R);
        if (hedge) put(x, y, JOINS.hedge[0]);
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
      house: { x: left + HOME.w / 2, y: bottom + 1 },
      ladder: { x: left + HOME.w + 0.3, y: bottom + 0.4 },
      door: { x: doorX, y: bottom + 1 },
      tree,
      tree2: { x: left + 1, y: top - 4 },
      well: { x: left - 1, y: top - 4 },
      stand,
      shed: { x: standX + 2, y: s.y - 2 },
      queue: Array.from({ length: QUEUE_LENGTH }, (_, k) => ({ x: stand.x + k, y: s.y })),
    };
    // The girl next door's house: right beside the home, facing the same road, so the skylight in its roof is in view
    // whenever the stand is. West of the home if it fits, else east; a different house, so the two are not mixed up.
    const NEIGHBOUR = HOUSES[2];
    const nTop = bottom - NEIGHBOUR.d + 1;
    const spots = [0, 1, 2].flatMap((extra) => [L - 1 - NEIGHBOUR.w - extra, R + 2 + extra]);
    for (const nx of spots) {
      if (!tryHouse(NEIGHBOUR, Face.South, nx, nTop)) continue;
      v.neighbourDoor = houses[houses.length - 1].door;
      break;
    }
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
    // Houses stand on both sides and mostly face the road; now and then one stands side-on.
    for (const side of [-1, 1]) {
      const key = `${roadId}:${side}`;
      if (along < (nextTry.get(key) ?? 2)) continue;
      const u = urban(s.x, s.y);
      const type = pickHouse(u, rng.next());
      const ew = s.dy === 0;
      const toRoad: Face = ew ? (side < 0 ? Face.South : Face.North) : side < 0 ? Face.East : Face.West;
      const sideOn: Face = ew ? (rng.next() < 0.5 ? Face.East : Face.West) : Face.South;
      const face = rng.next() < 0.8 ? toRoad : sideOn;
      const turned = face === Face.East || face === Face.West;
      const fw = turned ? type.d : type.w;
      const fd = turned ? type.w : type.d;
      /** Along the road: the door level with this step when it faces the road, else the middle. */
      const doorAt = face === Face.South || face === Face.West ? type.door : type.w - 1 - type.door;
      const offset = face === toRoad ? doorAt : Math.floor((ew ? fw : fd) / 2);
      let placed = false;
      // In town houses stand right at the road; further out they get a front garden.
      for (let gap = u > 0.55 ? 1 : 2; gap <= 3 && !placed; gap++) {
        if (ew) placed = tryHouse(type, face, s.x - offset, side < 0 ? s.y - gap - fd : s.y + s.width + gap);
        else placed = tryHouse(type, face, side < 0 ? s.x - gap - fw : s.x + s.width + gap, s.y - offset);
      }
      if (placed) nextTry.set(key, along + (ew ? fw : fd) + 2 + rng.int(0, u > 0.6 ? 2 : 5));
    }
  }
  v.houses = houses.length + (v.home ? 1 : 0);
  for (const h of houses) v.doors.push(h.door);

  // --- footpaths: from each front door to the nearest road ---
  const parent = new Int32Array(SIZE * SIZE);
  const walkable = (i: number): boolean =>
    cells[i] !== VillageCell.Building && cells[i] !== VillageCell.Garden && cells[i] !== VillageCell.Yard && wetMemo[i] <= 0;
  const isRoad = (i: number): boolean => cells[i] === VillageCell.Road || cells[i] === VillageCell.Plaza || cells[i] === VillageCell.Path;
  for (const h of houses) {
    const start = at(h.door.x, h.door.y);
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
    // Vegetable gardens out of town, the odd flower bed in it.
    if (rng.next() < 0.3 + (1 - h.urban) * 0.5) {
      const gw = rng.int(2, 5);
      const gd = rng.int(2, 4);
      for (const side of [gardenSide, -gardenSide]) {
        if ((h.face === Face.East && side > 0) || (h.face === Face.West && side < 0)) continue;
        const gx0 = side < 0 ? h.left - 1 - gw : h.left + h.w + 1;
        if (!rectFree(gx0, h.bottom - gd + 1, gx0 + gw - 1, h.bottom)) continue;
        const crop = CROPS[rng.int(0, CROPS.length)];
        const flowers = rng.next() < h.urban * 0.8;
        for (let y = h.bottom - gd + 1; y <= h.bottom; y++) {
          for (let x = gx0; x < gx0 + gw; x++) {
            // Corners are left as grass now and then, so a bed is not a box.
            const corner = (x === gx0 || x === gx0 + gw - 1) && (y === h.bottom - gd + 1 || y === h.bottom);
            if (corner && gw * gd > 4 && hash01(v.x0 + x, v.y0 + y, 515) < 0.45) continue;
            cells[at(x, y)] = VillageCell.Garden;
            put(x, y, flowers ? FLOWERS[Math.floor(hash01(v.x0 + x, v.y0 + y, 516) * FLOWERS.length)] : crop, 0, 0.25);
          }
        }
        h.garden = { x0: gx0, x1: gx0 + gw - 1 };
        break;
      }
    }
    if (rng.next() < 0.7) {
      const tx = gardenSide < 0 ? h.left + h.w + 2 : h.left - 3;
      const ty = h.bottom - 1;
      if (free(tx, ty) && free(tx, ty + 1)) put(tx, ty, rng.next() < 0.45 ? LEMON_TREE : YARD_TREES[rng.int(0, YARD_TREES.length)]);
    }
    // Against the front wall, in the corner furthest from the door: barrels and crates, a woodpile out of town,
    // a flower bed in town.
    if (rng.next() < 0.6) {
      const spot = h.front[h.doorIdx < h.front.length / 2 ? h.front.length - 1 : 0];
      const town = rng.next() < h.urban;
      const r = rng.next();
      const kind = town ? (r < 0.35 ? CRATE_STACK : r < 0.65 ? BARREL : FLOWERBEDS[rng.int(0, 2)]) : r < 0.35 ? WOODPILE : r < 0.7 ? BARREL : CRATE;
      if (cells[at(spot.x, spot.y)] === VillageCell.None && !objects.has(at(spot.x, spot.y))) {
        // Pushed up against the wall.
        const lean = kind === WOODPILE || FLOWERBEDS.includes(kind) ? 0 : 0.3;
        const [wx, wy] = [[0, -lean], [-lean, 0], [0, lean], [lean, 0]][h.face];
        const jitter = rng.range(-0.15, 0.15);
        put(spot.x, spot.y, kind, wx + (h.face % 2 === 0 ? jitter : 0), wy + (h.face % 2 === 1 ? jitter : 0));
      }
    }
  }

  // Everything below draws from its own random stream, so the houses and roads above stay as they were.
  const deco = rng.fork('decor');

  // --- plots: in town a low wall or a hedge (or nothing), out of town a fence; hedges at the back, gaps and bushes ---
  for (const h of houses) {
    const u = h.urban;
    const r = deco.next();
    const style: FenceStyle | null =
      u > 0.65 ? (r < 0.4 ? null : r < 0.85 ? 'wall' : 'hedge') : u > 0.35 ? (r < 0.2 ? null : r < 0.7 ? 'fence' : r < 0.85 ? 'hedge' : 'wall') : r < 0.12 ? null : r < 0.92 ? 'fence' : 'hedge';
    if (!style) continue;
    const top = h.bottom - h.d + 1;
    let x0 = h.left - 1;
    let x1 = h.left + h.w;
    if (h.garden) {
      x0 = Math.min(x0, h.garden.x0 - 1);
      x1 = Math.max(x1, h.garden.x1 + 1);
    }
    let y0 = top - 2;
    const y1 = h.bottom + 1;
    // Out of town, sometimes a chicken run with a coop or a garden shed: on the side without the garden, or else
    // (a run only) behind the house.
    if (style === 'fence' && deco.next() < 0.5) {
      const shed = deco.next() < 0.45;
      // Never in front of a side-on house.
      const east = h.face === Face.West || (h.face !== Face.East && (!h.garden || h.garden.x0 < h.left));
      const rx0 = east ? x1 + 1 : x0 - 4;
      const count = 2 + deco.int(0, 3);
      if (rectFree(rx0, y0, rx0 + 3, y1)) {
        if (east) x1 += 4;
        else x0 -= 4;
        if (shed) {
          put(east ? x1 - 2 : x0 + 2, y0 + 2, SHED, 0, 0.3);
          reserved[at(east ? x1 - 3 : x0 + 3, y0 + 2)] = 1;
        } else {
          put(east ? x1 - 2 : x0 + 2, y0 + 1, COOP, 0, 0.3);
          v.pens.push({ x0: east ? x1 - 3 : x0 + 1, y0: y0 + 2, x1: east ? x1 - 1 : x0 + 3, y1: y1 - 1, animal: 'chicken', count });
        }
      } else if (!shed && h.face !== Face.North && rectFree(x0, y0 - 3, x1, y0 - 1)) {
        y0 -= 3;
        put(x0 + 1, y0 + 1, COOP, 0, 0.3);
        v.pens.push({ x0: x0 + 2, y0: y0 + 1, x1: x1 - 1, y1: y0 + 2, animal: 'chicken', count });
      }
    }
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) reserved[at(x, y)] = 1;
    // Open in front of the house itself; the back sometimes a hedge, its corners sometimes a bush.
    const back: FenceStyle = style === 'fence' && deco.next() < 0.2 ? 'hedge' : style;
    const round = deco.next() < 0.45;
    const open = (x: number, y: number): boolean => {
      if (h.face === Face.South) return y === y1 && x >= h.left && x < h.left + h.w;
      if (h.face === Face.North) return y === y0 && x >= h.left && x < h.left + h.w;
      const inRows = y > h.bottom - h.d && y <= h.bottom;
      return inRows && (h.face === Face.East ? x === x1 : x === x0);
    };
    const { border, bridge } = fenceRing(x0, y0, x1, y1, open);
    for (const p of border) {
      if (!fenceable(p.x, p.y)) continue;
      if (round && p.y === y0 && (p.x === x0 || p.x === x1)) {
        if (deco.next() < 0.6) put(p.x, p.y, BUSHES[deco.int(0, BUSHES.length)], 0, 0, deco.next() < 0.5);
        continue;
      }
      if (p.y !== y0 && p.y !== y1 && deco.next() < 0.06) continue;
      const kind = JOINS[p.y === y0 ? back : style][0];
      put(p.x, p.y, kind);
      bridge(p, kind);
    }
  }

  // --- fields and a pasture at the edge of the village, each with a gate to the road ---
  const outskirts = steps.filter((s) => Math.abs(s.x - c) + Math.abs(s.y - c) > 14);
  let fields = 0;
  let pastures = 0;
  const wantFields = 2 + deco.int(0, 3);
  for (let t = 0; t < 120 && outskirts.length > 0 && (fields < wantFields || pastures < 1); t++) {
    const s = outskirts[deco.int(0, outskirts.length)];
    const pasture = pastures === 0 && (fields >= 1 || deco.next() < 0.3);
    if (!pasture && fields >= wantFields) continue;
    const w = pasture ? deco.int(7, 10) : deco.int(5, 9);
    const d = pasture ? deco.int(5, 7) : deco.int(4, 7);
    const gap = deco.int(1, 3);
    const side = deco.next() < 0.5 ? -1 : 1;
    const ew = s.dy === 0;
    // Beside an east-west road: north or south of it; beside a north-south road: west or east.
    const fx0 = ew ? s.x - deco.int(1, w - 1) : side < 0 ? s.x - gap - w : s.x + s.width + gap;
    const fy0 = ew ? (side < 0 ? s.y - gap - d : s.y + s.width + gap) : s.y - deco.int(1, d - 1);
    const fx1 = fx0 + w - 1;
    const fy1 = fy0 + d - 1;
    if (!rectFree(fx0 - 2, fy0 - 2, fx1 + 2, fy1 + 2)) continue;
    for (let y = fy0 - 1; y <= fy1 + 1; y++) for (let x = fx0 - 1; x <= fx1 + 1; x++) reserved[at(x, y)] = 1;
    // Two gate cells in the side facing the road, level with the road step.
    const gateRow = side < 0 ? fy1 + 1 : fy0 - 1;
    const gateCol = side < 0 ? fx1 + 1 : fx0 - 1;
    const gx = Math.max(fx0, Math.min(fx1 - 1, s.x));
    const gy = Math.max(fy0, Math.min(fy1 - 1, s.y));
    const gate = (x: number, y: number): boolean => (ew ? y === gateRow && (x === gx || x === gx + 1) : x === gateCol && (y === gy || y === gy + 1));
    if (pasture) {
      pastures++;
      for (let y = fy0; y <= fy1; y++) for (let x = fx0; x <= fx1; x++) cells[at(x, y)] = VillageCell.Pasture;
      const hx = deco.next() < 0.5 ? fx0 : fx1;
      put(hx, fy0, HAYSTACK, 0, 0.2);
      v.pens.push({ x0: fx0, y0: fy0 + 1, x1: fx1, y1: fy1, animal: 'sheep', count: 3 + deco.int(0, 4) });
      buildFence(fx0 - 1, fy0 - 1, fx1 + 1, fy1 + 1, gate, 'fence');
    } else {
      fields++;
      // Rows of one or two crops.
      const a = FIELD_CROPS[deco.int(0, FIELD_CROPS.length)];
      const b = deco.next() < 0.5 ? a : FIELD_CROPS[deco.int(0, FIELD_CROPS.length)];
      for (let y = fy0; y <= fy1; y++) {
        for (let x = fx0; x <= fx1; x++) {
          cells[at(x, y)] = VillageCell.Garden;
          put(x, y, (y - fy0) % 2 === 0 ? a : b, 0, 0.25);
        }
      }
      buildFence(fx0 - 1, fy0 - 1, fx1 + 1, fy1 + 1, gate, deco.next() < 0.7 ? 'fence' : 'wall');
    }
    // A shed or a woodpile just outside a far corner.
    const sx = side < 0 ? fx0 - 1 : fx1;
    const sy = ew ? (side < 0 ? fy0 - 2 : fy1 + 3) : fy0 - 2;
    if (rectFree(sx - 1, sy - 2, sx + 2, sy + 1)) {
      const kind = deco.next() < 0.6 ? SHED : WOODPILE;
      put(sx, sy, kind, kind === SHED ? 0.5 : 0, 0.3);
      for (let y = sy - 2; y <= sy; y++) for (let x = sx; x <= sx + 1; x++) reserved[at(x, y)] = 1;
    }
  }

  // --- a pond with lilies, reeds and stones, and a bench to look at it from ---
  for (let t = 0; t < 80; t++) {
    const px = deco.int(EDGE + 5, SIZE - EDGE - 5);
    const py = deco.int(EDGE + 5, SIZE - EDGE - 5);
    const far = Math.abs(px - c) + Math.abs(py - c);
    if (far < 10 || far > 40) continue;
    const rx = deco.range(2.2, 3.8);
    const ry = deco.range(1.6, 2.8);
    const X0 = Math.floor(px - rx) - 2;
    const X1 = Math.ceil(px + rx) + 2;
    const Y0 = Math.floor(py - ry) - 2;
    const Y1 = Math.ceil(py + ry) + 2;
    if (!rectFree(X0, Y0, X1, Y1)) continue;
    const pond: number[] = [];
    for (let y = Y0 + 1; y < Y1; y++) {
      for (let x = X0 + 1; x < X1; x++) {
        const wobble = hash01(v.x0 + x, v.y0 + y, 913) * 0.3;
        if (Math.hypot((x + 0.5 - px) / rx, (y + 0.5 - py) / ry) <= 1.15 - wobble) pond.push(at(x, y));
      }
    }
    if (pond.length < 8) continue;
    for (let y = Y0; y <= Y1; y++) for (let x = X0; x <= X1; x++) reserved[at(x, y)] = 1;
    for (const i of pond) cells[i] = VillageCell.Pond;
    const nextToPond = (i: number): boolean => [i - 1, i + 1, i - SIZE, i + SIZE].some((n) => cells[n] === VillageCell.Pond);
    let lilies = 0;
    for (const i of pond) {
      const rim = [i - 1, i + 1, i - SIZE, i + SIZE].some((n) => cells[n] !== VillageCell.Pond);
      if (rim || lilies >= 3 || deco.next() > 0.35) continue;
      put(i % SIZE, Math.floor(i / SIZE), LILIES, deco.range(-0.2, 0.2), 0);
      lilies++;
    }
    let bench = false;
    for (let y = Y0; y <= Y1; y++) {
      for (let x = X0; x <= X1; x++) {
        const i = at(x, y);
        if (cells[i] !== VillageCell.None || objects.has(i) || !nextToPond(i)) continue;
        if (!bench && y > py + 1 && cells[i - SIZE] === VillageCell.Pond && Math.abs(x - px) < 1.5) {
          put(x, y, BENCH, 0, 0.2);
          bench = true;
          continue;
        }
        const r = deco.next();
        if (r < 0.3) put(x, y, REEDS[deco.int(0, 2)], deco.range(-0.2, 0.2), 0);
        else if (r < 0.4) put(x, y, ROCKS[deco.int(0, 2)], deco.range(-0.2, 0.2), 0);
        else if (r < 0.5) put(x, y, FLOWERS[deco.int(0, FLOWERS.length)]);
      }
    }
    break;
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
    else if (n === 3) put(x, y, FLOWERBEDS[deco.int(0, 2)]);
  });

  // --- street lamps ---
  steps.forEach((s, k) => {
    if (k % 11 !== 5 || s.width < 2) return;
    const side = rng.next() < 0.5 ? -1 : s.width;
    const x = s.x + Math.abs(s.dy) * side;
    const y = s.y + Math.abs(s.dx) * side;
    if (free(x, y)) put(x, y, LAMP);
  });

  // --- the square dressed up: bunting over the roads coming in (banners where it does not fit), a notice board,
  // planters along the edge, a cart by the market ---
  for (const [ex, ey] of [[0, -1], [0, 1], [-1, 0], [1, 0]] as const) {
    // The cells of this edge that a road comes in at, as positions along the edge.
    const along: number[] = [];
    for (let k = -P + 1; k <= P - 1; k++) {
      const x = ex === 0 ? c + k : c + ex * P;
      const y = ey === 0 ? c + k : c + ey * P;
      if (cells[at(x + ex, y + ey)] === VillageCell.Road) along.push(k);
    }
    if (along.length === 0 || along[along.length - 1] - along[0] !== 1) continue;
    const cell = (k: number): Cell => (ex === 0 ? { x: c + k, y: c + ey * P } : { x: c + ex * P, y: c + k });
    const a = cell(along[0] - 1);
    const b = cell(along[1] + 1);
    const ok = (p: Cell): boolean => cells[at(p.x, p.y)] === VillageCell.Plaza && !objects.has(at(p.x, p.y));
    if (!ok(a) || !ok(b)) continue;
    // The bunting stands on its first pole (the west or north one); its other pole three tiles on.
    put(a.x, a.y, ex === 0 ? BUNTING_X : BUNTING_Y);
    reserved[at(b.x, b.y)] = 1;
  }
  let notices = 0;
  let banners = 0;
  for (let y = c - P; y <= c + P; y++) {
    for (let x = c - P; x <= c + P; x++) {
      const i = at(x, y);
      const ox = Math.abs(x - c) === P ? Math.sign(x - c) : 0;
      const oy = Math.abs(y - c) === P ? Math.sign(y - c) : 0;
      // Edge cells only, not the corners.
      if ((ox === 0) === (oy === 0) || cells[i] !== VillageCell.Plaza || objects.has(i) || reserved[i]) continue;
      const opening = (cx: number, cy: number): boolean => cells[at(cx + ox, cy + oy)] === VillageCell.Road;
      if (opening(x, y)) continue;
      const flank = opening(x + oy, y + ox) || opening(x - oy, y - ox);
      if (flank) put(x, y, BANNERS[banners++ % 2], 0, 0.2);
      else if (notices === 0 && oy !== 0 && deco.next() < 0.5) {
        put(x, y, NOTICEBOARD, 0, oy < 0 ? -0.2 : 0.2);
        notices++;
      } else if (deco.next() < 0.4) put(x, y, deco.next() < 0.3 ? FLOWERBEDS[deco.int(0, 2)] : PLANTERS[deco.int(0, 2)], 0, 0.1);
    }
  }
  if (v.market) {
    const mx = v.market.x + Math.sign(v.market.x - c);
    const my = v.market.y;
    if (cells[at(mx, my)] === VillageCell.Plaza && !objects.has(at(mx, my))) put(mx, my, CART, 0, 0.2, mx < c);
  }

  // --- signposts where the main roads leave the village ---
  for (const e of roadEnds) {
    for (const side of [-1, e.width]) {
      const x = e.x + Math.abs(e.dy) * side - e.dx;
      const y = e.y + Math.abs(e.dx) * side - e.dy;
      if (free(x, y)) {
        put(x, y, SIGNPOST);
        break;
      }
    }
  }

  // --- flower pots by the front doors, benches along the roads ---
  for (const h of houses) {
    for (const k of [h.doorIdx - 1, h.doorIdx + 1]) {
      const p = h.front[k];
      if (!p) continue;
      const i = at(p.x, p.y);
      const [wx, wy] = [[0, -0.3], [-0.3, 0], [0, 0.3], [0.3, 0]][h.face];
      if (cells[i] === VillageCell.None && !objects.has(i) && deco.next() < 0.4) put(p.x, p.y, FLOWER_POT, wx, wy);
    }
  }
  steps.forEach((s, k) => {
    if (k % 13 !== 8 || s.dy !== 0) return;
    const y = s.y + s.width;
    if (free(s.x, y) && free(s.x, y + 1)) put(s.x, y, BENCH, 0, 0.1);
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

  // --- greenery: trees between the plots, bushes and flowers along the fences, grass and stones ---
  const open = (x: number, y: number): boolean => {
    if (!inside(x, y, 1)) return false;
    const i = at(x, y);
    return (cells[i] === VillageCell.None || cells[i] === VillageCell.Clearing) && reserved[i] === 0 && !objects.has(i) && !wet(x, y);
  };
  /** Anything bigger than a flower within `r` tiles. */
  const crowded = (x: number, y: number, r: number): boolean => {
    for (let ny = y - r; ny <= y + r; ny++) {
      for (let nx = x - r; nx <= x + r; nx++) {
        const o = inside(nx, ny, 0) ? objects.get(at(nx, ny)) : undefined;
        if (o && !GROUND_COVER.has(o.kind)) return true;
      }
    }
    return false;
  };
  const treeTotal = VILLAGE_TREES.reduce((sum, [, w]) => sum + w, 0);
  const OAK = objectKind('oak_0');
  for (let y = EDGE; y < SIZE - EDGE; y++) {
    for (let x = EDGE; x < SIZE - EDGE; x++) {
      if (!open(x, y)) continue;
      const i = at(x, y);
      const h1 = hash01(v.x0 + x, v.y0 + y, 931);
      const h2 = hash01(v.x0 + x, v.y0 + y, 932);
      const h3 = hash01(v.x0 + x, v.y0 + y, 933);
      // Greenery comes in clumps: groves and thickets where this is high, open grass where it is low.
      const clump = valueNoise(v.x0 + x, v.y0 + y, 6, 555);
      const lush = Math.max(0, Math.min(1, clump * 1.7 - 0.45));
      // Trees keep clear of buildings, roads and each other; big ones want more room.
      if (dist[i] >= 2 && dist[i] <= REACH && h1 < 0.12 * (0.3 + 1.3 * lush) && open(x, y + 1) && !crowded(x, y, 2)) {
        let pick = h2 * treeTotal;
        for (const [kind, w] of VILLAGE_TREES) {
          if (pick < w) {
            const big = BIG_TREES.has(kind) && dist[i] < 3;
            put(x, y, big ? OAK : kind, (h3 - 0.5) * 0.4, 0.2, h3 < 0.5);
            break;
          }
          pick -= w;
        }
        continue;
      }
      if (dist[i] > 2) continue;
      const byFence = NEIGHBOURS.some(([dx, dy]) => FENCES.has(objects.get(at(x + dx, y + dy))?.kind ?? -1));
      const r = (h1 - 0.12) / 0.88;
      const o = (h3 - 0.5) * 0.5;
      const bush = (): number => (lush > 0.6 && h2 < 0.5 ? (h2 < 0.25 ? BUSH_BIG : BUSH_FLOWER) : BUSHES[Math.floor(h2 * BUSHES.length)]);
      if (byFence && r < 0.24 * lush) put(x, y, r < 0.1 * lush ? bush() : FLOWERS[Math.floor(h2 * FLOWERS.length)], o, 0, h2 > 0.5);
      else if (r < 0.06 * lush) put(x, y, FLOWERS[Math.floor(h2 * FLOWERS.length)], o, o);
      else if (r < 0.05 + 0.04 * lush && r >= 0.06 * lush) put(x, y, GRASS[Math.floor(h2 * GRASS.length)], o, o, h2 > 0.5);
      else if (r > 0.2 && r < 0.206) put(x, y, ROCKS[Math.floor(h2 * ROCKS.length)], o, o);
      else if (r > 0.3 && r < 0.3 + 0.05 * lush && !crowded(x, y, 1)) {
        // A thicket: a bush with flowers around it.
        put(x, y, bush(), o, 0, h2 > 0.5);
        for (const [dx, dy] of NEIGHBOURS) {
          if (open(x + dx, y + dy) && hash01(v.x0 + x + dx, v.y0 + y + dy, 934) < 0.5) put(x + dx, y + dy, FLOWERS[Math.floor(h3 * FLOWERS.length)], o, o);
        }
      }
    }
  }

  joinFences(objects);
  return v;
}

/** Gives every fence, wall and hedge piece the look that runs to the pieces of its own kind next to it. */
function joinFences(objects: Map<number, VillageObject>): void {
  const family = (i: number): number[] | undefined => {
    const o = objects.get(i);
    return o ? JOIN_FAMILY.get(o.kind) : undefined;
  };
  const sides: [number, number][] = [[-SIZE, JOIN_SIDES.north], [1, JOIN_SIDES.east], [SIZE, JOIN_SIDES.south], [-1, JOIN_SIDES.west]];
  const joined: [number, VillageObject][] = [];
  for (const i of objects.keys()) {
    const kinds = family(i);
    if (!kinds) continue;
    const x = i % SIZE;
    let mask = 0;
    for (const [d, bit] of sides) {
      // No joining across the left or right edge of the grid.
      if ((d === 1 && x === SIZE - 1) || (d === -1 && x === 0)) continue;
      if (family(i + d) === kinds) mask |= bit;
    }
    joined.push([i, { kind: kinds[mask], x: 0, y: 0 }]);
  }
  for (const [i, o] of joined) objects.set(i, o);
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

  /** The villages whose area overlaps the local-tile rectangle (inclusive). */
  within(lx0: number, ly0: number, lx1: number, ly1: number): VillageLayout[] {
    const o = this.origins;
    const out: VillageLayout[] = [];
    for (let i = 0; i < this.layouts.length; i++) {
      const x = o[i * 2];
      const y = o[i * 2 + 1];
      if (x > lx1 || y > ly1 || x + SIZE <= lx0 || y + SIZE <= ly0) continue;
      out.push((this.layouts[i] ??= buildVillage(this.sites[i], this.seed, this.isWater)));
    }
    return out;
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
