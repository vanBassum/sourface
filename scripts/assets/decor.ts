/**
 * Procedural pixel-art sprites that make a village feel lived in: fruit and blossom trees, field crops, woodpiles,
 * haystacks, market carts, banners, signposts, flower pots, things on a pond, and farm animals.
 * Fences, walls, hedges, sheds, coops and planters are modelled in 3D in iso-models.ts.
 */
import { Rng } from '../../src/engine/math/Rng.ts';
import { type RGBA, type Ramp, Img, clamp, hex, outlineLayer, ramp, shadeRamp, shadow } from './raster.ts';
import { type Sprite, BARK, LEAF_OAK, SHADOW_SHIFT, broadleaf } from './sprites.ts';

const WOOD = ramp('#3a2416', '#5c3c24', '#86603a', '#a8804e', '#c8a06a');
const STRAW = ramp('#6e5422', '#927430', '#b8963e', '#d8b854', '#efd67a');
const OUTLINE = ramp('#1a1216', '#2e2228');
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
  const ax = Math.floor(layer.w / 2);
  const pad = shadowRx > 0 ? Math.max(0, Math.ceil(ax + shadowRx * (1 + SHADOW_SHIFT) + 1 - layer.w)) : 0;
  const img = new Img(layer.w + pad, layer.h);
  if (shadowRx > 0) shadow(img, layer.w / 2 + shadowRx * SHADOW_SHIFT, base - 0.5, shadowRx, Math.max(1.5, shadowRx * 0.3), 74);
  img.draw(layer);
  return { name, img, ax: Math.floor(layer.w / 2), ay: base };
}

// --- fences and walls ---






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
function blossomTree(name: string, seed: number, size = 1.05, wide = 1): Sprite {
  const s = broadleaf(name, seed, LEAF_BLOSSOM, size, false, wide);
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
    fruitTree('apple_tree', 3100, LEAF_OAK, 0.95, [hex('#e84a3a'), hex('#a82a22')]),
    fruitTree('pear_tree', 3101, LEAF_YOUNG, 0.85, [hex('#d8e05a'), hex('#a8a830')], 7),
    fruitTree('young_tree', 3102, LEAF_YOUNG, 0.75, null),
    blossomTree('blossom_tree', 3103),
    blossomTree('blossom_big', 3104, 1.4, 1.25),
    wheat('wheat', 3200),
    cabbage('cabbage', 3201),
    sunflowers('sunflowers', 3202),
    woodpile('woodpile'),
    haystack('haystack', 3302),
    cart('cart', 3400),
    banner('banner_red', hex('#c8403a'), hex('#f2cf4a')),
    banner('banner_blue', hex('#3a6ab0'), hex('#f6f0e0')),
    signpost('signpost'),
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
