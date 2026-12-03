/**
 * Buildings and other boxy things, modelled in 3D and drawn in the isometric view (see iso.ts):
 * houses, market stalls, the lemonade stands, sheds, coops, crates, benches, planters, and the fence, wall and
 * hedge pieces that join up with their neighbours.
 *
 * Every model is anchored where the game puts it: houses at the middle of the front wall's base, everything else
 * at the middle of its front edge or of its tile. Fronts face south (to the lower left on screen).
 * Light comes from the left: south faces are lit, east faces in shade, tops brightest.
 */
import { Rng } from '../../src/engine/math/Rng.ts';
import { type RGBA, type Ramp, clamp, hex, ramp, shadeRamp } from './raster.ts';
import { type FaceShader, IsoCanvas, LIGHT, type V3, faceLight, groundRect, lit, normalOf, turned } from './iso.ts';
import { GIRL, GIRL_HEAD } from './people.ts';
import type { Sprite } from './sprites.ts';
import { STONE } from './sprites.ts';

const T = 16;

const ROOF_RED = ramp('#4a1f1c', '#6e2c24', '#933c2c', '#b8523a', '#d2704a', '#e6936a');
const ROOF_THATCH = ramp('#4a3a1c', '#6e5828', '#927a38', '#b69a4c', '#d2b864', '#e8d488');
const ROOF_BROWN = ramp('#2c1c14', '#47301f', '#65462c', '#84603c', '#a37c50', '#bf9a6a');
const WALL_CREAM = ramp('#8e7a5c', '#bfa982', '#e8d6ae', '#f6ead0');
const WALL_STONE = ramp('#5e5650', '#827870', '#a89c8e', '#c8bca8');
const WALL_WOOD = ramp('#4a3020', '#6a4830', '#8c6644', '#a88458');
const WALL_ROSE = ramp('#8a5c50', '#b88474', '#e0b09c', '#f2d0c0');
const BEAM = ramp('#2a170d', '#4a2a17', '#6b3f22');
const PLANK = ramp('#3e2414', '#663d22', '#8e5a32', '#ad7442', '#c88f58');
const PLASTER_OCHRE = ramp('#8a6a3c', '#b88f54', '#e2c088', '#f0d6a4');
const ROOF_SLATE = ramp('#1f2630', '#2d3846', '#3f4e60', '#56687c', '#708498', '#90a2b2');
const ROOF_SHINGLE = ramp('#2e1a10', '#4e2e1c', '#704428', '#925e38', '#b27a4a', '#cc9a64');
const SHUTTER_GREEN = ramp('#1a3322', '#2c5434', '#447a4a');
const SHUTTER_BLUE = ramp('#1a2840', '#2c4466', '#44658e');
const SHUTTER_RED = ramp('#40180f', '#6c2e22', '#94453a');
const IRON = ramp('#1c1e24', '#2e3038', '#4a4e58', '#6c727e');
const DOOR_BROWN = ramp('#2e1c12', '#553420', '#7a4e2e', '#9c6a40');
const DOOR_GREEN = ramp('#14261c', '#24442e', '#366442', '#4c8458');
const DOOR_BLUE = ramp('#16202e', '#263a54', '#38587c', '#5078a0');
const OUTLINE = ramp('#1a1216', '#2e2228');
const WOOD = ramp('#3a2416', '#5c3c24', '#86603a', '#a8804e', '#c8a06a');
const HEDGE = ramp('#14301c', '#1f4826', '#2e6430', '#447f3a', '#62a048', '#86bc5a');
const FOUNDATION: Ramp = STONE.slice(1);
const CREAM = hex('#f6f0e0');
const LEMON = hex('#f4dc4a');
const LEMON_LIGHT = hex('#fbee7a');
const LEMON_DARK = hex('#c8a82c');
const BANNER_EDGE = hex('#b8862c');

/** Light on each kind of face. */
const SOUTH = LIGHT.south;
const EAST = LIGHT.east;
const TOP = LIGHT.top;
const NORTH = LIGHT.north;
const WEST = LIGHT.west;

/** Light on a slope spanned by a and b (see faceLight). */
function slopeLight(a: V3, b: V3): number {
  return faceLight(normalOf(a, b));
}

type Shade = FaceShader | RGBA;

/** The same shader under another light. */
function under(s: Shade, light: number): Shade {
  if (typeof s !== 'function') return lit(s, light);
  return (u, v, U, V, p) => {
    const c = s(u, v, U, V, p);
    return c ? lit(c, light) : null;
  };
}

/** A box lit the usual way: `side` on the south and east faces, `top` on top. */
function box(c: IsoCanvas, p: V3, w: number, d: number, h: number, side: Shade, top: Shade = side): void {
  c.box(p, w, d, h, { top: under(top, TOP), south: under(side, SOUTH), east: under(side, EAST), north: under(side, NORTH), west: under(side, WEST) });
}

/** Offset brick/stone pattern on a wall, from face pixels. */
function brick(r: Ramp, x: number, y: number, rng: Rng): RGBA {
  const row = Math.floor(y / 3);
  if (y % 3 === 2 || (x + (row % 2) * 3) % 6 === 5) return r[1];
  return r[rng.next() < 0.25 ? 3 : 2];
}

