/**
 * Procedural pixel-art sprites that make a village feel lived in: fences and low walls, fruit and blossom trees,
 * field crops, sheds, coops, market carts, banners, signposts, planters, things on a pond, and farm animals.
 * Fence and wall pieces tile: horizontal pieces overlap their neighbours by their end posts, vertical pieces are
 * a post with the rails running up to the next post, so a row or column of them reads as one fence.
 */
import { Rng } from '../../src/engine/math/Rng.ts';
import { type RGBA, type Ramp, Img, clamp, hex, outlineLayer, ramp, shadeRamp, shadow } from './raster.ts';
import { type Sprite, BARK, LEAF_OAK, STONE, broadleaf } from './sprites.ts';

const WOOD = ramp('#3a2416', '#5c3c24', '#86603a', '#a8804e', '#c8a06a');
const PLANK = ramp('#4a3020', '#6a4830', '#8c6644', '#a88458');
const ROOF = ramp('#2c1c14', '#47301f', '#65462c', '#84603c', '#a37c50', '#bf9a6a');
const ROOF_RED = ramp('#4a1f1c', '#6e2c24', '#933c2c', '#b8523a', '#d2704a');
const STRAW = ramp('#6e5422', '#927430', '#b8963e', '#d8b854', '#efd67a');
const OUTLINE = ramp('#1a1216', '#2e2228');
const IRON = ramp('#1c1e24', '#2e3038', '#4a4e58', '#6c727e');
const LEAF_BLOSSOM = ramp('#5a2a44', '#8a3e62', '#b8587e', '#d87c9c', '#eca2ba', '#f8cadc');
const LEAF_YOUNG = ramp('#1f3d22', '#2e5c2c', '#467e34', '#66a03e', '#8cc052', '#b4dc72');
const GREEN = ramp('#24502a', '#3a7a30', '#5aa03c', '#86c452');
const SHADOW: RGBA = [18, 24, 30, 70];

function rect(img: Img, x0: number, y0: number, x1: number, y1: number, c: RGBA | ((x: number, y: number) => RGBA)): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) img.set(x, y, typeof c === 'function' ? c(x, y) : c);
}

/** Outlined layer over a soft round shadow, anchored at the bottom centre. */
function finish(name: string, layer: Img, base: number, shadowRx: number, outline = true): Sprite {
  if (outline) outlineLayer(layer, OUTLINE);
  const img = new Img(layer.w, layer.h);
  if (shadowRx > 0) shadow(img, layer.w / 2, base - 0.5, shadowRx, Math.max(1.5, shadowRx * 0.3), 70);
  img.draw(layer);
  return { name, img, ax: Math.floor(layer.w / 2), ay: base };
}

// --- fences and walls ---

/**
 * One tile of an east-west fence: a post in the middle of the tile with rails to both tile edges (`both`),
 * to the east edge only (an end piece; mirrored for the west end), or no rails at all (a lone post).
 */
function fence(name: string, rails: 'both' | 'east' | 'none'): Sprite {
  const w = 18;
  const h = 14;
  const base = 12;
  const post = 8;
  const L = new Img(w, h);
  const from = rails === 'both' ? 0 : post;
  if (rails !== 'none') {
    for (const y0 of [base - 9, base - 5]) {
      rect(L, from, y0, w - 1, y0 + 1, (_x, y) => WOOD[y === y0 ? 4 : 2]);
      rect(L, from, y0 + 2, w - 1, y0 + 2, WOOD[0]);
    }
  }
  rect(L, post, base - 11, post + 1, base, (x, y) => (y === base - 11 ? WOOD[4] : WOOD[x === post ? 3 : 1]));
  L.set(post, base, WOOD[0]);
  L.set(post + 1, base, WOOD[0]);
  const img = new Img(w, h);
  for (let x = rails === 'none' ? post : from; x < (rails === 'none' ? post + 3 : w); x++) img.blend(x, base + 1, SHADOW);
  img.draw(L);
  return { name, img, ax: post + 1, ay: base };
}

