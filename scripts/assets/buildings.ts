/**
 * Procedural pixel-art sprites for the village: houses, a well, market stalls and small props.
 * Houses are drawn front-on (door facing south) and are exactly as wide as their footprint in tiles.
 */
import { Rng } from '../../src/engine/math/Rng.ts';
import { type RGBA, type Ramp, Img, clamp, hex, outlineLayer, ramp, shadeRamp, shadow } from './raster.ts';
import { type Sprite, BARK, LEAF_OAK, STONE, broadleaf } from './sprites.ts';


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
const IRON = ramp('#1c1e24', '#2e3038', '#4a4e58', '#6c727e');
const FOUNDATION: Ramp = STONE.slice(1);

type RoofKind = 'tile' | 'thatch';
type WallKind = 'plaster' | 'stone' | 'wood';

interface HouseStyle {
  /** Footprint width in tiles. */
  tiles: number;
  /** Tile column (0-based) the door is centred on. */
  doorCell: number;
  roof: Ramp;
  roofKind: RoofKind;
  wall: Ramp;
  wallKind: WallKind;
  door: Ramp;
  chimney: boolean;
}

/** Offset brick/stone pattern. */
function brick(r: Ramp, x: number, y: number, rng: Rng): RGBA {
  const row = Math.floor(y / 3);
  if (y % 3 === 2 || (x + (row % 2) * 3) % 6 === 5) return r[1];
  return r[rng.next() < 0.25 ? 3 : 2];
}

function rect(img: Img, x0: number, y0: number, x1: number, y1: number, c: RGBA | ((x: number, y: number) => RGBA)): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) img.set(x, y, typeof c === 'function' ? c(x, y) : c);
}

