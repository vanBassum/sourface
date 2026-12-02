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
import { type FaceShader, IsoCanvas, type V3, groundRect, lit } from './iso.ts';
import type { Sprite } from './sprites.ts';
import { STONE } from './sprites.ts';

const T = 16;

const ROOF_RED = ramp('#4a1f1c', '#6e2c24', '#933c2c', '#b8523a', '#d2704a', '#e6936a');
const ROOF_BLUE = ramp('#1e2a3c', '#2c3f58', '#3d5878', '#537598', '#7096b4', '#98b8cc');
const ROOF_THATCH = ramp('#4a3a1c', '#6e5828', '#927a38', '#b69a4c', '#d2b864', '#e8d488');
const ROOF_BROWN = ramp('#2c1c14', '#47301f', '#65462c', '#84603c', '#a37c50', '#bf9a6a');
const ROOF_GREEN = ramp('#1c3228', '#2a4a38', '#3c664a', '#54835e', '#74a078', '#9cbc98');
const WALL_CREAM = ramp('#8c7c62', '#b8a684', '#e2d4b0', '#f4ead0');
const WALL_STONE = ramp('#5b5b61', '#7c7a7b', '#a19d98', '#c4bfb6');
const WALL_WOOD = ramp('#4a3020', '#6a4830', '#8c6644', '#a88458');
const WALL_ROSE = ramp('#8a5c50', '#b88474', '#e0b09c', '#f2d0c0');
const BEAM = ramp('#2a1a12', '#4a2f1e', '#6a462c');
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
const SOUTH = 1;
const EAST = 0.76;
const TOP = 1.08;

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
  c.box(p, w, d, h, { top: under(top, TOP), south: under(side, SOUTH), east: under(side, EAST) });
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

type RoofKind = 'tile' | 'thatch';
type WallKind = 'plaster' | 'stone' | 'wood';

interface HouseStyle {
  /** Footprint width in tiles. */
  tiles: number;
  /** Tile column (0-based, from the west) the door is in. */
  doorCell: number;
  roof: Ramp;
  roofKind: RoofKind;
  wall: Ramp;
  wallKind: WallKind;
  door: Ramp;
  chimney: boolean;
}

/** Footprint depth of a house in tiles (must match village.ts). */
const HOUSE_DEPTH = 3;
const WALL_H = 26;
const RIDGE_H = 22;

/** Wall texture at face pixel (u, v), v down from the top of a wall `h` high. */
function wallTexture(st: HouseStyle, u: number, v: number, h: number, rng: Rng): RGBA {
  if (v >= h - 4) return brick(FOUNDATION, u, v, rng);
  let c: RGBA;
  if (st.wallKind === 'stone') c = brick(st.wall, u, v, rng);
  else if (st.wallKind === 'wood') c = v % 4 === 3 ? st.wall[1] : st.wall[rng.next() < 0.12 ? 3 : 2];
  else c = st.wall[rng.next() < 0.05 ? 3 : 2];
  // Shade under the eaves.
  if (v < 1) return st.wall[0];
  if (v < 3) return st.wall[1];
  return c;
}

/** A window 8 pixels square with its top-left at (x0, y0) in face pixels; null outside it. */
function windowAt(u: number, v: number, x0: number, y0: number, st: HouseStyle, box: boolean): RGBA | null {
  const du = u - x0;
  const dv = v - y0;
  if (du >= -1 && du <= 8 && dv >= -1 && dv <= 8) {
    if (du < 0 || du > 7 || dv < 0 || dv > 7) return BEAM[0];
    if (du === 3 || du === 4 || dv === 3 || dv === 4) return BEAM[2];
    if (du + dv < 4) return hex('#cfe8f4');
    if (du + dv < 7) return hex('#8fc0de');
    return hex(dv > 5 ? '#4a7ea6' : '#6aa2c8');
  }
  if (dv === 9 && du >= -2 && du <= 9) return st.wall[3];
  if (box && dv >= 10 && dv <= 11 && du >= -1 && du <= 8) return dv === 10 && du % 2 === 0 ? hex('#e8506a') : dv === 10 ? hex('#4f8f38') : BEAM[1];
  return null;
}