/** One tile of a north-south fence: a post, with the rails running up (back) to the post of the next tile. */
function fenceSide(name: string): Sprite {
  const w = 5;
  const h = 30;
  const base = 27;
  const L = new Img(w, h);
  // Rails seen end-on from above: a narrow strip from this post up to the next one.
  rect(L, 1, base - 27, 3, base - 6, (x, y) => (y % 16 === (base - 11) % 16 ? WOOD[0] : x === 1 ? WOOD[4] : x === 2 ? WOOD[2] : WOOD[1]));
  rect(L, 1, base - 11, 3, base, (x, y) => (y === base - 11 ? WOOD[4] : x === 1 ? WOOD[3] : x === 2 ? WOOD[2] : WOOD[0]));
  rect(L, 1, base, 3, base, WOOD[0]);
  const img = new Img(w + 1, h);
  for (let y = base - 26; y <= base + 1; y++) img.blend(4, y, SHADOW);
  img.draw(L);
  return { name, img, ax: 2, ay: base };
}

/** Offset stones. */
function stones(x: number, y: number, rng: Rng): RGBA {
  const row = Math.floor(y / 3);
  if (y % 3 === 2 || (x + (row % 2) * 3) % 5 === 4) return STONE[1];
  return STONE[rng.next() < 0.3 ? 4 : 3];
}

/** One tile of a low dry-stone wall running east-west. */
function wall(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const w = 18;
  const h = 12;
  const base = 10;
  const L = new Img(w, h);
  rect(L, 0, base - 5, w - 1, base, (x, y) => stones(x, y, rng));
  rect(L, 0, base - 8, w - 1, base - 6, (x, y) => (y === base - 8 ? STONE[5] : (x * 3 + y) % 7 === 0 ? STONE[3] : STONE[4]));
  for (let x = 0; x < w; x++) {
    L.set(x, base, STONE[0]);
    if (rng.next() < 0.18) L.set(x, base - 8, GREEN[2]);
  }
  const img = new Img(w, h);
  for (let x = 0; x < w; x++) img.blend(x, base + 1, SHADOW);
  img.draw(L);
  return { name, img, ax: 9, ay: base };
}

/** One tile of a low wall running north-south: its top seen from above, the front face at the bottom end. */
function wallSide(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const w = 8;
  const h = 26;
  const base = 23;
  const L = new Img(w, h);
  rect(L, 0, 0, w - 1, base - 3, (x, y) => (x === 0 ? STONE[5] : x === w - 1 ? STONE[1] : (x + Math.floor(y / 4)) % 4 === 0 ? STONE[2] : STONE[rng.next() < 0.3 ? 5 : 4]));
  rect(L, 0, base - 2, w - 1, base, (x, y) => stones(x, y, rng));
  const img = new Img(w + 1, h);
  for (let y = 1; y <= base + 1; y++) img.blend(w, y, SHADOW);
  img.draw(L);
  return { name, img, ax: 4, ay: base };
}

// --- trees ---

/** A broadleaf tree with fruit dotted over its crown. */
function fruitTree(name: string, seed: number, leaves: Ramp, size: number, fruit: [RGBA, RGBA] | null, count = 9): Sprite {
  const s = broadleaf(name, seed, leaves, size);
  if (!fruit) return s;
  const rng = new Rng(seed + 7);
  const { img } = s;
  let placed = 0;
  for (let i = 0; i < 300 && placed < count; i++) {
    const x = rng.int(3, img.w - 4);
    const y = rng.int(3, Math.floor(img.h * 0.62));
    const c = img.get(x, y);
    const c2 = img.get(x + 1, y + 1);
    if (c[3] < 255 || c2[3] < 255 || c[1] <= c[0] + 20 || c[1] < 90) continue;
    img.set(x, y, fruit[0]);
    img.set(x + 1, y, fruit[0]);
    img.set(x, y + 1, fruit[1]);
    img.set(x + 1, y + 1, fruit[1]);
    placed++;
  }
  return s;
}