function house(name: string, seed: number, st: HouseStyle): Sprite {
  const rng = new Rng(seed);
  const w = st.tiles * T;
  const top = 7;
  const roofH = 30;
  const wallH = 26;
  const wallTop = top + roofH;
  const base = wallTop + wallH; // first row below the wall
  const h = base + 3;
  const wallL = 2;
  const wallR = w - 3;
  const L = new Img(w, h);

  // --- wall ---
  for (let y = wallTop; y < base; y++) {
    for (let x = wallL; x <= wallR; x++) {
      const t = y - wallTop;
      let c: RGBA;
      if (y >= base - 4) c = brick(FOUNDATION, x, y, rng);
      else if (st.wallKind === 'stone') c = brick(st.wall, x, y, rng);
      else if (st.wallKind === 'wood') c = t % 4 === 3 ? st.wall[1] : st.wall[rng.next() < 0.12 ? 3 : 2];
      else c = st.wall[rng.next() < 0.05 ? 3 : 2];
      if (t < 1) c = st.wall[0];
      else if (t < 3 && y < base - 4) c = st.wall[1];
      L.set(x, y, c);
    }
  }
  if (st.wallKind === 'plaster') {
    // Half-timber frame.
    rect(L, wallL, wallTop + 1, wallL + 1, base - 5, (x) => BEAM[x === wallL ? 2 : 1]);
    rect(L, wallR - 1, wallTop + 1, wallR, base - 5, (x) => BEAM[x === wallR ? 0 : 1]);
    rect(L, wallL, base - 6, wallR, base - 5, (_x, y) => BEAM[y === base - 6 ? 2 : 1]);
    rect(L, wallL, wallTop + 3, wallR, wallTop + 4, (_x, y) => BEAM[y === wallTop + 3 ? 1 : 0]);
  }

  // --- door ---
  const doorX = st.doorCell * T + 3;
  const doorTop = base - 17;
  rect(L, doorX - 1, doorTop - 1, doorX + 10, base - 1, BEAM[0]);
  rect(L, doorX, doorTop, doorX + 9, base - 1, (x, y) => {
    const k = x - doorX;
    if (k % 3 === 2) return st.door[1];
    return st.door[y < doorTop + 2 ? 3 : 2];
  });
  L.set(doorX, doorTop, BEAM[0]);
  L.set(doorX + 9, doorTop, BEAM[0]);
  L.set(doorX + 7, base - 8, hex('#f0d060'));
  L.set(doorX + 7, base - 7, hex('#a88028'));
  rect(L, doorX - 1, base - 1, doorX + 10, base - 1, STONE[4]);

  // --- windows ---
  for (let cell = 0; cell < st.tiles; cell++) {
    if (cell === st.doorCell) continue;
    const x0 = cell * T + 4;
    const y0 = wallTop + 7;
    rect(L, x0 - 1, y0 - 1, x0 + 8, y0 + 8, BEAM[0]);
    rect(L, x0, y0, x0 + 7, y0 + 7, (x, y) => {
      const u = x - x0;
      const v = y - y0;
      if (u + v < 4) return hex('#cfe8f4');
      if (u + v < 7) return hex('#8fc0de');
      return hex(v > 5 ? '#4a7ea6' : '#6aa2c8');
    });
    rect(L, x0 + 3, y0, x0 + 4, y0 + 7, BEAM[2]);
    rect(L, x0, y0 + 3, x0 + 7, y0 + 4, BEAM[2]);
    rect(L, x0 - 2, y0 + 9, x0 + 9, y0 + 9, st.wall[3]);
    if (rng.next() < 0.6) {
      // Flower box.
      rect(L, x0 - 1, y0 + 10, x0 + 8, y0 + 11, BEAM[1]);
      const petal = hex(rng.next() < 0.5 ? '#e8506a' : '#f2d24a');
      for (let x = x0 - 1; x <= x0 + 8; x++) L.set(x, y0 + 9, x % 2 === 0 ? petal : hex('#4f8f38'));
    }
  }

  // --- roof ---
  for (let y = top; y < wallTop; y++) {
    const row = y - top;
    const t = row / (roofH - 1);
    const inset = Math.round(4 * (1 - t));
    const band = Math.floor(row / 4);
    for (let x = inset; x < w - inset; x++) {
      let l = 0.82 - t * 0.42;
      if (st.roofKind === 'tile') {
        if (row % 4 === 3) l -= 0.3;
        else if (row % 4 === 0) l += 0.1;
        if ((x + band * 3) % 6 === 0) l -= 0.18;
      } else {
        if ((x * 7 + band * 3) % 5 === 0) l -= 0.2;
        if (row % 7 === 6) l -= 0.15;
      }
      if (row < 2) l = row === 0 ? 0.95 : 0.45;
      if (row === roofH - 1) l = 0.05;
      else if (row === roofH - 2) l -= 0.2;
      L.set(x, y, shadeRamp(st.roof, l, x, y, 0.6, (rng.next() - 0.5) * 0.5));
    }
  }

  // --- chimney ---
  if (st.chimney) {
    const cx0 = Math.round(w * 0.68);
    rect(L, cx0, top - 5, cx0 + 6, top + 7, (x, y) => (x === cx0 + 6 ? STONE[1] : brick(FOUNDATION, x, y, rng)));
    rect(L, cx0 - 1, top - 6, cx0 + 7, top - 5, (_x, y) => STONE[y === top - 6 ? 5 : 3]);
  }

  outlineLayer(L, OUTLINE);
  const img = new Img(w, h);
  shadow(img, w / 2 + 1, base, w / 2 - 1, 3, 70);
  img.draw(L);
  return { name, img, ax: w / 2, ay: base };
}

function finish(name: string, layer: Img, base: number, shadowRx: number): Sprite {
  outlineLayer(layer, OUTLINE);
  const img = new Img(layer.w, layer.h);
  shadow(img, layer.w / 2, base - 0.5, shadowRx, Math.max(1.5, shadowRx * 0.3), 70);
  img.draw(layer);
  return { name, img, ax: Math.floor(layer.w / 2), ay: base };
}