/** Small hash of integer coordinates to [0, 1). */
function hash(x: number, y: number, z = 0): number {
  let h = (Math.floor(x) * 374761393 + Math.floor(y) * 668265263 + Math.floor(z) * 2147483647) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function finish(c: IsoCanvas, name: string, anchor: V3, shadow: V3[][] = []): Sprite {
  c.outline(OUTLINE);
  return c.sprite(name, anchor, shadow);
}

// --- houses ---

type RoofKind = 'tile' | 'thatch' | 'slate' | 'shingle';
/** What a wall is made of. Timber is half-timbering: dark beams with plaster between them. */
type Mat = 'plaster' | 'timber' | 'plank' | 'clapboard' | 'stone';

interface HouseStyle {
  /** Footprint in tiles (must match village.ts). */
  tiles: number;
  depth: number;
  /** Tile column (0-based, from the west) the door is in. */
  doorCell: number;
  /** Wall height; with `split` the ground storey is `split` high and the rest is the upper storey. */
  wallH: number;
  split?: number;
  lower: Mat;
  upper?: Mat;
  plaster: Ramp;
  roof: Ramp;
  roofKind: RoofKind;
  /** Hipped roof (sloping on all four sides) instead of a gable. */
  hip?: boolean;
  /** Ridge height above the eaves. */
  rise: number;
  door: Ramp;
  shutters: Ramp | null;
  /** Chimney position along the house (0 west .. 1 east), or none. */
  chimney: number | null;
  dormer?: boolean;
  /** A lean-to on the east end, this many tiles of the width: an open woodshed or a closed room. */
  annex?: { tiles: number; open: boolean };
  /** A little roof over the front door (two storeys only). */
  porch?: boolean;
  lantern?: boolean;
  /** Chance of a flower box under a front window. */
  boxes: number;
  /** A workshop: the bay by the door stands open on the goods inside. */
  workshop?: boolean;
}

const PLINTH = 4;
/** Ground shadows fall north-east (to the right on screen), this far per pixel of height. */
const SHADOW_K = 0.3;

const mod = (a: number, n: number): number => ((a % n) + n) % n;

/** Convex hull of 2D points (monotone chain). */
function hull(pts: [number, number][]): [number, number][] {
  const p = [...pts].sort((a, b) => a[0] - b[0] || a[1] - b[1]);
  const cross = (o: [number, number], a: [number, number], b: [number, number]): number => (a[0] - o[0]) * (b[1] - o[1]) - (a[1] - o[1]) * (b[0] - o[0]);
  const lower: [number, number][] = [];
  for (const q of p) {
    while (lower.length >= 2 && cross(lower[lower.length - 2], lower[lower.length - 1], q) <= 0) lower.pop();
    lower.push(q);
  }
  const upper: [number, number][] = [];
  for (const q of [...p].reverse()) {
    while (upper.length >= 2 && cross(upper[upper.length - 2], upper[upper.length - 1], q) <= 0) upper.pop();
    upper.push(q);
  }
  return [...lower.slice(0, -1), ...upper.slice(0, -1)];
}

/** The shadow a box `h` high standing on the ground rectangle (model coordinates of `c`) casts: swept north-east. */
function castShadow(c: IsoCanvas, x0: number, y0: number, x1: number, y1: number, h: number): V3[] {
  const s = h * SHADOW_K;
  const pts: [number, number][] = [];
  for (const [x, y] of [[x0, y0], [x1, y0], [x1, y1], [x0, y1]] as const) {
    const [tx, ty] = turned([x, y, 0], c.turn);
    pts.push([tx, ty], [tx + s, ty - s]);
  }
  return hull(pts).map(([x, y]) => [x, y, 0]);
}

/** Colour of wall material `m` at (u, z): u along the wall (of length U), z up from the ground, in a storey from zLo to zHi. */
function wallPx(st: HouseStyle, m: Mat, u: number, z: number, U: number, zLo: number, zHi: number, braced: (cell: number) => boolean, rng: Rng): RGBA {
  if (z < PLINTH && m !== 'stone') return brick(FOUNDATION, u, z + 1, rng);
  switch (m) {
    case 'stone':
      return z < PLINTH - 1 ? brick(FOUNDATION, u, z, rng) : brick(WALL_STONE, u, z, rng);
    case 'plank': {
      if (u % 4 === 3) return PLANK[1];
      const board = Math.floor(u / 4);
      return PLANK[hash(board, z >> 3, 11) < 0.3 ? 3 : hash(board, 5) < 0.5 ? 2 : 3];
    }
    case 'clapboard': {
      const row = Math.floor((z - PLINTH) / 3);
      const k = (z - PLINTH) % 3;
      if (k === 0) return PLANK[1];
      if (k === 2) return PLANK[hash(row, u >> 4, 3) < 0.4 ? 4 : 3];
      return PLANK[hash(row, u >> 4, 4) < 0.5 ? 2 : 3];
    }
    case 'plaster': {
      // Corner stones.
      if (u < 3 || u >= U - 3) {
        const block = Math.floor(z / 4);
        const wide = (block + (u < 3 ? 0 : 1)) % 2 === 0;
        if (u < 2 || u >= U - 2 || wide) return z % 4 === 0 ? STONE[2] : STONE[(block * 7) % 3 === 0 ? 3 : 4];
      }
      return st.plaster[rng.next() < 0.05 ? 3 : rng.next() < 0.03 ? 1 : 2];
    }
    case 'timber': {
      if (u < 2 || u >= U - 2) return BEAM[u === 0 || u === U - 1 ? 0 : 1];
      if (z >= zHi - 2) return BEAM[z === zHi - 1 ? 1 : 2];
      if (z < zLo + 2) return BEAM[z === zLo ? 1 : 2];
      if (mod(u, T) === 0 || mod(u, T) === T - 1) return BEAM[1];
      const cell = Math.floor(u / T);
      if (braced(cell)) {
        // A diagonal brace across the panel, leaning one way or the other.
        const fx = (mod(u, T) - 1) / (T - 3);
        const fz = (z - zLo - 2) / Math.max(1, zHi - zLo - 5);
        const lean = cell % 2 === 0 ? fz : 1 - fz;
        if (Math.abs(fx - lean) < 1.4 / (T - 3)) return BEAM[2];
      }
      return st.plaster[rng.next() < 0.05 ? 3 : 2];
    }
  }
}

/** A window: glass 8 square with its bottom-left glass pixel at (0, 0), then frame, sill and shutters around it. */
function windowPx(du: number, dz: number, st: HouseStyle): RGBA | null {
  if (du >= -1 && du <= 8 && dz >= -1 && dz <= 8) {
    if (du < 0 || du > 7 || dz < 0 || dz > 7) return BEAM[0];
    if (du === 3 || du === 4 || dz === 3 || dz === 4) return BEAM[2];
    const dv = 7 - dz;
    if (du + dv < 4) return hex('#cfe8f4');
    if (du + dv < 7) return hex('#8fc0de');
    return hex(dv > 5 ? '#4a7ea6' : '#6aa2c8');
  }
  if (dz === -2 && du >= -2 && du <= 9) return hex('#d8c8a4');
  const s = st.shutters;
  if (s && dz >= 0 && dz <= 7 && (du === -3 || du === -2 || du === 9 || du === 10)) {
    if (du === -3 || du === 10) return s[0];
    return dz % 3 === 1 ? s[1] : s[2];
  }
  return null;
}

/** Roof tiles, slates, shingles or thatch on a slope; rows run along the eaves (constant height). */
function roofTex(st: HouseStyle, light: number, eaveZ: number, rise: number, run: number, along: 0 | 1, rng: Rng, clip?: (p: V3) => number): FaceShader {
  const rows = Math.max(2, Math.round(Math.hypot(run, rise)));
  return (_u, _v, _U, _V, p) => {
    const edge = clip ? clip(p) : Infinity;
    if (edge < -0.01) return null;
    const t = clamp((p[2] - eaveZ) / rise, 0, 1);
    const row = Math.min(rows - 1, Math.floor(t * rows));
    const fromRidge = rows - 1 - row;
    const a = Math.floor(p[along] + 512);
    let l = 0.84 - (1 - t) * 0.4;
    switch (st.roofKind) {
      case 'tile': {
        const band = Math.floor(fromRidge / 4);
        if (fromRidge % 4 === 3) l -= 0.3;
        else if (fromRidge % 4 === 0) l += 0.1;
        if ((a + band * 3) % 6 === 0) l -= 0.18;
        break;
      }
      case 'slate': {
        const band = Math.floor(fromRidge / 3);
        if (fromRidge % 3 === 2) l -= 0.32;
        if ((a + band * 2) % 5 === 0) l -= 0.2;
        break;
      }
      case 'shingle': {
        const band = Math.floor(fromRidge / 3);
        if (fromRidge % 3 === 2) l -= 0.26;
        if ((a + band * 2) % 4 === 0) l -= 0.16;
        if (hash(a >> 2, band, 9) < 0.15) l -= 0.1;
        break;
      }
      case 'thatch': {
        const band = Math.floor(fromRidge / 4);
        if ((a * 7 + band * 3) % 5 === 0) l -= 0.2;
        if (fromRidge % 7 === 6) l -= 0.15;
        break;
      }
    }
    if (fromRidge < 2) l = fromRidge === 0 ? 0.95 : 0.5;
    if (edge < 1.6) l = edge < 0.8 ? 0.95 : 0.45;
    if (row === 0) l = st.roofKind === 'thatch' ? 0.3 : 0.08;
    return lit(shadeRamp(st.roof, l, a, row, 0.6, (rng.next() - 0.5) * 0.5), light);
  };
}

/** A box of colour `c`, lit the usual way. */
function plainBox(c: IsoCanvas, p: V3, w: number, d: number, h: number, side: RGBA, top: RGBA = side): void {
  box(c, p, w, d, h, side, top);
}

/** How far the roof juts out over the front and back walls, in art pixels. */
const EAVE = 5;
/**
 * Least roof pitch (rise over run). In a 2:1 projection a roof of about 45° shows its far slope edge-on, in line with
 * the ridge, so a gable reads as a lean-to; a steeper roof gives the gable a clear peak from every side.
 */
const MIN_PITCH = 1.35;

/** A house; `turn` quarter turns bring its front from the south round to the east, north or west. */
function house(name: string, seed: number, style: HouseStyle, turn = 0): Sprite {
  const st: HouseStyle = { ...style, rise: Math.round(Math.max(style.rise, ((style.depth * T) / 2 + EAVE) * MIN_PITCH)) };
  const rng = new Rng(seed);
  const c = new IsoCanvas(turn);
  const W = st.tiles * T;
  const D = st.depth * T;
  const H = st.wallH;
  const split = st.split ?? H;
  const upper = st.upper ?? st.lower;
  const x0 = -W / 2;
  const x1 = W / 2;
  const annexW = st.annex ? st.annex.tiles * T : 0;
  /** East end of the main block. */
  const xm = x1 - annexW;
  const Wm = xm - x0;
  const cells = st.tiles - (st.annex?.tiles ?? 0);
  const doorH = Math.min(17, split - 5);
  const doorU = st.doorCell * T + 3;
  const twoStorey = st.split !== undefined;
  const winLow = H >= 22 || twoStorey ? 7 : 5;
  const winUp = split + 5;
  // Which cells get a window downstairs and upstairs; a timber panel without one gets a brace instead.
  const lowWin = Array.from({ length: cells }, (_, k) => k !== st.doorCell && rng.next() < 0.82);
  const upWin = Array.from({ length: cells }, () => rng.next() < 0.85);
  const box3d = Array.from({ length: cells }, () => rng.next() < st.boxes);
  // The back and the west end (they show when the house is turned).
  const backLow = Array.from({ length: cells }, () => rng.next() < 0.6);
  const backUp = Array.from({ length: cells }, () => rng.next() < 0.7);
  const westLow = rng.next() < 0.6;
  const bay = st.workshop ? { u0: st.doorCell * T + 1, u1: Math.min(Wm, (st.doorCell + 2) * T) - 1, top: Math.min(split, H) - 5 } : null;

  /** Wall pixel at (u, z) of a wall `U` long, with its windows from `win(u, z)`. */
  const wall = (u: number, z: number, U: number, win: (u: number, z: number) => RGBA | null, braced: (low: boolean, cell: number) => boolean, light: number): RGBA | null => {
    const w = win(u, z);
    let col: RGBA;
    if (w) col = w;
    else if (z < split) col = wallPx(st, st.lower, u, z, U, PLINTH, split, (k) => braced(true, k), rng);
    else col = wallPx(st, upper, u, z, U, split, H, (k) => braced(false, k), rng);
    // Shade under the eaves.
    if (z >= H - 3) col = lit(col, z >= H - 1 ? 0.55 : 0.72);
    return lit(col, light);
  };

  // Front wall: door, windows (shutters, sills), braces in the timber panels without a window.
  const frontWin = (u: number, z: number): RGBA | null => {
    if (bay && u >= bay.u0 && u <= bay.u1 && z < bay.top) {
      if (u <= bay.u0 + 1 || u >= bay.u1 - 1) return BEAM[u === bay.u0 || u === bay.u1 ? 0 : 1];
      return null;
    }
    if (bay && u >= bay.u0 && u <= bay.u1 && z < bay.top + 2) return BEAM[z === bay.top ? 0 : 1];
    const du = u - doorU;
    if (!bay && du >= -1 && du <= 10 && z <= doorH) {
      if (du < 0 || du > 9 || z === doorH) return BEAM[0];
      if (z === 0) return STONE[4];
      if (du === 7 && z === 8) return hex('#f0d060');
      if (du === 7 && z === 7) return hex('#a88028');
      if (du % 3 === 2) return st.door[1];
      return st.door[z > doorH - 3 ? 3 : 2];
    }
    const cell = Math.floor(u / T);
    if (cell >= cells) return null;
    const wu = u - (cell * T + 4);
    if (lowWin[cell]) {
      const w = windowPx(wu, z - winLow, st);
      if (w) return w;
    }
    if (twoStorey && upWin[cell]) {
      const w = windowPx(wu, z - winUp, st);
      if (w) return w;
    }
    return null;
  };
  const frontBraced = (low: boolean, k: number): boolean => (low ? !lowWin[k] && k !== st.doorCell : !upWin[k]);
  c.quad([x0, 0, H], [Wm, 0, 0], [0, 0, -H], (u, v) => {
    const z = H - 1 - v;
    if (bay && u >= bay.u0 + 2 && u <= bay.u1 - 2 && z < bay.top) return null;
    return wall(u, z, Wm, frontWin, frontBraced, SOUTH);
  });

  // East wall of the main block: a window per storey in the middle.
  const eastWinU = Math.floor((st.depth - 1) / 2) * T + 4;
  const eastLow = rng.next() < 0.75;
  const eastWin = (u: number, z: number): RGBA | null => {
    const wu = u - eastWinU;
    if (eastLow) {
      const w = windowPx(wu, z - winLow, st);
      if (w) return w;
    }
    return twoStorey ? windowPx(wu, z - winUp, st) : null;
  };
  c.quad([xm, -D, H], [0, D, 0], [0, 0, -H], (u, v) => wall(u, H - 1 - v, D, eastWin, (low, k) => (low ? !eastLow : false) || k !== Math.floor(eastWinU / T), EAST));

  // Back wall and west end: windows only.
  const backWin = (u: number, z: number): RGBA | null => {
    const cell = Math.floor(u / T);
    const wu = u - (cell * T + 4);
    if (backLow[cell]) {
      const w = windowPx(wu, z - winLow, st);
      if (w) return w;
    }
    return twoStorey && backUp[cell] ? windowPx(wu, z - winUp, st) : null;
  };
  c.quad([x0, -D, H], [Wm, 0, 0], [0, 0, -H], (u, v) => wall(u, H - 1 - v, Wm, backWin, (low, k) => (low ? !backLow[k] : !backUp[k]), NORTH));
  const westWin = (u: number, z: number): RGBA | null => {
    const wu = u - eastWinU;
    if (westLow) {
      const w = windowPx(wu, z - winLow, st);
      if (w) return w;
    }
    return twoStorey ? windowPx(wu, z - winUp, st) : null;
  };
  c.quad([x0, -D, H], [0, D, 0], [0, 0, -H], (u, v) => wall(u, H - 1 - v, D, westWin, (low, k) => (low ? !westLow : false) || k !== Math.floor(eastWinU / T), WEST));

  // The floor between the storeys juts out a little all round.
  if (twoStorey) box(c, [x0 - 1.5, -D - 1.5, split - 1], Wm + 3, D + 3, 2, BEAM[1], BEAM[2]);

  // Roof.
  const o = EAVE;
  const run = D / 2 + o;
  const eaveZ = H - 3;
  const ridgeZ = eaveZ + st.rise;
  if (st.hip) {
    const left = (p: V3): number => p[0] - (x0 - o + ((p[2] - eaveZ) / st.rise) * run);
    const right = (p: V3): number => xm + o - ((p[2] - eaveZ) / st.rise) * run - p[0];
    const inside = (p: V3): number => Math.min(left(p), right(p));
    const slope = (o3: V3, a: V3, b: V3, along: 0 | 1, clip?: (p: V3) => number, tri = false): void =>
      c.quad(o3, a, b, roofTex(st, slopeLight(a, b), eaveZ, st.rise, run, along, rng, clip), tri);
    slope([x0 - o, o, eaveZ], [Wm + 2 * o, 0, 0], [0, -run, st.rise], 0, inside);
    slope([x0 - o, -D - o, eaveZ], [Wm + 2 * o, 0, 0], [0, run, st.rise], 0, inside);
    slope([xm + o, o, eaveZ], [0, -(D + 2 * o), 0], [-run, -run, st.rise], 1, undefined, true);
    slope([x0 - o, o, eaveZ], [0, -(D + 2 * o), 0], [run, -run, st.rise], 1, undefined, true);
    c.quad([x0 - o, o, eaveZ], [Wm + 2 * o, 0, 0], [0, 0, -2], BEAM[1]);
    c.quad([x0 - o, -D - o, eaveZ], [Wm + 2 * o, 0, 0], [0, 0, -2], lit(BEAM[1], NORTH));
    c.quad([xm + o, o, eaveZ], [0, -(D + 2 * o), 0], [0, 0, -2], lit(BEAM[1], EAST));
    c.quad([x0 - o, o, eaveZ], [0, -(D + 2 * o), 0], [0, 0, -2], lit(BEAM[1], WEST));
  } else {
    const ox = 3;
    // Gable ends: the upper wall material, with an attic vent. The peak is the ridge (eaveZ + rise): any higher and
    // the wall pokes up through the roof.
    for (const [gx, light] of [[xm, EAST], [x0, WEST]] as const) c.quad([gx, -D, H], [0, D, 0], [0, D / 2, ridgeZ - H], (_u, _v, _U, _V, p) => {
      const z = Math.floor(p[2]);
      const along = Math.floor(p[1] + D);
      const mid = Math.abs(p[1] + D / 2);
      let col: RGBA;
      if (mid < 2.5 && z >= H + st.rise * 0.25 && z < H + st.rise * 0.25 + 4) col = mid < 1 ? BEAM[0] : hex('#2a2224');
      else if (upper === 'timber') col = mid < 1 || z === Math.floor(H + st.rise * 0.55) ? BEAM[1] : st.plaster[2];
      else col = wallPx(st, upper, along, z, D, H, H + st.rise, () => false, rng);
      return lit(col, light * 0.94);
    }, true);
    const along: V3 = [Wm + 2 * ox, 0, 0];
    const up: V3 = [0, -run, st.rise];
    const down: V3 = [0, run, st.rise];
    c.quad([x0 - ox, o, eaveZ], along, up, roofTex(st, slopeLight(along, up), eaveZ, st.rise, run, 0, rng));
    c.quad([x0 - ox, -D - o, eaveZ], along, down, roofTex(st, slopeLight(along, down), eaveZ, st.rise, run, 0, rng));
    c.quad([x0 - ox, o, eaveZ], along, [0, 0, -2], BEAM[1]);
    c.quad([x0 - ox, -D - o, eaveZ], along, [0, 0, -2], lit(BEAM[1], NORTH));
    for (const [bx, light] of [[xm + ox, EAST], [x0 - ox, WEST]] as const) {
      c.quad([bx, o, eaveZ], [0, -run, st.rise], [0, 0, -2], lit(BEAM[2], light));
      c.quad([bx, -D / 2, ridgeZ], [0, -run, -st.rise], [0, 0, -2], lit(BEAM[2], light));
    }
  }

  // A dormer in the front slope over a window cell; left out when that slope is turned away from the viewer (north
  // or west), where only its back would poke up over the ridge.
  if (st.dormer && turn < 2) {
    // Over the cell next to the door; on a hipped roof in the middle, clear of the hips.
    const cell = st.doorCell + 1 < cells ? st.doorCell + 1 : Math.max(0, st.doorCell - 1);
    const xd = st.hip ? (x0 + xm) / 2 : x0 + cell * T + T / 2;
    const yF = -3;
    const zRoof = eaveZ + ((o - yF) / run) * st.rise;
    const zTop = Math.round(zRoof + 8);
    const zBase = zRoof - 6;
    // Back to where its ridge runs into the main roof.
    const back = o - ((zTop + 6 - eaveZ) / st.rise) * run - 1;
    c.quad([xd - 6, yF, zTop], [12, 0, 0], [0, 0, -(zTop - zBase)], (u, v) => {
      const z = zTop - 1 - v;
      const du = u - 3;
      const dz = z - (zTop - 8);
      if (du >= -1 && du <= 6 && dz >= -1 && dz <= 6) {
        if (du < 0 || du > 5 || dz < 0 || dz > 5) return BEAM[0];
        if (du === 2 || dz === 2) return BEAM[2];
        return hex(du + (5 - dz) < 4 ? '#cfe8f4' : '#6aa2c8');
      }
      return upper === 'timber' || upper === 'plaster' ? st.plaster[2] : wallPx(st, upper, u, z, 12, 0, zTop, () => false, rng);
    });
    c.quad([xd + 6, back, zTop], [0, yF - back, 0], [0, 0, -(zTop - zBase)], lit(st.plaster[1], EAST));
    c.quad([xd - 6, back, zTop], [0, yF - back, 0], [0, 0, -(zTop - zBase)], lit(st.plaster[1], WEST));
    c.quad([xd - 6, yF, zTop], [12, 0, 0], [6, 0, 6], (upper === 'timber' || upper === 'plaster' ? st.plaster[2] : PLANK[2]), true);
    const dr = (o3: V3, a: V3, b: V3): void => c.quad(o3, a, b, roofTex(st, slopeLight(a, b), zTop - 1, 7, 7, 1, rng));
    dr([xd - 7.5, yF + 2, zTop - 1], [0, back - yF - 2, 0], [7.5, 0, 7]);
    dr([xd + 7.5, yF + 2, zTop - 1], [0, back - yF - 2, 0], [-7.5, 0, 7]);
    c.quad([xd - 7.5, yF + 2, zTop - 1], [7.5, 0, 7], [0, 0, -1.5], BEAM[1]);
    c.quad([xd, yF + 2, zTop + 6], [7.5, 0, -7], [0, 0, -1.5], BEAM[1]);
  }

  // Lean-to on the east end.
  if (st.annex) {
    const Ha = Math.min(16, H - 6);
    const ya = -3;
    const yb = -D + 6;
    const plank = (light: number): FaceShader => (u, v) => lit(wallPx(st, 'plank', u, Ha - 1 - v + PLINTH, annexW, 0, Ha, () => false, rng), light);
    c.quad([xm, ya, Ha], [annexW, 0, 0], [0, 0, -Ha], (u, v, U, V, p) => {
      const z = Ha - 1 - v;
      if (st.annex?.open && u >= 2 && u < U - 2 && z < Ha - 3) {
        // Stacked logs, ends on.
        if (z >= Ha - 6) return hex('#2a1c14');
        const lx = mod(u - 2 + (Math.floor(z / 4) % 2) * 2, 4);
        const lz = mod(z, 4);
        const d = Math.hypot(lx - 1.5, lz - 1.5);
        return d < 1.1 ? hex('#d8b47c') : d < 1.9 ? hex('#a87a48') : hex('#4a3020');
      }
      if (u < 2 || u >= U - 2) return BEAM[1];
      if (!st.annex?.open) {
        const w = windowPx(u - (U / 2 - 4), z - 5, { ...st, shutters: null });
        if (w) return w;
      }
      return plank(SOUTH)(u, v, U, V, p);
    });
    c.quad([x1, yb, Ha], [0, ya - yb, 0], [0, 0, -Ha], plank(EAST));
    c.quad([xm, yb, Ha], [annexW, 0, 0], [0, 0, -Ha], plank(NORTH));
    const annexRoof = { ...st, roofKind: st.roofKind === 'thatch' ? 'thatch' : 'shingle', roof: st.roofKind === 'thatch' ? st.roof : ROOF_BROWN } as const;
    const rr = roofTex(annexRoof, slopeLight([0, -1, 0], [-(annexW + 2), 0, 9]), Ha - 1, 9, annexW + 2, 1, rng);
    // Rows along the eave (north-south): sample the shader with the slope turned so height still drives the rows.
    c.quad([x1 + 2, ya + 3, Ha - 1], [0, yb - ya - 5, 0], [-(annexW + 2), 0, 9], rr);
    c.quad([x1 + 2, ya + 3, Ha - 1], [-(annexW + 2), 0, 9], [0, 0, -1.5], BEAM[1]);
  }

  // Open workshop: the inside of the bay, with goods.
  if (bay) {
    const bx0 = x0 + bay.u0 + 2;
    const bw = bay.u1 - bay.u0 - 3;
    const dark = (light: number): FaceShader => (u) => lit(PLANK[u % 4 === 3 ? 0 : 1], light);
    c.quad([bx0, -D + 2, H], [bw, 0, 0], [0, 0, -H], dark(0.62));
    c.quad([bx0, -D + 2, H], [0, D - 2, 0], [0, 0, -H], dark(0.45));
    c.quad([bx0 + bw, -D + 2, H], [0, D - 2, 0], [0, 0, -H], dark(0.5));
    c.quad([bx0, -D + 2, 0.05], [bw, 0, 0], [0, D - 2, 0], (u, v) => lit(hex((u * 3 + v * 5) % 7 === 0 ? '#5a4632' : '#3e2f22'), 0.9));
    // Goods: crates, a barrel, sacks.
    const crateFace: FaceShader = (u, v, U, V) => (u === 0 || v === 0 || u === U - 1 || v === V - 1 || u === v ? WALL_WOOD[1] : WALL_WOOD[3]);
    box(c, [bx0 + 2, -D + 4, 0], 9, 8, 8, crateFace, crateFace);
    box(c, [bx0 + 3, -D + 5, 8], 7, 7, 6, crateFace, crateFace);
    box(c, [bx0 + 13, -D + 5, 0], 7, 7, 10, (u) => (u % 3 === 0 ? WOOD[1] : WOOD[3]), WOOD[2]);
    plainBox(c, [bx0 + 13, -D + 5, 3], 7.2, 7.2, 1, hex('#4a4e58'));
    box(c, [bx0 + 22, -D + 6, 0], 6, 5, 5, hex('#d8ccb0'), hex('#ece2c8'));
    box(c, [bx0 + 4, -D + 16, 0], 5, 5, 4, hex('#d8ccb0'), hex('#ece2c8'));
  }

  // Chimney.
  if (st.chimney !== null) {
    const cx = Math.round(x0 + st.chimney * (Wm - 8) + 1);
    const brickTex: FaceShader = (u, v) => brick(FOUNDATION, u, v, rng);
    const zc = H + 2;
    box(c, [cx, -D / 2 - 8, zc], 6, 6, ridgeZ + 5 - zc, brickTex, STONE[1]);
    box(c, [cx - 1, -D / 2 - 9, ridgeZ + 5], 8, 8, 2, STONE[3], STONE[5]);
  }

  // Front details: step, flower boxes, lantern, porch.
  if (!bay) box(c, [x0 + doorU - 1, 0, 0], 12, 3, 2, STONE[3], STONE[4]);
  const petals = [hex('#e8506a'), hex('#f2d24a'), hex('#f6f0e0'), hex('#ec7aa0'), hex('#9a6ad8')];
  for (let k = 0; k < cells; k++) {
    if (!box3d[k]) continue;
    const storeyWin = twoStorey ? upWin[k] : lowWin[k];
    if (!storeyWin) continue;
    const zB = (twoStorey ? winUp : winLow) - 5;
    const bx = x0 + k * T + 3;
    box(c, [bx, 0, zB], 10, 2.5, 2.5, (u) => (u % 5 === 4 ? PLANK[1] : PLANK[2]), PLANK[0]);
    const tint = petals[(k + seed) % petals.length];
    for (let i = 0; i < 5; i++) {
      box(c, [bx + i * 2, 0.5, zB + 2.5], 1, 1, 1, hex('#3a7a30'), hex('#5aa03c'));
      box(c, [bx + i * 2 + (i % 2), 0.5, zB + 3.5], 1.5, 1.5, 1, i % 2 === 0 ? tint : petals[(k + seed + 2) % petals.length]);
    }
  }
  if (st.lantern && !bay) {
    const lx = x0 + doorU + 11;
    const lz = Math.min(doorH - 2, 13);
    box(c, [lx, 0, lz + 4], 1, 2, 1, IRON[1]);
    box(c, [lx - 0.5, 1, lz], 2.5, 2.5, 4, hex('#ffd56a'), IRON[1]);
    box(c, [lx - 1, 0.5, lz + 4], 3.5, 3.5, 1, IRON[2]);
  }
  if (st.porch && twoStorey && !bay) {
    const pc = x0 + doorU + 5;
    const pz = doorH + 4;
    c.quad([pc - 8, 5, pz - 1], [16, 0, 0], [0, -5, 4], roofTex(st, slopeLight([16, 0, 0], [0, -5, 4]), pz - 1, 4, 5, 0, rng));
    c.quad([pc - 8, 5, pz - 1], [16, 0, 0], [0, 0, -1.5], BEAM[1]);
    for (const bx of [pc - 7, pc + 6]) box(c, [bx, 0, pz - 4], 1, 4, 1, BEAM[1]);
  }

  return finish(c, name, [0, 0, 0], [castShadow(c, x0 - 1, -D - 1, x1 + 1, 1, H + st.rise * 0.6)]);
}

// --- small buildings ---

/** A wooden shed two tiles wide with a door in front and a pitched roof. */
function shed(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const c = new IsoCanvas();
  const W = 26;
  const D = 18;
  const H = 17;
  const plank: FaceShader = (u, v) => (u % 5 === 4 ? WALL_WOOD[1] : WALL_WOOD[v < 2 ? 1 : rng.next() < 0.1 ? 3 : 2]);
  c.quad([-W / 2, 0, H], [W, 0, 0], [0, 0, -H], (u, v, U, V, p) => {
    const du = u - (W / 2 - 5);
    if (du >= -1 && du <= 10 && v >= 3) {
      if (du < 0 || du > 9 || v === 3) return BEAM[0];
      if ((du === 2 || du === 7) && v > 4) return WALL_WOOD[1];
      return (u + v) % 9 === 0 ? WALL_WOOD[1] : WALL_WOOD[3];
    }
    return plank(u, v, U, V, p);
  });
  c.quad([W / 2, -D, H], [0, D, 0], [0, 0, -H], under(plank, EAST));
  c.quad([W / 2, -D, H], [0, D, 0], [0, D / 2, 9], under(plank, EAST * 0.94), true);
  const roof = (light: number): FaceShader => (u, v, _U, V) => {
    const row = V - 1 - v;
    let l = 0.8 - (row / V) * 0.35;
    if (row % 3 === 2) l -= 0.25;
    if (v === 0) l = 0.1;
    return lit(shadeRamp(ROOF_BROWN, l, u, row, 0.5), light);
  };
  c.quad([-W / 2 - 2, 3, H - 2], [W + 4, 0, 0], [0, -(D / 2 + 3), 11], roof(1));
  c.quad([-W / 2 - 2, -D - 3, H - 2], [W + 4, 0, 0], [0, D / 2 + 3, 11], roof(0.72));
  c.quad([W / 2 + 2, 3, H - 2], [0, -(D / 2 + 3), 11], [0, 0, -2], lit(BEAM[2], EAST));
  c.quad([W / 2 + 2, -D / 2, H + 9], [0, -(D / 2 + 3), -11], [0, 0, -2], lit(BEAM[2], EAST));
  return finish(c, name, [0, 0, 0], [castShadow(c, -W / 2, -D, W / 2, 1, H + 9)]);
}

/** A chicken coop: a little red-roofed hut on legs with a ramp. */
function coop(name: string): Sprite {
  const c = new IsoCanvas();
  const W = 16;
  const D = 12;
  for (const [x, y] of [[-W / 2, -2], [W / 2 - 2, -2], [W / 2 - 2, -D]] as const) box(c, [x, y, 0], 2, 2, 5, WOOD[1]);
  const plank: FaceShader = (u) => (u % 4 === 3 ? WOOD[1] : WOOD[3]);
  box(c, [-W / 2, -D, 5], W, D, 10, plank, WOOD[2]);
  // Hatch in front and a ramp down to the ground.
  c.quad([-2, 0.01, 12], [5, 0, 0], [0, 0, -6], BEAM[0]);
  c.quad([-2, 7, 0], [5, 0, 0], [0, -7, 6], (_u, v) => (v % 2 === 0 ? WOOD[1] : WOOD[3]));
  const roof = (light: number): FaceShader => (u, v) => lit(ROOF_RED[v === 0 ? 0 : (u + v) % 4 === 0 ? 2 : 3 + (v > 4 ? 1 : 0)], light);
  c.quad([-W / 2 - 2, 2, 14], [W + 4, 0, 0], [0, -(D / 2 + 2), 8], roof(1));
  c.quad([-W / 2 - 2, -D - 2, 14], [W + 4, 0, 0], [0, D / 2 + 2, 8], roof(0.72));
  c.quad([W / 2, -D, 15], [0, D, 0], [0, D / 2, 7], lit(WOOD[3], EAST), true);
  return finish(c, name, [0, 0, 0], [castShadow(c, -W / 2, -D, W / 2, 1, 18)]);
}

// --- stalls and stands ---

/** Striped awning sloping down from the back posts to the front, with a scalloped edge. */
function awning(c: IsoCanvas, x0: number, x1: number, yBack: number, yFront: number, zBack: number, zFront: number, stripe: RGBA): void {
  const w = x1 - x0;
  const cloth = (light: number): FaceShader => (u) => lit(Math.floor(u / 4) % 2 === 0 ? stripe : CREAM, light);
  c.quad([x0, yFront, zFront], [w, 0, 0], [0, yBack - yFront, zBack - zFront], (u, v, U, V, p) => cloth(v < 2 ? 0.86 : 1)(u, v, U, V, p));
  // Valance hanging down at the front.
  c.quad([x0, yFront, zFront], [w, 0, 0], [0, 0, -3], (u, v) => (v === 2 && u % 4 === 3 ? null : lit(Math.floor(u / 4) % 2 === 0 ? stripe : CREAM, 0.84)));
  c.quad([x1, yBack, zBack], [0, yFront - yBack, zFront - zBack], [0, 0, -2], lit(stripe, EAST * 0.9));
}

/** Front of a counter with a banner showing `lemons` lemons, in face pixels. */
function bannerFront(W: number, H: number, lemons: number): FaceShader {
  const bx0 = Math.round(W * 0.15);
  const bx1 = W - 1 - bx0;
  const by0 = 1;
  const by1 = H - 3;
  return (u, v) => {
    if (u >= bx0 && u <= bx1 && v >= by0 && v <= by1) {
      if (u === bx0 || u === bx1 || v === by0 || v === by1) return BANNER_EDGE;
      for (let k = 0; k < lemons; k++) {
        const cx = bx0 + ((bx1 - bx0) * (k + 1)) / (lemons + 1);
        const cy = (by0 + by1) / 2 + 0.5;
        const d = Math.hypot((u + 0.5 - cx) / 3.6, (v + 0.5 - cy) / ((by1 - by0) * 0.32));
        if (d <= 1) return d > 0.7 && u + v > cx + cy ? LEMON_DARK : u + v < cx + cy - 2 ? LEMON_LIGHT : LEMON;
      }
      if (lemons === 1 && (v === by0 + 2 || v === by1 - 2) && (u - bx0 < 5 || bx1 - u < 5) && u !== bx0 + 1 && u !== bx1 - 1) return BANNER_EDGE;
      return CREAM;
    }
    return u % 5 === 4 ? WALL_WOOD[1] : WALL_WOOD[v > H - 3 ? 1 : 2];
  };
}

const PLANK_TOP: FaceShader = (u, v) => (v % 3 === 2 ? WALL_WOOD[2] : WALL_WOOD[u % 9 === 0 ? 2 : 3]);

/** A round lemon on a board, facing south in the plane y = `y`, centred at (x, z). */
function lemonSign(c: IsoCanvas, x: number, y: number, z: number, r: number): void {
  c.quad([x - r - 1, y, z + r + 2], [2 * r + 2, 0, 0], [0, 0, -(2 * r + 3)], (u, v) => {
    const dx = u + 0.5 - (r + 1);
    const dz = v + 0.5 - (r + 2);
    // A leaf on top.
    if (dz < -r + 0.5 && dz > -r - 2 && dx > 0 && dx < 3) return dz < -r - 0.8 ? hex('#3a7a30') : hex('#5aa03c');
    const d = Math.hypot(dx / (r + 0.6), dz / r);
    if (d > 1) return null;
    if (d > 0.82) return LEMON_DARK;
    if (Math.abs(dx) < 0.6 && d < 0.6) return hex('#fff6c0');
    return dx + dz < -2 ? LEMON_LIGHT : LEMON;
  });
}

/** Little pennants on a string between two points on the front (y = `y`) at height z, sagging in the middle. */
function pennants(c: IsoCanvas, x0: number, x1: number, y: number, z: number, sag: number, colours: RGBA[]): void {
  const L = x1 - x0;
  for (let i = 0; i <= L; i++) {
    const t = i / L;
    const zz = z - sag * 4 * t * (1 - t);
    c.quad([x0 + i, y, zz + 0.5], [1, 0, 0], [0, 0, -0.8], OUTLINE[1]);
    if (i % 5 === 1 && i + 4 <= L) c.quad([x0 + i, y + 0.1, zz], [4, 0, 0], [2, 0, -4.5], colours[Math.floor(i / 5) % colours.length], true);
  }
}

/** An A-frame chalkboard standing on the ground at x, facing south. */
function chalkboard(c: IsoCanvas, x: number, y: number): void {
  c.quad([x, y - 3, 13], [7, 0, 0], [0, 3, -13], (u, v, U, V) => {
    if (u === 0 || u === U - 1 || v === 0 || v === V - 1) return WOOD[3];
    if (v === 3 && u > 1 && u < U - 2) return hex('#f4dc4a');
    if ((v === 6 || v === 9) && u > 1 && u < U - 2 - (v % 2)) return hex('#e8e4d8');
    return hex('#2c3430');
  });
  c.quad([x, y - 3, 13], [7, 0, 0], [0, -3, -13], lit(WOOD[1], 0.8));
}

/**
 * The player's stand: a counter 28 wide and 10 deep whose top is 12 pixels up (where the game puts the stock),
 * with a banner on the front, a lemon sign on two posts above the counter and a chalkboard beside it.
 */
function lemonadeStand(name: string): Sprite {
  const c = new IsoCanvas();
  const W = 28;
  const D = 10;
  const H = 12;
  c.quad([-W / 2, 0, H], [W, 0, 0], [0, 0, -H], bannerFront(W, H, 1));
  c.quad([W / 2, -D, H], [0, D, 0], [0, 0, -H], under((u: number, v: number) => (u % 5 === 4 ? WALL_WOOD[1] : WALL_WOOD[v > H - 3 ? 1 : 2]), EAST));
  c.quad([-W / 2 - 1, -D - 1, H], [W + 2, 0, 0], [0, D + 2, 0], under(PLANK_TOP, TOP));
  c.quad([-W / 2 - 1, 1, H], [W + 2, 0, 0], [0, 0, -1.5], WALL_WOOD[3]);
  // Two posts at the back corners carry a sign board with a lemon on it.
  for (const x of [-W / 2, W / 2 - 2]) box(c, [x, -D, H], 2, 2, 19, WOOD[2], WOOD[3]);
  box(c, [-W / 2 + 1, -D + 2, H + 14], W - 2, 1, 5, (u, v, U, V) => (u === 0 || v === 0 || u === U - 1 || v === V - 1 ? WOOD[1] : u % 6 < 3 ? hex('#f2cf4a') : CREAM), WOOD[3]);
  lemonSign(c, 0, -D + 3.2, H + 19, 4);
  pennants(c, -W / 2 + 1, W / 2 - 1, -D + 3, H + 13, 3, [hex('#f2cf4a'), CREAM, hex('#e8803a')]);
  chalkboard(c, -W / 2 - 8, 3);
  return finish(c, name, [0, 0, 0], [castShadow(c, -W / 2, -D, W / 2, 1, H + 6)]);
}

/** The big stand: a counter 40 wide and 12 deep (top 14 up) under a striped awning on two back posts, a lemon on top. */
function bigStand(name: string): Sprite {
  const c = new IsoCanvas();
  const W = 40;
  const D = 12;
  const H = 14;
  for (const x of [-W / 2, W / 2 - 2]) box(c, [x, -D - 1, 0], 2, 2, 32, WOOD[2], WOOD[3]);
  c.quad([-W / 2, 0, H], [W, 0, 0], [0, 0, -H], bannerFront(W, H, 2));
  c.quad([W / 2, -D, H], [0, D, 0], [0, 0, -H], under((u: number, v: number) => (u % 6 === 5 ? WALL_WOOD[1] : WALL_WOOD[v > H - 3 ? 1 : 2]), EAST));
  c.quad([-W / 2 - 1, -D - 1, H], [W + 2, 0, 0], [0, D + 2, 0], under(PLANK_TOP, TOP));
  c.quad([-W / 2 - 1, 1, H], [W + 2, 0, 0], [0, 0, -1.5], WALL_WOOD[3]);
  awning(c, -W / 2 - 2, W / 2 + 2, -D - 2, 3, 34, 27, hex('#f2cf4a'));
  lemonSign(c, 0, -D - 2, 40, 6);
  chalkboard(c, -W / 2 + 1, 7);
  return finish(c, name, [0, 0, 0], [castShadow(c, -W / 2 - 2, -D - 2, W / 2 + 2, 3, 30)]);
}

/** A market stall: a counter with a pitcher and lemons on it under a striped awning. */
function stall(name: string, seed: number, stripe: RGBA): Sprite {
  const rng = new Rng(seed);
  const c = new IsoCanvas();
  const W = 30;
  const D = 12;
  const H = 12;
  for (const [x, y] of [[-W / 2, -D - 1], [W / 2 - 2, -D - 1], [-W / 2, -1], [W / 2 - 2, -1]] as const) box(c, [x, y, 0], 2, 2, y > -2 ? 26 : 31, WOOD[2], WOOD[3]);
  const planks: FaceShader = (u, v) => (u % 5 === 4 ? WALL_WOOD[1] : WALL_WOOD[v > H - 3 ? 1 : 2]);
  box(c, [-W / 2 + 1, -D, 0], W - 2, D - 1, H, planks, PLANK_TOP);
  // Goods: a pitcher of lemonade and a row of lemons.
  box(c, [-W / 2 + 5, -D / 2 - 1, H], 3, 3, 5, (_u, v) => (v < 2 ? hex('#e8f4f8') : LEMON), hex('#a8d0e0'));
  for (let i = 0; i < 5; i++) {
    const x = -W / 2 + 12 + i * 3 + rng.int(0, 1);
    box(c, [x, -D / 2 + rng.int(-2, 1), H], 2, 2, 2, LEMON, LEMON_LIGHT);
  }
  awning(c, -W / 2 - 2, W / 2 + 2, -D - 2, 2, 31, 26, stripe);
  return finish(c, name, [0, 0, 0], [castShadow(c, -W / 2 - 2, -D - 2, W / 2 + 2, 2, 26)]);
}

// --- props ---

/** An open wooden bin; the game draws its contents on top (9 pixels up). */
function storageCrate(name: string): Sprite {
  const c = new IsoCanvas();
  const W = 22;
  const D = 12;
  const H = 9;
  const side: FaceShader = (u, v, U) => (u === 2 || u === U - 3 ? hex('#6c727e') : v % 3 === 1 ? WALL_WOOD[1] : WALL_WOOD[u % 7 === 3 ? 3 : 2]);
  c.quad([-W / 2, 0, H], [W, 0, 0], [0, 0, -H], side);
  c.quad([W / 2, -D, H], [0, D, 0], [0, 0, -H], under(side, EAST));
  c.quad([-W / 2, -D, H], [W, 0, 0], [0, D, 0], (u, v, U, V) => (u === 0 || v === 0 || u === U - 1 || v === V - 1 ? WALL_WOOD[3] : WALL_WOOD[0]));
  return finish(c, name, [0, 0, 0], [castShadow(c, -W / 2, -D, W / 2, 1, H)]);
}

/** A wooden crate with braces. */
function crate(name: string): Sprite {
  const c = new IsoCanvas();
  const S = 9;
  const face: FaceShader = (u, v, U, V) => {
    if (u === 0 || v === 0 || u === U - 1 || v === V - 1) return WALL_WOOD[1];
    if (u === v || u === v + 1) return WALL_WOOD[1];
    return WALL_WOOD[v % 3 === 0 ? 2 : 3];
  };
  box(c, [-S / 2, -S, 0], S, S, S, face, face);
  return finish(c, name, [0, -S / 2, 0], [castShadow(c, -S / 2, -S, S / 2, 0.5, S)]);
}

/** A bench along the tile, seat facing south. */
function bench(name: string): Sprite {
  const c = new IsoCanvas();
  const W = 18;
  for (const x of [-W / 2 + 1, W / 2 - 3]) {
    box(c, [x, -1, 0], 2, 1, 5, WALL_WOOD[0]);
    box(c, [x, -5, 0], 2, 1, 11, WALL_WOOD[1]);
  }
  box(c, [-W / 2, -5, 5], W, 5, 1.5, WALL_WOOD[2], WALL_WOOD[3]);
  box(c, [-W / 2, -6, 8], W, 1, 4, WALL_WOOD[2], WALL_WOOD[3]);
  return finish(c, name, [0, -2, 0]);
}

/** A planter box (or a bed edged with stones) full of flowers, anchored at its middle. */
function planter(name: string, seed: number, petals: RGBA[], W = 14, D = 6, H = 5, edge: 'wood' | 'stone' = 'wood', count = 9): Sprite {
  const rng = new Rng(seed);
  const c = new IsoCanvas();
  const side: FaceShader =
    edge === 'wood'
      ? (u, v) => (v === 0 ? WALL_WOOD[3] : u % 5 === 4 ? WALL_WOOD[1] : WALL_WOOD[2])
      : (u, v) => (v === 0 ? STONE[5] : u % 4 === 3 ? STONE[2] : STONE[hash(u >> 2, v, 5) < 0.4 ? 4 : 3]);
  const rim = edge === 'wood' ? WALL_WOOD[3] : STONE[5];
  box(c, [-W / 2, -D, 0], W, D, H, side, (u, v, U, V) => (u === 0 || v === 0 || u === U - 1 || v === V - 1 ? rim : hex('#5a3c26')));
  for (let i = 0; i < count; i++) {
    const x = -W / 2 + 1 + rng.int(0, W - 3);
    const y = -D + 1 + rng.int(0, D - 3);
    const h = 1 + rng.int(0, 2);
    box(c, [x, y, H], 1, 1, h, hex('#3a7a30'), hex('#5aa03c'));
    box(c, [x, y, H + h], 2, 2, 1, petals[rng.int(0, petals.length - 1)]);
  }
  return finish(c, name, [0, -D / 2, 0], [castShadow(c, -W / 2, -D, W / 2, 0.5, H)]);
}

/** Three crates stacked against each other, lemons in the open one. */
function crateStack(name: string): Sprite {
  const c = new IsoCanvas();
  const face: FaceShader = (u, v, U, V) => {
    if (u === 0 || v === 0 || u === U - 1 || v === V - 1) return WALL_WOOD[1];
    if (u === v || u === v + 1) return WALL_WOOD[1];
    return WALL_WOOD[v % 3 === 0 ? 2 : 3];
  };
  box(c, [-9, -9, 0], 9, 9, 9, face, face);
  box(c, [1, -8, 0], 8, 8, 8, face, face);
  box(c, [-7, -8, 9], 8, 8, 7, face, face);
  for (const [x, y] of [[2, -7], [5, -6], [3, -4], [6, -3]] as const) box(c, [x, y, 8], 2, 2, 1.5, LEMON, LEMON_LIGHT);
  return finish(c, name, [0, -4, 0], [castShadow(c, -9, -9, 9, 0.5, 14)]);
}

/** A notice board on two posts under a little roof, with notes pinned on it. */
function noticeboard(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const c = new IsoCanvas();
  const W = 18;
  for (const x of [-W / 2, W / 2 - 2]) box(c, [x, -2, 0], 2, 2, 22, WOOD[2], WOOD[3]);
  const paper = [hex('#f6f0e0'), hex('#f2e2a0'), hex('#e8d8c8')];
  const notes: [number, number, number, number, RGBA][] = [];
  for (let i = 0; i < 5; i++) {
    const w = 3 + rng.int(0, 2);
    notes.push([2 + rng.int(0, W - 6 - w), 1 + rng.int(0, 5), w, 3 + rng.int(0, 2), paper[i % 3]]);
  }
  c.quad([-W / 2 + 1, 0.2, 19], [W - 2, 0, 0], [0, 0, -11], (u, v, U, V) => {
    if (u === 0 || v === 0 || u === U - 1 || v === V - 1) return WOOD[1];
    for (const [nx, ny, nw, nh, col] of notes) {
      if (u >= nx && u < nx + nw && v >= ny && v < ny + nh) return u === nx + 1 && v === ny ? hex('#c8403a') : v === ny + 2 && u > nx ? hex('#8a8070') : col;
    }
    return u % 4 === 0 ? WOOD[2] : WOOD[3];
  });
  c.quad([W / 2 - 1, -2, 19], [0, 2.2, 0], [0, 0, -11], lit(WOOD[1], EAST));
  const roof = (light: number): FaceShader => (u, v) => lit(ROOF_SHINGLE[v === 0 ? 0 : (u + v * 2) % 4 === 0 ? 2 : 3], light);
  c.quad([-W / 2 - 2, 3, 21], [W + 4, 0, 0], [0, -4, 4], roof(1));
  c.quad([-W / 2 - 2, -5, 21], [W + 4, 0, 0], [0, 4, 4], roof(0.72));
  return finish(c, name, [0, -1, 0], [castShadow(c, -W / 2, -2, W / 2, 0, 14)]);
}

/** Bunting: two poles three tiles apart with pennants on a sagging string; along X (east) or along Y (south). */
function bunting(name: string, alongY: boolean): Sprite {
  const c = new IsoCanvas();
  const L = 3 * T;
  const top = 30;
  const colours = [hex('#d8463a'), hex('#f2cf4a'), hex('#3a6ab0'), hex('#f6f0e0'), hex('#5aa03c'), hex('#e8803a')];
  const at = (t: number, z: number): V3 => (alongY ? [0, t, z] : [t, 0, z]);
  const step: V3 = alongY ? [0, 1, 0] : [1, 0, 0];
  for (const t of [0, L]) {
    const [x, y] = at(t, 0);
    box(c, [x - 1, y - 1, 0], 2, 2, top + 2, WOOD[2], WOOD[3]);
    box(c, [x - 1.5, y - 1.5, top + 2], 3, 3, 1.5, hex('#f2cf4a'));
  }
  const sag = 7;
  for (let i = 1; i < L; i++) {
    const t = i / L;
    const z = top - sag * 4 * t * (1 - t);
    c.quad(at(i, z + 0.5), step, [0, 0, -0.8], OUTLINE[1]);
    if (i % 6 === 2 && i + 5 < L) {
      const col = colours[Math.floor(i / 6) % colours.length];
      c.quad(at(i, z), [step[0] * 5, step[1] * 5, 0], [step[0] * 2.5, step[1] * 2.5, -7], alongY ? lit(col, EAST * 1.1) : col, true);
    }
  }
  return finish(c, name, [0, 0, 0]);
}

// --- fences, walls and hedges ---

/** Bits of a join mask (same as JOIN_SIDES in the game). */
const N = 1;
const E = 2;
const S = 4;
const Wb = 8;

/** Calls `arm` for each side in the mask with the box that runs from the middle of the tile to that edge. */
function arms(mask: number, half: number, arm: (p: V3, w: number, d: number) => void): void {
  const h = T / 2;
  if (mask & N) arm([-half, -h, 0], 2 * half, h - half);
  if (mask & Wb) arm([-h, -half, 0], h - half, 2 * half);
  if (mask & E) arm([half, -half, 0], h - half, 2 * half);
  if (mask & S) arm([-half, half, 0], 2 * half, h - half);
}

function fence(mask: number): Sprite {
  const c = new IsoCanvas();
  box(c, [-1, -1, 0], 2, 2, 11, WOOD[2], WOOD[4]);
  const h = T / 2;
  for (const z of [4, 8]) {
    if (mask & N) box(c, [-0.5, -h, z], 1, h - 1, 2, WOOD[3], WOOD[4]);
    if (mask & Wb) box(c, [-h, -0.5, z], h - 1, 1, 2, WOOD[3], WOOD[4]);
    if (mask & E) box(c, [1, -0.5, z], h - 1, 1, 2, WOOD[3], WOOD[4]);
    if (mask & S) box(c, [-0.5, 1, z], 1, h - 1, 2, WOOD[3], WOOD[4]);
  }
  return finish(c, `fence_${mask}`, [0, 0, 0]);
}

function wall(mask: number): Sprite {
  const c = new IsoCanvas();
  const half = 3;
  const H = 9;
  const stone: FaceShader = (_u, _v, _U, _V, p) => {
    const z = Math.floor(p[2]);
    const along = Math.floor(p[0] + p[1] * 0.999);
    const row = Math.floor(z / 3);
    if (z % 3 === 2 || (along + row * 3) % 6 === 5) return STONE[2];
    return STONE[hash(along >> 1, row, 7) < 0.3 ? 4 : 3];
  };
  const cap: RGBA = STONE[5];
  box(c, [-half, -half, 0], 2 * half, 2 * half, H, stone, cap);
  arms(mask, half, (p, w, d) => box(c, p, w, d, H, stone, cap));
  return finish(c, `wall_${mask}`, [0, 0, 0]);
}

function hedge(mask: number): Sprite {
  const c = new IsoCanvas();
  const half = 5;
  const H = 14;
  const leaves = (light: number): FaceShader => (_u, _v, _U, _V, p) => {
    const n = hash(p[0] + p[1] * 0.5, p[1] - p[0] * 0.3, p[2]);
    const up = p[2] / H;
    const l = clamp(0.25 + up * 0.55 + (n - 0.5) * 0.5, 0, 1) * light;
    return shadeRamp(HEDGE, l, Math.floor(p[0] - p[1]), Math.floor(p[2]), 0.7);
  };
  const shade = { top: leaves(1.1), south: leaves(0.95), east: leaves(0.72) };
  c.box([-half, -half, 0], 2 * half, 2 * half, H, shade);
  arms(mask, half, (p, w, d) => c.box(p, w, d, H, shade));
  return finish(c, `hedge_${mask}`, [0, 0, 0], [groundRect(-half, -half, half + 2, half + 1)]);
}

/** Suffix of a house sprite per facing (quarter turns from the south); must match FACINGS in village.ts. */
const FACING_SUFFIX = ['', '_e', '_n', '_w'];

/** A house facing each of the four ways. */
/** Letters for paint on a roof, 5 rows high. */
const PAINT_FONT: Record<string, readonly string[]> = {
  N: ['1...1', '11..1', '1.1.1', '1..11', '1...1'],
  O: ['111', '1.1', '1.1', '1.1', '111'],
  S: ['111', '1..', '111', '..1', '111'],
  U: ['1.1', '1.1', '1.1', '1.1', '111'],
  G: ['111', '1..', '1.1', '1.1', '111'],
  A: ['111', '1.1', '111', '1.1', '1.1'],
  R: ['11.', '1.1', '11.', '1.1', '1.1'],
  '!': ['1', '1', '1', '.', '1'],
};
const PAINT_LINES = ['NO', 'SUGAR!'];
/** Letters painted, in the order mum paints them. */
export const PAINT_LETTERS = PAINT_LINES.join('').length;

/**
 * What mum paints on the front slope of the player's home (`house_0`, facing south) once she has had enough of Sam
 * taking her sugar: the first `letters` letters of NO SUGAR!, in runny white paint. Only the paint is drawn, on the
 * slope exactly where the roof is (same anchor and depth as the house), so the game lays it over the house.
 */
function roofPaint(name: string, style: HouseStyle, letters: number): Sprite {
  const rise = Math.round(Math.max(style.rise, ((style.depth * T) / 2 + EAVE) * MIN_PITCH));
  const W = style.tiles * T;
  const D = style.depth * T;
  const run = D / 2 + EAVE;
  const eaveZ = style.wallH - 3;
  const ox = 3;
  const along: V3 = [W + 2 * ox, 0, 0];
  const up: V3 = [0, -run, rise];
  const U = Math.round(Math.hypot(...along));
  const V = Math.round(Math.hypot(...up));

  // The text as a bitmap, top row first, every font pixel 2 × 2; runs of paint drip down from some bottom edges.
  const scale = 2;
  const lineW = (line: string): number => [...line].reduce((w, ch) => w + PAINT_FONT[ch][0].length + 1, -1) * scale;
  const textH = (PAINT_LINES.length * 5 + (PAINT_LINES.length - 1) * 2) * scale;
  const top = Math.floor((V - textH) / 2) + 2;
  const paint = new Set<string>();
  const rng = new Rng(77);
  let n = 0;
  PAINT_LINES.forEach((line, li) => {
    let x = Math.floor((U - lineW(line)) / 2);
    const y0 = top + li * 7 * scale;
    for (const ch of line) {
      const glyph = PAINT_FONT[ch];
      if (n++ < letters) {
        glyph.forEach((row, gy) => {
          for (let gx = 0; gx < row.length; gx++) {
            if (row[gx] !== '1') continue;
            for (let dy = 0; dy < scale; dy++) for (let dx = 0; dx < scale; dx++) paint.add(`${x + gx * scale + dx},${y0 + gy * scale + dy}`);
            const bottom = gy === glyph.length - 1 || glyph[gy + 1][gx] !== '1';
            if (bottom && rng.next() < 0.45) {
              const drip = 1 + Math.floor(rng.next() * 4);
              for (let k = 0; k < drip; k++) paint.add(`${x + gx * scale + (k % 2)},${y0 + (gy + 1) * scale + k}`);
            }
          }
        });
      }
      x += (glyph[0].length + 1) * scale;
    }
  });

  const c = new IsoCanvas(0);
  const light = slopeLight(along, up);
  const white = [hex('#fbf7ec'), hex('#ebe4d2')];
  c.quad([-W / 2 - ox, EAVE, eaveZ], along, up, (u, v) => {
    const row = V - 1 - v;
    return paint.has(`${u},${row}`) ? lit(white[(u * 7 + row * 3) % 5 === 0 ? 1 : 0], light) : null;
  });
  return c.sprite(name, [0, 0, 0]);
}

function facings(name: string, seed: number, st: HouseStyle): Sprite[] {
  return FACING_SUFFIX.map((suffix, turn) => house(name + suffix, seed, st, turn));
}

/** The player's home (and a common village house): half-timbered under red tiles. */
const HOME_STYLE: HouseStyle = {
  wallH: 24, rise: 24, boxes: 0.6, tiles: 4, depth: 3, doorCell: 1, lower: 'timber', plaster: WALL_CREAM, roof: ROOF_RED, roofKind: 'tile', door: DOOR_BROWN,
  shutters: SHUTTER_GREEN, chimney: 0.15,
};

/** How the skylight looks: dark, the lamp on behind it, or open with the girl next door looking out. */
const SKYLIGHTS = ['', '_lit', '_peek'] as const;
type SkylightLook = (typeof SKYLIGHTS)[number];

/**
 * A skylight in the front slope of a house facing south, over the door, where the girl next door has her room:
 * only the skylight (and her head), at the house's anchor, so the game lays it over whichever house she lives in.
 */
function skylight(name: string, style: HouseStyle, look: SkylightLook): Sprite {
  const rise = Math.round(Math.max(style.rise, ((style.depth * T) / 2 + EAVE) * MIN_PITCH));
  const run = (style.depth * T) / 2 + EAVE;
  const eaveZ = style.wallH - 3;
  const up: V3 = [0, -run, rise];
  const along: V3 = [12, 0, 0];
  // From 35% to 65% up the slope, a hair above it so it is drawn over the roof.
  const from = 0.35;
  const length = 0.3;
  const lift = 0.6;
  const n = normalOf(along, up);
  const xc = -(style.tiles * T) / 2 + style.doorCell * T + T / 2;
  const at = (t: number): V3 => [xc - 6 + n[0] * lift, EAVE - run * t + n[1] * lift, eaveZ + rise * t + n[2] * lift];
  const side: V3 = [up[0] * length, up[1] * length, up[2] * length];
  const V = Math.round(Math.hypot(run, rise) * length);
  const light = slopeLight(along, up);
  const glass = look === '_lit' ? ['#fff4c0', '#ffd870'] : look === '_peek' ? ['#3a2a1c', '#2a1e14'] : ['#4a6a88', '#2c3e52'];
  const c = new IsoCanvas(0);
  c.quad(at(from), along, side, (u, v) => {
    if (u === 0 || u === 11 || v === 0 || v === V - 1) return lit(BEAM[1], light);
    // Glass with a bright streak; when open, the dark room under it.
    const streak = look === '' && (u + v) % 7 === 2;
    return lit(hex(streak ? '#8fc0de' : glass[v < V / 2 ? 0 : 1]), look === '_lit' ? 1 : light);
  });
  if (look === '_peek') {
    // Her head out of the open skylight, upright, from the middle of the opening up: eyes, bows and pigtails show.
    const mid = at(from + length / 2);
    const rows = 7;
    c.quad([xc - 7, mid[1], mid[2] + rows + 1], [14, 0, 0], [0, 0, -rows], (u, v) => {
      const ch = GIRL_HEAD[v]?.[u];
      const col = ch ? GIRL[ch] : undefined;
      return col ? lit(col, SOUTH) : null;
    });
  }
  return c.sprite(name, [0, 0, 0]);
}

const one = { wallH: 24, rise: 24, boxes: 0.6 } as const;
const two = { wallH: 38, split: 20, rise: 26, boxes: 0.8 } as const;
const low = { wallH: 18, rise: 17, boxes: 0.5 } as const;
/** Every house the village builds, by sprite name (in this order: each one's seed follows from it). */
const HOUSE_STYLES: Record<string, HouseStyle> = {
  house_0: HOME_STYLE,
  // A thatched cottage with a hipped roof and a dormer.
  house_1: { ...one, wallH: 20, rise: 26, tiles: 4, depth: 3, doorCell: 1, lower: 'timber', plaster: PLASTER_OCHRE, roof: ROOF_THATCH, roofKind: 'thatch', hip: true, dormer: true, door: DOOR_GREEN, shutters: null, chimney: null, boxes: 0.4 },
  // Stone under slate.
  house_2: { ...one, tiles: 4, depth: 3, doorCell: 1, lower: 'stone', plaster: WALL_CREAM, roof: ROOF_SLATE, roofKind: 'slate', door: DOOR_BLUE, shutters: SHUTTER_BLUE, chimney: 0.85, boxes: 0.4 },
  // Two storeys: stone below, timber above, a porch and a lantern.
  house_3: { ...two, tiles: 5, depth: 3, doorCell: 2, lower: 'stone', upper: 'timber', plaster: WALL_CREAM, roof: ROOF_BROWN, roofKind: 'tile', door: DOOR_GREEN, shutters: SHUTTER_RED, chimney: 0.1, porch: true, lantern: true },
  // A wooden house with a woodshed against its east end.
  house_4: { ...one, rise: 22, tiles: 5, depth: 3, doorCell: 1, lower: 'plank', plaster: WALL_CREAM, roof: ROOF_SHINGLE, roofKind: 'shingle', door: DOOR_BROWN, shutters: SHUTTER_GREEN, chimney: 0.25, annex: { tiles: 1, open: true }, boxes: 0.4 },
  // Narrow and tall: plaster below, timber above.
  house_5: { ...two, rise: 24, tiles: 3, depth: 3, doorCell: 1, lower: 'plaster', upper: 'timber', plaster: WALL_ROSE, roof: ROOF_RED, roofKind: 'tile', door: DOOR_BLUE, shutters: SHUTTER_GREEN, chimney: 0.7, lantern: true },
  // The big house: two storeys of timber under a hipped roof.
  house_6: { ...two, rise: 28, tiles: 5, depth: 4, doorCell: 2, lower: 'timber', upper: 'timber', plaster: WALL_CREAM, roof: ROOF_RED, roofKind: 'tile', hip: true, door: DOOR_BROWN, shutters: SHUTTER_GREEN, chimney: 0.75, porch: true, lantern: true },
  // Small cottages.
  cottage_0: { ...low, tiles: 3, depth: 2, doorCell: 1, lower: 'plank', plaster: WALL_CREAM, roof: ROOF_SHINGLE, roofKind: 'shingle', door: DOOR_GREEN, shutters: null, chimney: 0.85 },
  cottage_1: { ...low, tiles: 3, depth: 2, doorCell: 1, lower: 'stone', plaster: WALL_CREAM, roof: ROOF_THATCH, roofKind: 'thatch', door: DOOR_BROWN, shutters: SHUTTER_RED, chimney: 0.1 },
  cottage_2: { ...low, wallH: 20, tiles: 3, depth: 2, doorCell: 1, lower: 'clapboard', plaster: WALL_CREAM, roof: ROOF_RED, roofKind: 'tile', door: DOOR_BLUE, shutters: SHUTTER_BLUE, chimney: null, boxes: 0.8 },
  // A workshop open at the front, goods inside.
  workshop: { ...one, rise: 22, tiles: 4, depth: 3, doorCell: 1, lower: 'clapboard', plaster: WALL_CREAM, roof: ROOF_SHINGLE, roofKind: 'shingle', door: DOOR_BROWN, shutters: SHUTTER_GREEN, chimney: null, workshop: true, boxes: 0 },
};

/** All isometric models. Names are the contract with the game (see vegetation.ts and village.ts). */
export function makeIso(): Sprite[] {
  const masks = Array.from({ length: 16 }, (_, m) => m);
  return [
    ...Object.entries(HOUSE_STYLES).flatMap(([name, st], i) => facings(name, 2000 + i, st)),
    ...Array.from({ length: PAINT_LETTERS }, (_, k) => roofPaint(`roof_paint_${k + 1}`, HOME_STYLE, k + 1)),
    ...Object.entries(HOUSE_STYLES).flatMap(([name, st]) => SKYLIGHTS.map((look) => skylight(`skylight_${name}${look}`, st, look))),
    shed('shed', 3300),
    coop('coop'),
    stall('stall_0', 2200, hex('#f2cf4a')),
    stall('stall_1', 2201, hex('#d8574a')),
    lemonadeStand('lemonade_stand'),
    bigStand('stand_big'),
    storageCrate('storage_crate'),
    crate('crate'),
    bench('bench'),
    planter('planter', 3500, [hex('#e8506a'), hex('#f2d24a'), hex('#f6f0e0')]),
    planter('planter_purple', 3501, [hex('#9a6ad8'), hex('#ec7aa0'), hex('#f6f0e0')]),
    planter('flowerbed_0', 3502, [hex('#e8506a'), hex('#f2d24a'), hex('#f6f0e0'), hex('#ec7aa0')], 14, 12, 2, 'stone', 16),
    planter('flowerbed_1', 3503, [hex('#9a6ad8'), hex('#f2d24a'), hex('#e8803a')], 12, 12, 3, 'wood', 14),
    crateStack('crate_stack'),
    noticeboard('noticeboard', 3600),
    bunting('bunting_x', false),
    bunting('bunting_y', true),
    ...masks.map(fence),
    ...masks.map(wall),
    ...masks.map(hedge),
  ];
}