/** A blossom tree: pink crown with a few petals on the ground. */
function blossomTree(name: string, seed: number): Sprite {
  const s = broadleaf(name, seed, LEAF_BLOSSOM, 1.05);
  const rng = new Rng(seed + 3);
  const { img } = s;
  for (let i = 0; i < 14; i++) {
    const x = rng.int(1, img.w - 1);
    const y = rng.int(img.h - 5, img.h);
    if (img.alpha(x, y) < 200) img.set(x, y, LEAF_BLOSSOM[rng.next() < 0.5 ? 4 : 5]);
  }
  // White highlights in the crown.
  for (let i = 0; i < 12; i++) {
    const x = rng.int(3, img.w - 3);
    const y = rng.int(3, Math.floor(img.h * 0.55));
    const c = img.get(x, y);
    if (c[3] === 255 && c[0] > 180) img.set(x, y, hex('#fff0f4'));
  }
  return s;
}

// --- field crops ---

function wheat(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const L = new Img(16, 14);
  for (let i = 0; i < 9; i++) {
    const x = 1 + Math.round(i * 1.7) + rng.int(0, 2);
    const len = 7 + rng.int(0, 4);
    for (let k = 0; k < len; k++) L.set(x, 12 - k, k >= len - 3 ? STRAW[k === len - 1 ? 4 : 3] : STRAW[k < 2 ? 1 : 2]);
    L.set(x + 1, 12 - len + 1, STRAW[2]);
  }
  const img = new Img(L.w, L.h);
  for (let x = 1; x < 15; x++) img.blend(x, 13, SHADOW);
  img.draw(L);
  return { name, img, ax: 8, ay: 12 };
}

function cabbage(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const head = ramp('#2a4a3a', '#3e6e52', '#5a9468', '#86b888', '#b4d8a8');
  const L = new Img(16, 10);
  for (const cx of [4, 11]) {
    const cy = 5 + rng.int(0, 2);
    for (let y = 0; y < 10; y++) {
      for (let x = 0; x < 16; x++) {
        const d = Math.hypot((x + 0.5 - cx) / 3.2, (y + 0.5 - cy) / 2.6);
        if (d > 1) continue;
        const l = 0.95 - d * 0.5 - (y - cy) * 0.12 - (x - cx) * 0.04;
        L.set(x, y, shadeRamp(head, l, x, y, 0.8));
      }
    }
    L.set(cx - 1, cy - 1, head[4]);
  }
  return finish(name, L, 8, 0);
}

function sunflowers(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const L = new Img(16, 26);
  for (const [cx, hgt] of [[4, 20], [11, 17]] as const) {
    const top = 25 - hgt - rng.int(0, 2);
    rect(L, cx, top + 3, cx, 24, (_x, y) => GREEN[y % 5 === 0 ? 2 : 1]);
    L.set(cx - 1, top + 9, GREEN[3]);
    L.set(cx - 2, top + 10, GREEN[2]);
    L.set(cx + 1, top + 13, GREEN[3]);
    L.set(cx + 2, top + 12, GREEN[2]);
    for (let y = top - 3; y <= top + 3; y++) {
      for (let x = cx - 3; x <= cx + 3; x++) {
        const d = Math.hypot(x - cx, (y - top) * 1.1);
        if (d > 3.3) continue;
        L.set(x, y, d < 1.6 ? hex(d < 0.8 ? '#6a3a1a' : '#4a2812') : hex(x + y < cx + top ? '#fbe06a' : '#e8b42a'));
      }
    }
  }
  return finish(name, L, 25, 4);
}

// --- small buildings ---