function well(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const L = new Img(22, 27);
  // Little roof.
  for (let y = 0; y <= 6; y++) {
    const half = 4 + y;
    for (let x = 11 - half; x < 11 + half; x++) L.set(x, y, shadeRamp(ROOF_BROWN, 0.8 - y * 0.08 - (y % 2) * 0.12, x, y, 0.5));
  }
  rect(L, 4, 7, 5, 15, (x) => BARK[x === 4 ? 3 : 1]);
  rect(L, 16, 7, 17, 15, (x) => BARK[x === 16 ? 3 : 1]);
  // Rope and bucket.
  rect(L, 11, 7, 11, 10, hex('#cdbb8a'));
  rect(L, 10, 11, 12, 13, (x) => BARK[x === 10 ? 4 : 2]);
  // Stone ring.
  rect(L, 3, 16, 18, 24, (x, y) => brick(FOUNDATION, x, y, rng));
  rect(L, 2, 14, 19, 15, (_x, y) => STONE[y === 14 ? 5 : 4]);
  return finish(name, L, 25, 10);
}

function stall(name: string, seed: number, stripe: RGBA): Sprite {
  const rng = new Rng(seed);
  const L = new Img(32, 31);
  const white = hex('#f6f0e0');
  // Posts.
  rect(L, 3, 10, 4, 28, (x) => BARK[x === 3 ? 3 : 1]);
  rect(L, 27, 10, 28, 28, (x) => BARK[x === 27 ? 3 : 1]);
  // Counter.
  rect(L, 2, 19, 29, 28, (x, y) => (x % 5 === 4 ? WALL_WOOD[1] : WALL_WOOD[y > 26 ? 1 : 2]));
  rect(L, 1, 17, 30, 18, (_x, y) => WALL_WOOD[y === 17 ? 3 : 2]);
  // Goods: a pitcher and some fruit.
  rect(L, 7, 13, 9, 16, (x) => hex(x === 7 ? '#e8f4f8' : '#a8d0e0'));
  rect(L, 7, 15, 9, 16, hex('#f4dc4a'));
  for (let i = 0; i < 4; i++) {
    const x = 13 + i * 4 + rng.int(0, 2);
    rect(L, x, 15, x + 1, 16, (_x, y) => hex(y === 15 ? '#f4dc4a' : '#c8a82c'));
  }
  // Striped awning with a scalloped edge.
  for (let y = 1; y <= 10; y++) {
    const inset = y < 3 ? 3 - y : 0;
    for (let x = inset; x < 32 - inset; x++) {
      const on = Math.floor(x / 4) % 2 === 0;
      if (y === 10 && x % 4 === 3) continue;
      const c = on ? stripe : white;
      const dark = y >= 8 ? 0.82 : y === 1 ? 1.08 : 1;
      L.set(x, y, [clamp(c[0] * dark, 0, 255), clamp(c[1] * dark, 0, 255), clamp(c[2] * dark, 0, 255), 255]);
    }
  }
  return finish(name, L, 29, 14);
}

function lamp(name: string): Sprite {
  const L = new Img(8, 25);
  rect(L, 3, 7, 4, 22, (x) => IRON[x === 3 ? 2 : 1]);
  rect(L, 2, 21, 5, 22, IRON[1]);
  rect(L, 1, 0, 6, 0, IRON[2]);
  rect(L, 2, 1, 5, 6, IRON[1]);
  rect(L, 3, 2, 4, 5, (_x, y) => hex(y < 4 ? '#fff4b0' : '#f2c84a'));
  return finish(name, L, 23, 3);
}

function barrel(name: string): Sprite {
  const L = new Img(12, 15);
  rect(L, 1, 2, 10, 13, (x, y) => {
    if (y === 5 || y === 11) return IRON[x < 4 ? 3 : 2];
    const l = 1 - Math.abs(x - 4) / 7;
    return WALL_WOOD[clamp(Math.round(l * 3), 0, 3)];
  });
  rect(L, 2, 1, 9, 2, WALL_WOOD[3]);
  rect(L, 3, 2, 8, 2, WALL_WOOD[1]);
  return finish(name, L, 14, 5);
}