function house(name: string, seed: number, st: HouseStyle): Sprite {
  const rng = new Rng(seed);
  const c = new IsoCanvas();
  const W = st.tiles * T;
  const D = HOUSE_DEPTH * T;
  const x0 = -W / 2;
  const x1 = W / 2;
  const boxes = Array.from({ length: st.tiles + 1 }, () => rng.next() < 0.6);

  // Front wall: door and windows.
  const doorX = st.doorCell * T + 3;
  const doorTop = WALL_H - 17;
  c.quad([x0, 0, WALL_H], [W, 0, 0], [0, 0, -WALL_H], (u, v) => {
    const du = u - doorX;
    if (du >= -1 && du <= 10 && v >= doorTop - 1) {
      if (du < 0 || du > 9 || v === doorTop - 1) return BEAM[0];
      if (v === WALL_H - 1) return STONE[4];
      if (du === 7 && v === WALL_H - 8) return hex('#f0d060');
      if (du === 7 && v === WALL_H - 7) return hex('#a88028');
      if (du % 3 === 2) return st.door[1];
      return st.door[v < doorTop + 2 ? 3 : 2];
    }
    const cell = Math.floor(u / T);
    if (cell !== st.doorCell) {
      const win = windowAt(u, v, cell * T + 4, 7, st, boxes[cell]);
      if (win) return win;
    }
    if (st.wallKind === 'plaster' && v < WALL_H - 4) {
      if (u < 2 || u >= W - 2) return BEAM[u === 0 || u === W - 1 ? 0 : 1];
      if (v === WALL_H - 6 || v === WALL_H - 5 || v === 3 || v === 4) return BEAM[v === 3 || v === WALL_H - 6 ? 2 : 1];
    }
    return wallTexture(st, u, v, WALL_H, rng);
  });

  // East wall with one window, and the gable above it.
  c.quad([x1, -D, WALL_H], [0, D, 0], [0, 0, -WALL_H], (u, v) => {
    const win = windowAt(u, v, D / 2 - 4, 7, st, boxes[st.tiles]);
    if (win) return lit(win, EAST);
    if (st.wallKind === 'plaster' && v < WALL_H - 4 && (u < 2 || u >= D - 2)) return lit(BEAM[1], EAST);
    return lit(wallTexture(st, u, v, WALL_H, rng), EAST);
  });
  c.quad([x1, -D, WALL_H], [0, D, 0], [0, D / 2, RIDGE_H], (_u, _v, _U, _V, p) => {
    const z = Math.floor(p[2] - WALL_H);
    let col: RGBA;
    if (st.wallKind === 'stone') col = brick(st.wall, Math.floor(p[1]), z, rng);
    else if (st.wallKind === 'wood') col = z % 4 === 3 ? st.wall[1] : st.wall[2];
    else col = Math.abs(p[1] + D / 2) < 1 ? BEAM[1] : st.wall[rng.next() < 0.05 ? 3 : 2];
    return lit(col, EAST * 0.94);
  }, true);

  // Roof: two slopes with the ridge along the house, overhanging all round.
  const ox = 2;
  const oy = 4;
  const eaveZ = WALL_H - 3;
  const roofTex = (light: number): FaceShader => (u, v, _U, V) => {
    // v runs from the eave up to the ridge; shade from the ridge down like the front-on art did.
    const row = V - 1 - v;
    const t = row / (V - 1);
    const band = Math.floor(row / 4);
    let l = 0.82 - t * 0.38;
    if (st.roofKind === 'tile') {
      if (row % 4 === 3) l -= 0.3;
      else if (row % 4 === 0) l += 0.1;
      if ((u + band * 3) % 6 === 0) l -= 0.18;
    } else {
      if ((u * 7 + band * 3) % 5 === 0) l -= 0.2;
      if (row % 7 === 6) l -= 0.15;
    }
    if (row < 2) l = row === 0 ? 0.95 : 0.5;
    if (v === 0) l = 0.08;
    return lit(shadeRamp(st.roof, l, u, row, 0.6, (rng.next() - 0.5) * 0.5), light);
  };
  c.quad([x0 - ox, oy, eaveZ], [W + 2 * ox, 0, 0], [0, -(D / 2 + oy), RIDGE_H + 3], roofTex(1));
  c.quad([x0 - ox, -D - oy, eaveZ], [W + 2 * ox, 0, 0], [0, D / 2 + oy, RIDGE_H + 3], roofTex(0.72));
  // Fascia along the front eave and the barge boards on the east gable.
  c.quad([x0 - ox, oy, eaveZ], [W + 2 * ox, 0, 0], [0, 0, -2], BEAM[1]);
  c.quad([x1 + ox, oy, eaveZ], [0, -(D / 2 + oy), RIDGE_H + 3], [0, 0, -2], lit(BEAM[2], EAST));
  c.quad([x1 + ox, -D / 2, eaveZ + RIDGE_H + 3], [0, -(D / 2 + oy), -(RIDGE_H + 3)], [0, 0, -2], lit(BEAM[2], EAST));

  if (st.chimney) {
    const cx = Math.round(W * 0.18);
    const brickTex: FaceShader = (u, v) => brick(FOUNDATION, u, v, rng);
    box(c, [cx, -D / 2 - 9, WALL_H + 6], 6, 6, RIDGE_H + 2, brickTex, STONE[1]);
    box(c, [cx - 1, -D / 2 - 10, WALL_H + RIDGE_H + 8], 8, 8, 2, STONE[3], STONE[5]);
  }
  return finish(c, name, [0, 0, 0], [groundRect(x0 - 1, -D, x1 + 5, 3)]);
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
  return finish(c, name, [0, 0, 0], [groundRect(-W / 2, -D, W / 2 + 4, 2)]);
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
  return finish(c, name, [0, 0, 0], [groundRect(-W / 2, -D, W / 2 + 3, 1)]);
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

/**
 * The player's stand: a counter 28 wide and 10 deep whose top is 12 pixels up (where the game puts the stock),
 * with a banner on the front.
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
  return finish(c, name, [0, 0, 0], [groundRect(-W / 2, -D, W / 2 + 3, 2)]);
}

/** The big stand: a counter 40 wide and 12 deep (top 14 up) under a striped awning on two back posts. */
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
  return finish(c, name, [0, 0, 0], [groundRect(-W / 2, -D, W / 2 + 4, 3)]);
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
  return finish(c, name, [0, 0, 0], [groundRect(-W / 2, -D, W / 2 + 4, 2)]);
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
  return finish(c, name, [0, 0, 0], [groundRect(-W / 2, -D, W / 2 + 2, 2)]);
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
  return finish(c, name, [0, -S / 2, 0], [groundRect(-S / 2, -S, S / 2 + 2, 1)]);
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

/** A long planter box with flowers. */
function planter(name: string, seed: number, petals: RGBA[]): Sprite {
  const rng = new Rng(seed);
  const c = new IsoCanvas();
  const W = 14;
  const D = 6;
  const H = 5;
  box(c, [-W / 2, -D, 0], W, D, H, (u, v) => (v === 0 ? WALL_WOOD[3] : u % 5 === 4 ? WALL_WOOD[1] : WALL_WOOD[2]), hex('#5a3c26'));
  for (let i = 0; i < 9; i++) {
    const x = -W / 2 + 1 + rng.int(0, W - 3);
    const y = -D + 1 + rng.int(0, D - 3);
    const h = 1 + rng.int(0, 2);
    box(c, [x, y, H], 1, 1, h, hex('#3a7a30'), hex('#5aa03c'));
    box(c, [x, y, H + h], 2, 2, 1, petals[rng.int(0, petals.length - 1)]);
  }
  return finish(c, name, [0, -D / 2, 0]);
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

/** All isometric models. Names are the contract with the game (see vegetation.ts and village.ts). */
export function makeIso(): Sprite[] {
  const base = { roofKind: 'tile', wallKind: 'plaster', door: DOOR_BROWN, chimney: true } as const;
  const masks = Array.from({ length: 16 }, (_, m) => m);
  return [
    house('house_0', 2000, { ...base, tiles: 4, doorCell: 1, roof: ROOF_RED, wall: WALL_CREAM }),
    house('house_1', 2001, { ...base, tiles: 4, doorCell: 1, roof: ROOF_THATCH, roofKind: 'thatch', wall: WALL_CREAM, door: DOOR_GREEN, chimney: false }),
    house('house_2', 2002, { ...base, tiles: 4, doorCell: 1, roof: ROOF_BLUE, wall: WALL_STONE, wallKind: 'stone', door: DOOR_BLUE }),
    house('house_3', 2003, { ...base, tiles: 5, doorCell: 2, roof: ROOF_BROWN, wall: WALL_WOOD, wallKind: 'wood', door: DOOR_GREEN }),
    house('house_4', 2004, { ...base, tiles: 5, doorCell: 2, roof: ROOF_RED, wall: WALL_CREAM, door: DOOR_BLUE }),
    house('house_5', 2005, { ...base, tiles: 4, doorCell: 1, roof: ROOF_GREEN, wall: WALL_ROSE, chimney: false }),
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
    ...masks.map(fence),
    ...masks.map(wall),
    ...masks.map(hedge),
  ];
}