/** A small plank shed with a lean roof and a braced door, two tiles wide. */
function shed(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const w = 30;
  const L = new Img(w, 34);
  const wallTop = 15;
  const base = 31;
  rect(L, 2, wallTop, w - 3, base, (x, y) => (x % 4 === 1 ? PLANK[1] : PLANK[y < wallTop + 2 ? 1 : rng.next() < 0.1 ? 3 : 2]));
  // Braced door.
  rect(L, 11, base - 12, 19, base, (x, y) => (x === 11 || x === 19 || y === base - 12 ? BARK[1] : x - 11 === base - y || x - 11 === base - y - 1 ? BARK[3] : WOOD[2]));
  L.set(17, base - 6, IRON[3]);
  // Small window.
  rect(L, 22, wallTop + 4, 25, wallTop + 7, (x, y) => (x === 22 || y === wallTop + 4 ? BARK[1] : hex(x + y < wallTop + 31 ? '#8fc0de' : '#4a7ea6')));
  // Roof.
  for (let y = 2; y < wallTop; y++) {
    const t = (y - 2) / (wallTop - 3);
    const inset = Math.round(3 * (1 - t));
    for (let x = inset; x < w - inset; x++) {
      let l = 0.8 - t * 0.4;
      if ((y - 2) % 3 === 2) l -= 0.25;
      if (y === wallTop - 1) l = 0.05;
      L.set(x, y, shadeRamp(ROOF, l, x, y, 0.6, (rng.next() - 0.5) * 0.4));
    }
  }
  return finish(name, L, base + 1, 13);
}

/** A little raised hen house with a ramp. */
function coop(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const L = new Img(22, 24);
  // Legs.
  rect(L, 3, 17, 4, 22, BARK[1]);
  rect(L, 17, 17, 18, 22, BARK[1]);
  // Box.
  rect(L, 2, 8, 19, 17, (x, y) => (x % 3 === 0 ? WOOD[1] : WOOD[y > 15 ? 1 : rng.next() < 0.12 ? 3 : 2]));
  rect(L, 8, 11, 11, 16, hex('#1e140e'));
  // Ramp down to the ground.
  for (let k = 0; k < 6; k++) rect(L, 8 + k, 17 + k, 10 + k, 17 + k, WOOD[k % 2 === 0 ? 3 : 2]);
  // Red roof.
  for (let y = 1; y < 8; y++) {
    const inset = 7 - y;
    for (let x = Math.max(0, inset - 1); x < 22 - Math.max(0, inset - 1); x++) L.set(x, y, shadeRamp(ROOF_RED, 0.85 - y * 0.08 - (y % 2) * 0.1, x, y, 0.6));
  }
  return finish(name, L, 23, 9);
}

function woodpile(name: string): Sprite {
  const L = new Img(20, 13);
  const end = ramp('#6a4a2c', '#a8804e', '#d2ae76', '#e8cc94');
  const logs: [number, number][] = [[3, 9], [8, 9], [13, 9], [5, 5], [10, 5], [15, 9], [8, 1]];
  rect(L, 2, 3, 17, 11, BARK[2]);
  for (const [x, y] of logs) {
    for (let v = 0; v < 4; v++) {
      for (let u = 0; u < 4; u++) {
        const d = Math.hypot(u - 1.5, v - 1.5);
        if (d <= 2) L.set(x + u, y + v, d > 1.3 ? BARK[1] : d > 0.6 ? end[2] : end[1]);
      }
    }
  }
  return finish(name, L, 12, 9);
}

function haystack(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const L = new Img(20, 17);
  for (let y = 0; y < 17; y++) {
    for (let x = 0; x < 20; x++) {
      const d = Math.hypot((x + 0.5 - 10) / 9, (y + 0.5 - 12) / 11);
      if (d > 1 || y > 15) continue;
      const l = 0.95 - d * 0.35 - (x - 10) * 0.025 - Math.max(0, y - 10) * 0.05;
      L.set(x, y, shadeRamp(STRAW, l, x, y, 0.9, (rng.next() - 0.5) * 0.8));
    }
  }
  for (let i = 0; i < 6; i++) L.set(rng.int(4, 16), rng.int(3, 14), STRAW[1]);
  return finish(name, L, 16, 9);
}