function crate(name: string): Sprite {
  const L = new Img(12, 13);
  rect(L, 1, 2, 10, 11, (x, y) => {
    if (x === 1 || x === 10 || y === 2 || y === 11) return WALL_WOOD[1];
    if (x - 1 === y - 2 || x - 1 === y - 3) return WALL_WOOD[1];
    return WALL_WOOD[y % 3 === 0 ? 2 : 3];
  });
  return finish(name, L, 12, 5);
}

function bench(name: string): Sprite {
  const L = new Img(20, 13);
  rect(L, 2, 2, 17, 4, (_x, y) => WALL_WOOD[y === 2 ? 3 : 2]);
  rect(L, 3, 5, 4, 6, WALL_WOOD[1]);
  rect(L, 15, 5, 16, 6, WALL_WOOD[1]);
  rect(L, 1, 7, 18, 8, (_x, y) => WALL_WOOD[y === 7 ? 3 : 2]);
  rect(L, 3, 9, 4, 11, WALL_WOOD[0]);
  rect(L, 15, 9, 16, 11, WALL_WOOD[0]);
  return finish(name, L, 12, 8);
}

function crop(name: string, seed: number, stage: number, fruit: RGBA | null): Sprite {
  const rng = new Rng(seed);
  const L = new Img(14, 11);
  const leaf = ramp('#24502a', '#3a7a30', '#5aa03c', '#86c452');
  for (let i = 0; i < 3; i++) {
    const cx = 2 + i * 4 + rng.int(0, 2);
    if (stage === 0) {
      // Seedling: a couple of bright leaves.
      rect(L, cx, 8, cx + 1, 9, (x, y) => leaf[y === 8 ? 3 : x === cx ? 2 : 1]);
      L.set(cx - 1, 8, leaf[2]);
      continue;
    }
    // Leafy clump, lit from the top left.
    const hgt = 4 + rng.int(0, 2);
    for (let k = 0; k < hgt; k++) {
      const half = k === 0 || k === hgt - 1 ? 1 : 2;
      for (let x = cx - half; x < cx + half; x++) L.set(x, 9 - k, leaf[k >= hgt - 2 ? (x < cx ? 3 : 2) : x < cx ? 2 : 1]);
    }
    if (fruit) {
      L.set(cx - 1, 8, fruit);
      L.set(cx, 7, fruit);
    }
  }
  const img = new Img(L.w, L.h);
  img.draw(L);
  return { name, img, ax: 7, ay: 10 };
}

/** An oak-shaped tree with lemons in it. */
function lemonTree(name: string, seed: number): Sprite {
  const s = broadleaf(name, seed, LEAF_OAK, 0.9);
  const rng = new Rng(seed + 7);
  const { img } = s;
  let placed = 0;
  for (let i = 0; i < 200 && placed < 9; i++) {
    const x = rng.int(3, img.w - 4);
    const y = rng.int(3, Math.floor(img.h * 0.6));
    const c = img.get(x, y);
    const c2 = img.get(x + 1, y + 1);
    // Only on solid leaf pixels (green dominates), not on the outline.
    if (c[3] < 255 || c2[3] < 255 || c[1] <= c[0] + 20 || c[1] < 90) continue;
    img.set(x, y, hex('#fbee7a'));
    img.set(x + 1, y, hex('#f4dc4a'));
    img.set(x, y + 1, hex('#f4dc4a'));
    img.set(x + 1, y + 1, hex('#c8a82c'));
    placed++;
  }
  return s;
}

/** The player's lemonade stand: a table with a banner on the front. The table top sits 12px above the base. */
function lemonadeStand(name: string): Sprite {
  const L = new Img(28, 16);
  const cream = hex('#f6f0e0');
  rect(L, 1, 4, 26, 13, (x, y) => (x % 5 === 4 ? WALL_WOOD[1] : WALL_WOOD[y > 11 ? 1 : 2]));
  rect(L, 0, 2, 27, 3, (_x, y) => WALL_WOOD[y === 2 ? 3 : 2]);
  // Banner with a lemon between two lines of "writing".
  rect(L, 4, 5, 23, 11, (x, y) => (x === 4 || x === 23 || y === 5 || y === 11 ? hex('#b8862c') : cream));
  for (let y = 6; y <= 10; y++) {
    for (let x = 10; x <= 17; x++) {
      const d = Math.hypot((x + 0.5 - 14) / 3.4, (y + 0.5 - 8.5) / 2.3);
      if (d <= 1) L.set(x, y, hex(d > 0.7 && x + y > 23 ? '#c8a82c' : x + y < 20 ? '#fbee7a' : '#f4dc4a'));
    }
  }
  for (const [x0, x1, y] of [[6, 8, 7], [6, 7, 9], [19, 21, 7], [20, 21, 9]]) rect(L, x0, y, x1, y, hex('#b8862c'));
  return finish(name, L, 14, 13);
}