// --- decoration ---

/** A hand cart laden with produce. */
function cart(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const L = new Img(30, 20);
  // Handles.
  rect(L, 0, 10, 6, 10, WOOD[2]);
  rect(L, 0, 12, 6, 12, WOOD[1]);
  // Bed.
  rect(L, 5, 7, 27, 13, (x, y) => (y === 7 ? WOOD[4] : x % 6 === 5 ? WOOD[1] : WOOD[y > 11 ? 1 : 2]));
  // Produce heaped on top.
  const goods = [hex('#d8463a'), hex('#f2cf4a'), hex('#7ab84a'), hex('#e88a2c')];
  for (let i = 0; i < 14; i++) {
    const x = rng.int(7, 25);
    const y = rng.int(3, 7);
    const c = goods[rng.int(0, goods.length)];
    rect(L, x, y, x + 1, y + 1, (u, v) => (u === x && v === y ? [clamp(c[0] + 40, 0, 255), clamp(c[1] + 40, 0, 255), clamp(c[2] + 40, 0, 255), 255] : c));
  }
  // Wheels.
  for (const cx of [10, 22]) {
    for (let y = 11; y <= 19; y++) {
      for (let x = cx - 4; x <= cx + 4; x++) {
        const d = Math.hypot(x - cx, y - 15);
        if (d <= 4.2 && d > 2.9) L.set(x, y, WOOD[x < cx ? 2 : 0]);
        else if (d <= 0.8 || ((x === cx || y === 15) && d < 3)) L.set(x, y, WOOD[1]);
      }
    }
  }
  return finish(name, L, 19, 12);
}

/** A tall pole with a pennant. */
function banner(name: string, flag: RGBA, trim: RGBA): Sprite {
  const L = new Img(12, 34);
  rect(L, 1, 2, 2, 32, (x) => WOOD[x === 1 ? 3 : 1]);
  rect(L, 0, 0, 3, 1, hex('#f2cf4a'));
  for (let y = 3; y <= 16; y++) {
    const len = y < 14 ? 8 : 8 - (y - 13) * 2;
    for (let x = 3; x < 3 + len; x++) {
      const edge = y === 3 || x === 3 + len - 1;
      const dark = (x + y) % 9 === 0 ? 0.85 : 1;
      L.set(x, y, edge ? trim : [flag[0] * dark, flag[1] * dark, flag[2] * dark, 255]);
    }
  }
  return finish(name, L, 33, 3);
}

function signpost(name: string): Sprite {
  const L = new Img(20, 26);
  rect(L, 9, 3, 10, 24, (x) => WOOD[x === 9 ? 3 : 1]);
  // Two arrow boards.
  for (const [y0, dir] of [[4, 1], [10, -1]] as const) {
    const x0 = dir > 0 ? 6 : 2;
    rect(L, x0, y0, x0 + 11, y0 + 3, (_x, y) => (y === y0 ? WOOD[4] : y === y0 + 3 ? WOOD[1] : WOOD[3]));
    const tip = dir > 0 ? x0 + 12 : x0 - 1;
    L.set(tip, y0 + 1, WOOD[3]);
    L.set(tip, y0 + 2, WOOD[2]);
    for (let x = x0 + 2; x < x0 + 10; x += 2) L.set(x, y0 + 1 + ((x >> 1) % 2), WOOD[0]);
  }
  return finish(name, L, 25, 4);
}

/** A wooden flower box. */
function planter(name: string, seed: number, petals: RGBA[]): Sprite {
  const rng = new Rng(seed);
  const L = new Img(16, 13);
  for (let i = 0; i < 9; i++) {
    const x = rng.int(2, 14);
    const y = rng.int(1, 6);
    L.set(x, y + 1, GREEN[2]);
    L.set(x, y + 2, GREEN[1]);
    L.set(x - 1, y + 1, GREEN[3]);
    const p = petals[i % petals.length];
    L.set(x, y, p);
    L.set(x + 1, y, p);
    L.set(x, y - 1, p);
  }
  rect(L, 1, 6, 14, 11, (x, y) => (y === 6 ? WOOD[4] : x % 5 === 0 ? WOOD[1] : WOOD[y > 9 ? 1 : 2]));
  return finish(name, L, 12, 7);
}

function flowerPot(name: string, petal: RGBA): Sprite {
  const L = new Img(10, 13);
  for (const [x, y] of [[3, 2], [5, 1], [7, 3], [4, 4], [6, 5]]) {
    L.set(x, y + 1, GREEN[2]);
    L.set(x, y + 2, GREEN[1]);
    L.set(x, y, petal);
    L.set(x + 1, y, petal);
  }
  const clay = ramp('#6a2e1e', '#9a4a2e', '#c26a42', '#de8c5e');
  rect(L, 2, 7, 7, 11, (x, y) => (y === 7 ? clay[3] : clay[x < 4 ? 2 : x > 6 ? 0 : 1]));
  rect(L, 1, 7, 8, 7, clay[3]);
  return finish(name, L, 12, 4);
}

/** Lily pads floating on a pond (no shadow, no outline: they lie flat on the water). */
function lilies(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const pad = ramp('#2a5a30', '#3e7e3a', '#5ea04a', '#86c25e');
  const img = new Img(16, 10);
  for (let i = 0; i < 3; i++) {
    const cx = 3 + i * 5 + rng.int(0, 2);
    const cy = 3 + rng.int(0, 4);
    for (let y = cy - 2; y <= cy + 2; y++) {
      for (let x = cx - 3; x <= cx + 3; x++) {
        const d = Math.hypot((x - cx) / 2.8, (y - cy) / 1.9);
        if (d > 1 || (x > cx && y === cy)) continue;
        img.set(x, y, pad[d > 0.75 ? 1 : x + y < cx + cy ? 3 : 2]);
      }
    }
    if (i === 1) {
      img.set(cx, cy - 1, hex('#f8e8f0'));
      img.set(cx + 1, cy - 1, hex('#ec9ab8'));
    }
  }
  return { name, img, ax: 8, ay: 8 };
}

// --- animals (two frames each: _a standing, _b walking or pecking) ---

function chicken(name: string, body: Ramp, peck: boolean): Sprite {
  const L = new Img(10, 10);
  const hy = peck ? 5 : 2;
  // Body and tail.
  for (let y = 3; y <= 7; y++) {
    for (let x = 2; x <= 7; x++) {
      const d = Math.hypot((x + 0.5 - 4.5) / 3, (y + 0.5 - 5.5) / 2.3);
      if (d <= 1) L.set(x, y, body[d < 0.5 && x < 5 ? 3 : y > 6 ? 1 : 2]);
    }
  }
  L.set(1, 3, body[2]);
  L.set(1, 4, body[1]);
  // Head, comb, beak, eye.
  rect(L, 6, hy, 7, hy + 1, body[3]);
  L.set(6, hy - 1, hex('#d8342c'));
  L.set(7, hy - 1, hex('#d8342c'));
  L.set(8, hy + 1, hex('#f2b02a'));
  L.set(7, hy, hex('#1a1216'));
  // Legs.
  L.set(4, 8, hex('#e8a030'));
  L.set(5, 8, hex('#e8a030'));
  L.set(peck ? 3 : 4, 9, hex('#c8801e'));
  L.set(6, 9, hex('#c8801e'));
  outlineLayer(L, OUTLINE);
  const img = new Img(10, 10);
  shadow(img, 5, 9.2, 3, 1.2, 60);
  img.draw(L);
  return { name, img, ax: 5, ay: 9 };
}