/** The bigger stand: a long counter under a striped awning. The counter top sits 14px above the base. */
function bigStand(name: string): Sprite {
  const L = new Img(42, 34);
  const cream = hex('#f6f0e0');
  const yellow = hex('#f2cf4a');
  // Posts.
  rect(L, 2, 8, 3, 18, (x) => BARK[x === 2 ? 3 : 1]);
  rect(L, 38, 8, 39, 18, (x) => BARK[x === 38 ? 3 : 1]);
  // Counter with a banner.
  rect(L, 1, 20, 40, 31, (x, y) => (x % 6 === 5 ? WALL_WOOD[1] : WALL_WOOD[y > 29 ? 1 : 2]));
  rect(L, 0, 18, 41, 19, (_x, y) => WALL_WOOD[y === 18 ? 3 : 2]);
  rect(L, 7, 21, 34, 29, (x, y) => (x === 7 || x === 34 || y === 21 || y === 29 ? hex('#b8862c') : cream));
  for (const cx of [14, 27]) {
    for (let y = 22; y <= 28; y++) {
      for (let x = cx - 4; x <= cx + 4; x++) {
        const d = Math.hypot((x + 0.5 - cx - 0.5) / 4, (y + 0.5 - 25.5) / 2.8);
        if (d <= 1) L.set(x, y, hex(d > 0.7 && x + y > cx + 26 ? '#c8a82c' : x + y < cx + 22 ? '#fbee7a' : '#f4dc4a'));
      }
    }
  }
  rect(L, 19, 24, 22, 24, hex('#b8862c'));
  rect(L, 19, 26, 21, 26, hex('#b8862c'));
  // Awning.
  for (let y = 0; y <= 8; y++) {
    const inset = y < 2 ? 2 - y : 0;
    for (let x = inset; x < 42 - inset; x++) {
      if (y === 8 && x % 4 === 3) continue;
      const c = Math.floor(x / 4) % 2 === 0 ? yellow : cream;
      const dark = y >= 6 ? 0.84 : y === 0 ? 1.06 : 1;
      L.set(x, y, [clamp(c[0] * dark, 0, 255), clamp(c[1] * dark, 0, 255), clamp(c[2] * dark, 0, 255), 255]);
    }
  }
  return finish(name, L, 32, 19);
}

/** The small well in the back yard: a stone ring under a crank. Dry when it has run empty. */
function yardWell(name: string, seed: number, dry: boolean): Sprite {
  const rng = new Rng(seed);
  const L = new Img(18, 24);
  // Crank frame.
  rect(L, 2, 2, 3, 14, (x) => BARK[x === 2 ? 3 : 1]);
  rect(L, 14, 2, 15, 14, (x) => BARK[x === 14 ? 3 : 1]);
  rect(L, 1, 1, 16, 2, (_x, y) => BARK[y === 1 ? 4 : 2]);
  rect(L, 8, 3, 8, 7, hex('#cdbb8a'));
  rect(L, 7, 8, 9, 10, (x) => IRON[x === 7 ? 3 : 2]);
  // Stone ring with the water (or the dry bottom) showing.
  rect(L, 2, 15, 15, 22, (x, y) => brick(FOUNDATION, x, y, rng));
  rect(L, 1, 12, 16, 14, (_x, y) => STONE[y === 12 ? 5 : 4]);
  rect(L, 3, 13, 14, 13, (x) => hex(dry ? (x % 3 === 0 ? '#5a4632' : '#3e2f22') : x < 7 ? '#8fc8ec' : '#4a8cc8'));
  return finish(name, L, 23, 8);
}