function sheep(name: string, seed: number, step: boolean): Sprite {
  const rng = new Rng(seed);
  const wool = ramp('#8e8a86', '#bab4ac', '#dcd6cc', '#f4f0e8');
  const face = ramp('#1e1a1c', '#3a3234', '#56494a');
  const L = new Img(16, 13);
  // Legs (front and back pair move when stepping).
  for (const [x, dy] of [[4, step ? -1 : 0], [6, 0], [10, 0], [12, step ? -1 : 0]] as const) rect(L, x, 9 + dy, x, 11 + dy, face[1]);
  // Woolly body: a few bumpy circles.
  for (let y = 1; y <= 10; y++) {
    for (let x = 1; x <= 14; x++) {
      let inside = false;
      for (const [cx, cy, r] of [[5, 6, 3.6], [9, 5, 3.8], [11.5, 6.5, 3.2], [7.5, 7.5, 3.2]] as const) if (Math.hypot(x + 0.5 - cx, y + 0.5 - cy) <= r) inside = true;
      if (!inside) continue;
      const l = 0.95 - (y - 3) * 0.08 - (x - 6) * 0.015 + (rng.next() - 0.5) * 0.3;
      L.set(x, y, shadeRamp(wool, l, x, y, 0.9));
    }
  }
  // Head.
  rect(L, 12, 4, 14, 7, (x, y) => face[x === 12 || y === 4 ? 2 : 1]);
  L.set(15, 5, face[1]);
  L.set(13, 3, face[2]);
  L.set(14, 5, hex('#c8c0b0'));
  outlineLayer(L, OUTLINE);
  const img = new Img(16, 13);
  shadow(img, 8, 11.6, 6, 1.5, 60);
  img.draw(L);
  return { name, img, ax: 8, ay: 12 };
}

/** All decoration sprites. Names are the contract with the game (see vegetation.ts, village.ts and render/Ambience.ts). */
export function makeDecor(): Sprite[] {
  const white = ramp('#8a8070', '#c8c0b0', '#ece6da', '#ffffff');
  const brown = ramp('#4a2a16', '#7a4826', '#a86a3a', '#d09860');
  return [
    fence('fence', 'both'),
    fence('fence_end', 'east'),
    fence('fence_post', 'none'),
    fenceSide('fence_side'),
    wall('wall', 3000),
    wallSide('wall_side', 3001),
    fruitTree('apple_tree', 3100, LEAF_OAK, 0.95, [hex('#e84a3a'), hex('#a82a22')]),
    fruitTree('pear_tree', 3101, LEAF_YOUNG, 0.85, [hex('#d8e05a'), hex('#a8a830')], 7),
    fruitTree('young_tree', 3102, LEAF_YOUNG, 0.75, null),
    blossomTree('blossom_tree', 3103),
    wheat('wheat', 3200),
    cabbage('cabbage', 3201),
    sunflowers('sunflowers', 3202),
    shed('shed', 3300),
    coop('coop', 3301),
    woodpile('woodpile'),
    haystack('haystack', 3302),
    cart('cart', 3400),
    banner('banner_red', hex('#c8403a'), hex('#f2cf4a')),
    banner('banner_blue', hex('#3a6ab0'), hex('#f6f0e0')),
    signpost('signpost'),
    planter('planter', 3500, [hex('#e8506a'), hex('#f2d24a'), hex('#f6f0e0')]),
    planter('planter_purple', 3501, [hex('#9a6ad8'), hex('#ec7aa0'), hex('#f6f0e0')]),
    flowerPot('flower_pot', hex('#e8506a')),
    lilies('lilies', 3600),
    chicken('chicken_a', white, false),
    chicken('chicken_b', white, true),
    chicken('hen_a', brown, false),
    chicken('hen_b', brown, true),
    sheep('sheep_a', 3700, false),
    sheep('sheep_b', 3700, true),
  ];
}