/** The storage crate next to the stand: an open wooden bin; its contents are drawn by the game. */
function storageCrate(name: string): Sprite {
  const L = new Img(24, 16);
  rect(L, 1, 2, 22, 4, WALL_WOOD[0]);
  rect(L, 1, 5, 22, 14, (x, y) => (x === 1 || x === 22 || y === 14 ? WALL_WOOD[1] : y % 3 === 1 ? WALL_WOOD[1] : WALL_WOOD[x % 7 === 3 ? 3 : 2]));
  rect(L, 0, 4, 23, 5, (_x, y) => WALL_WOOD[y === 4 ? 3 : 2]);
  for (const x of [3, 20]) rect(L, x, 6, x, 13, IRON[2]);
  return finish(name, L, 15, 11);
}

/** A young tree, just planted. */
function sapling(name: string): Sprite {
  const L = new Img(12, 18);
  rect(L, 5, 8, 6, 16, (x) => BARK[x === 5 ? 3 : 2]);
  const leaf = LEAF_OAK;
  for (const [cx, cy, r] of [[6, 5, 3.2], [3, 8, 2.2], [9, 8, 2.2]] as const) {
    for (let y = 0; y < 12; y++) {
      for (let x = 0; x < 12; x++) {
        const d = Math.hypot(x + 0.5 - cx, y + 0.5 - cy);
        if (d <= r) L.set(x, y, leaf[d < r * 0.5 && x <= cx ? 5 : d < r * 0.8 ? 4 : 3]);
      }
    }
  }
  return finish(name, L, 17, 4);
}

/** All village sprites. Names are the contract with the game (see vegetation.ts and village.ts). */
export function makeBuildings(): Sprite[] {
  const base = { roofKind: 'tile', wallKind: 'plaster', door: DOOR_BROWN, chimney: true } as const;
  return [
    house('house_0', 2000, { ...base, tiles: 4, doorCell: 1, roof: ROOF_RED, wall: WALL_CREAM }),
    house('house_1', 2001, { ...base, tiles: 4, doorCell: 1, roof: ROOF_THATCH, roofKind: 'thatch', wall: WALL_CREAM, door: DOOR_GREEN, chimney: false }),
    house('house_2', 2002, { ...base, tiles: 4, doorCell: 1, roof: ROOF_BLUE, wall: WALL_STONE, wallKind: 'stone', door: DOOR_BLUE }),
    house('house_3', 2003, { ...base, tiles: 5, doorCell: 2, roof: ROOF_BROWN, wall: WALL_WOOD, wallKind: 'wood', door: DOOR_GREEN }),
    house('house_4', 2004, { ...base, tiles: 5, doorCell: 2, roof: ROOF_RED, wall: WALL_CREAM, door: DOOR_BLUE }),
    house('house_5', 2005, { ...base, tiles: 4, doorCell: 1, roof: ROOF_GREEN, wall: WALL_ROSE, chimney: false }),
    well('well', 2100),
    stall('stall_0', 2200, hex('#f2cf4a')),
    stall('stall_1', 2201, hex('#d8574a')),
    lamp('lamp'),
    barrel('barrel'),
    crate('crate'),
    bench('bench'),
    crop('crop_0', 2300, 0, null),
    crop('crop_1', 2301, 1, null),
    crop('crop_2', 2302, 1, hex('#f08a2c')),
    lemonTree('lemon_tree', 2400),
    // The player's tree: ripe lemons are drawn on top by the game.
    broadleaf('lemon_tree_bare', 2400, LEAF_OAK, 0.9),
    lemonadeStand('lemonade_stand'),
    bigStand('stand_big'),
    yardWell('well_yard', 2500, false),
    yardWell('well_yard_dry', 2500, true),
    storageCrate('storage_crate'),
    sapling('sapling'),
  ];
}
