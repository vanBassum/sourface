/**
 * Procedural pixel-art sprites for vegetation and rocks.
 * Every sprite is anchored at its base (where it touches the ground); 16 art pixels = 1 local tile.
 */
import { Rng } from '../../src/engine/math/Rng.ts';
import type { IsoFace, V3 } from './iso.ts';
import { type RGBA, type Ramp, Img, clamp, hex, line, outlineLayer, ramp, shadeRamp, shadow } from './raster.ts';

export interface Sprite {
  name: string;
  img: Img;
  /** Anchor (ground contact point) in sprite pixels. */
  ax: number;
  ay: number;
  /**
   * Depth per pixel (row-major, art pixels nearer the viewer than the anchor; NaN for none), for models drawn in
   * 3D (see iso.ts). Without it the sprite is a flat cut-out standing upright at its anchor.
   */
  depth?: Float32Array;
  /** The 3D faces the sprite was drawn from, and its anchor point; only while IsoCanvas.recordFaces is on. */
  model?: { faces: IsoFace[]; anchor: V3 };
}

const LIGHT = (() => {
  const l = [-0.55, -0.7, 0.55];
  const n = Math.hypot(l[0], l[1], l[2]);
  return [l[0] / n, l[1] / n, l[2] / n] as const;
})();

// --- palettes (dark → light, hue-shifted: cool shadows, warm highlights) ---
export const LEAF_OAK = ramp('#173322', '#24502a', '#356f30', '#4f8f38', '#7cb34a', '#a8cf62');
const LEAF_JUNGLE = ramp('#0f2c1f', '#164a29', '#1f6b2e', '#33903a', '#5cb444', '#94d45a');
const LEAF_PINE = ramp('#10241f', '#173a2f', '#20523b', '#2d6a46', '#448653', '#6ba366');
const LEAF_ACACIA = ramp('#27311a', '#3c4b20', '#56692a', '#748a34', '#9aad48');
const LEAF_PALM = ramp('#15341c', '#235424', '#357a2c', '#55a038', '#88c64e');
const LEAF_DRY = ramp('#2e2a1a', '#4a4426', '#6a6232', '#8c8440', '#b0a858');
export const BARK = ramp('#22160f', '#3d2719', '#5c3c24', '#7d5734', '#9a7245');
const BARK_PALM = ramp('#3a2a1b', '#5e4529', '#856540', '#a88655', '#c8aa70');
const BARK_DEAD = ramp('#27201c', '#423832', '#625549', '#857766', '#a59a88');
const CACTUS = ramp('#163220', '#24502c', '#367436', '#529a42', '#82c05a');
export const STONE = ramp('#26272e', '#3e3f47', '#5b5b61', '#7c7a7b', '#a19d98', '#c4bfb6');
const SNOW = ramp('#93a6bd', '#bccbdc', '#dfe8f1', '#ffffff');
const GRASS = ramp('#24451f', '#386428', '#4f8432', '#6fa440', '#98c45a');
const GRASS_DRY = ramp('#4c4524', '#6e6532', '#928842', '#b6aa58', '#d4c878');
const REED = ramp('#2b3f1f', '#3f5a28', '#577634', '#739444');
const CATTAIL = ramp('#2e1d12', '#4f321d', '#6e4a2a');

interface Blob {
  x: number;
  y: number;
  r: number;
}

/** Union of spheres, each shaded on its own (gives clumpy foliage), darker towards the bottom. */
function paintFoliage(layer: Img, blobs: Blob[], r: Ramp, rng: Rng, top: number, bottom: number, bias = 0): void {
  for (let y = 0; y < layer.h; y++) {
    for (let x = 0; x < layer.w; x++) {
      let best: Blob | null = null;
      let bestIn = 0;
      for (const b of blobs) {
        const d = Math.hypot(x + 0.5 - b.x, (y + 0.5 - b.y) * 1.08) / b.r;
        const inside = 1 - d;
        if (inside > 0 && (best === null || b.y + b.r * 0.2 > best.y + best.r * 0.2 || (b === best && inside > bestIn))) {
          // Lower blobs are in front; within a blob take the deepest point.
          if (best === null || b.y > best.y || inside > bestIn) {
            best = b;
            bestIn = inside;
          }
        }
      }
      if (!best) continue;
      const nx = (x + 0.5 - best.x) / best.r;
      const ny = (y + 0.5 - best.y) / best.r;
      const nz = Math.sqrt(Math.max(0, 1 - nx * nx - ny * ny));
      const dot = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
      const vertical = (y - top) / Math.max(1, bottom - top);
      const l = 0.18 + 0.75 * Math.max(0, dot) - vertical * 0.3 + bias;
      layer.set(x, y, shadeRamp(r, l, x, y, 0.9, (rng.next() - 0.5) * 0.9));
    }
  }
}

function paintTrunk(layer: Img, cx: number, top: number, bottom: number, width: number, r: Ramp): void {
  const left = Math.round(cx - width / 2);
  for (let y = top; y <= bottom; y++) {
    for (let k = 0; k < width; k++) {
      const t = width === 1 ? 0.5 : k / (width - 1);
      layer.set(left + k, y, r[clamp(Math.round(3 - t * 2.4), 0, r.length - 1)]);
    }
  }
  // Root flare.
  layer.set(left - 1, bottom, r[1]);
  layer.set(left + width, bottom, r[0]);
}

/** Ground shadows fall to the right on screen (north-east in the world): this much of their radius. */
export const SHADOW_SHIFT = 0.35;

function finish(name: string, layers: Img[], w: number, h: number, ax: number, ay: number, shadowRx = 0): Sprite {
  // Room on the right for the shadow; the anchor stays where it was.
  const pad = shadowRx > 0 ? Math.max(0, Math.ceil(ax + shadowRx * (1 + SHADOW_SHIFT) + 1 - w)) : 0;
  const img = new Img(w + pad, h);
  if (shadowRx > 0) shadow(img, ax + shadowRx * SHADOW_SHIFT, ay - 0.5, shadowRx, Math.max(1.5, shadowRx * 0.35), 78);
  for (const l of layers) img.draw(l);
  return { name, img, ax, ay };
}

// --- trees ---

/** `wide` > 1 spreads the crown (mature trees): wider and lower over a shorter stretch of trunk. */
export function broadleaf(name: string, seed: number, leaves: Ramp, size: number, vines = false, wide = 1): Sprite {
  const rng = new Rng(seed);
  const w = Math.round(22 * size * wide) + 2;
  const h = Math.round(28 * size) + 2;
  const cx = w / 2;
  const base = h - 2;
  const trunkTop = base - Math.round(11 * size);
  const crownY = Math.round(10 * size * (1 + (wide - 1) * 0.6)) + 1;
  const crownR = 7.5 * size * wide;

  const trunk = new Img(w, h);
  paintTrunk(trunk, cx, trunkTop - 4, base, size > 1.2 ? 4 : 3, BARK);
  outlineLayer(trunk, BARK);

  const blobs: Blob[] = [{ x: cx, y: crownY, r: crownR }];
  const n = Math.round((5 + rng.int(0, 3)) * Math.max(1, size * wide * 0.9));
  for (let i = 0; i < n; i++) {
    const a = rng.range(0, Math.PI * 2);
    const d = rng.range(0.35, 0.75) * crownR;
    const r = rng.range(0.45, 0.62) * crownR;
    const bx = clamp(cx + Math.cos(a) * d, r + 1, w - r - 1);
    const by = clamp(crownY + Math.sin(a) * d * 0.85, r + 1, base - 6 - (wide - 1) * 10 * size);
    blobs.push({ x: bx, y: by, r });
  }
  const crown = new Img(w, h);
  paintFoliage(crown, blobs, leaves, rng, crownY - crownR, crownY + crownR);
  outlineLayer(crown, leaves);

  if (vines) {
    for (let i = 0; i < 4; i++) {
      const vx = Math.round(cx + rng.range(-crownR * 0.8, crownR * 0.8));
      let vy = -1;
      for (let y = h - 1; y >= 0; y--) if (crown.alpha(vx, y) > 0) { vy = y; break; }
      if (vy < 0) continue;
      const len = rng.int(2, 5);
      for (let k = 1; k <= len; k++) crown.set(vx, vy + k, leaves[k === len ? 2 : 1]);
    }
  }
  return finish(name, [trunk, crown], w, h, Math.floor(cx), base, 7 * size * wide);
}

/** A poplar: a tall, narrow crown of stacked blobs on a short trunk. */
function poplar(name: string, seed: number, leaves: Ramp, size: number): Sprite {
  const rng = new Rng(seed);
  const w = Math.round(16 * size) + 2;
  const h = Math.round(44 * size) + 2;
  const cx = w / 2;
  const base = h - 2;
  const trunk = new Img(w, h);
  paintTrunk(trunk, cx, base - Math.round(10 * size), base, 2, BARK);
  outlineLayer(trunk, BARK);
  const top = 3;
  const bottom = base - Math.round(7 * size);
  const blobs: Blob[] = [];
  for (let i = 0; i < 9; i++) {
    const t = i / 8;
    const y = top + 4 * size + t * (bottom - top - 8 * size);
    const r = (3.2 + Math.sin(t * Math.PI * 0.9) * 2.6) * size;
    blobs.push({ x: cx + rng.range(-1.2, 1.2) * size, y, r: Math.min(r, cx - 1) });
  }
  const crown = new Img(w, h);
  paintFoliage(crown, blobs, leaves, rng, top, bottom);
  outlineLayer(crown, leaves);
  return finish(name, [trunk, crown], w, h, Math.floor(cx), base, 5 * size);
}

function pine(name: string, seed: number, snowy: boolean, scale = 1): Sprite {
  const rng = new Rng(seed);
  const w = Math.round(16 * scale) + 2;
  const h = Math.round(30 * scale) + 2;
  const cx = w / 2;
  const base = h - 2;
  const trunk = new Img(w, h);
  paintTrunk(trunk, cx, base - 6, base, 2, BARK);

  const crown = new Img(w, h);
  const tiers = 4;
  const crownTop = 1;
  const crownBottom = base - 4;
  const span = crownBottom - crownTop;
  for (let t = 0; t < tiers; t++) {
    const top = crownTop + Math.round((t * span) / (tiers + 1.3));
    const bottom = Math.min(crownBottom, top + Math.round(span / tiers) + 5);
    const hw = (3 + t * 1.6) * scale;
    for (let y = top; y <= bottom; y++) {
      const f = (y - top) / Math.max(1, bottom - top);
      const half = 0.8 + hw * f;
      for (let x = 0; x < w; x++) {
        const dx = x + 0.5 - cx;
        if (Math.abs(dx) > half) continue;
        // Jagged tier hem.
        if (y >= bottom - 1 && (x + y + t) % 3 === 0) continue;
        const side = dx / Math.max(1, half);
        const l = 0.62 - side * 0.38 - f * 0.32 + (t === 0 ? 0.1 : 0);
        let c = shadeRamp(LEAF_PINE, l, x, y, 0.9, (rng.next() - 0.5) * 0.7);
        if (snowy && f < 0.4 && side < 0.6 && rng.next() < 0.8) c = shadeRamp(SNOW, 0.95 - f - Math.max(0, side) * 0.4, x, y, 0.6);
        crown.set(x, y, c);
      }
    }
  }
  outlineLayer(crown, LEAF_PINE);
  return finish(name, [trunk, crown], w, h, Math.floor(cx), base, 4.5 * scale);
}

function palm(name: string, seed: number, bend: number): Sprite {
  const rng = new Rng(seed);
  const w = 28;
  const h = 30;
  const bx = 14;
  const base = 28;
  const height = 17;
  const trunk = new Img(w, h);
  let topX = bx;
  for (let i = 0; i <= height; i++) {
    const t = i / height;
    const x = Math.round(bx + bend * t * t);
    const y = base - i;
    const ring = i % 3 === 0;
    trunk.set(x, y, BARK_PALM[ring ? 1 : 3]);
    trunk.set(x + 1, y, BARK_PALM[ring ? 0 : 2]);
    topX = x;
  }
  const topY = base - height;
  const fronds = new Img(w, h);
  const angles = [-170, -140, -105, -70, -35, -8, 165, 20];
  for (const deg of angles) {
    const a = ((deg + rng.range(-8, 8)) * Math.PI) / 180;
    const len = rng.range(8, 11);
    const droop = rng.range(3, 5) * (Math.abs(Math.cos(a)) + 0.2);
    for (let s = 0; s <= len; s += 0.5) {
      const t = s / len;
      const x = topX + 0.5 + Math.cos(a) * s;
      const y = topY + Math.sin(a) * s * 0.75 + droop * t * t;
      fronds.set(x, y, LEAF_PALM[3]);
      if (t > 0.15) {
        fronds.set(x, y + 1, LEAF_PALM[1]);
        if (t < 0.85 && (Math.round(s * 2) % 2 === 0)) fronds.set(x, y + 2, LEAF_PALM[0]);
      }
      if (t < 0.6) fronds.set(x, y - 1, LEAF_PALM[4]);
    }
  }
  // Coconuts.
  for (const [dx, dy] of [[0, 1], [1, 1], [-1, 2]] as const) fronds.set(topX + dx, topY + dy, BARK[1]);
  outlineLayer(fronds, LEAF_PALM);
  return finish(name, [trunk, fronds], w, h, bx, base, 4);
}

function acacia(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const w = 32;
  const h = 24;
  const cx = 16;
  const base = 22;
  const trunk = new Img(w, h);
  const fork = base - 7;
  paintTrunk(trunk, cx, fork, base, 2, BARK);
  const branchL = cx - rng.int(5, 8);
  const branchR = cx + rng.int(5, 8);
  line(trunk, cx - 1, fork, branchL, 8, BARK[1]);
  line(trunk, cx, fork, branchR, 7, BARK[2]);
  line(trunk, cx, fork, cx + rng.int(-1, 2), 7, BARK[2]);

  const crown = new Img(w, h);
  const blobs: Blob[] = [];
  for (let i = 0; i < 9; i++) {
    const x = 3 + (i / 8) * (w - 6) + rng.range(-1, 1);
    const y = 6 + rng.range(-1.5, 0.5) - Math.sin((i / 8) * Math.PI) * 1.5;
    blobs.push({ x, y, r: rng.range(2.8, 3.8) });
  }
  paintFoliage(crown, blobs, LEAF_ACACIA, rng, 2, 9, 0.1);
  // Flat underside.
  for (let y = 9; y < h; y++) for (let x = 0; x < w; x++) if (crown.alpha(x, y) > 0) crown.set(x, y, [0, 0, 0, 0]);
  outlineLayer(crown, LEAF_ACACIA);
  return finish(name, [trunk, crown], w, h, cx, base, 6);
}

function deadTree(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const w = 20;
  const h = 26;
  const cx = 10;
  const base = 24;
  const layer = new Img(w, h);
  paintTrunk(layer, cx, base - 12, base, 2, BARK_DEAD);
  const branch = (x: number, y: number, a: number, len: number, depth: number): void => {
    const x1 = x + Math.cos(a) * len;
    const y1 = y + Math.sin(a) * len;
    line(layer, x, y, x1, y1, BARK_DEAD[depth > 1 ? 2 : 1]);
    if (depth <= 0) return;
    branch(x1, y1, a - rng.range(0.3, 0.6), len * 0.65, depth - 1);
    branch(x1, y1, a + rng.range(0.3, 0.6), len * 0.6, depth - 1);
  };
  branch(cx, base - 12, -Math.PI / 2 + rng.range(-0.2, 0.2), 6, 3);
  outlineLayer(layer, BARK_DEAD);
  return finish(name, [layer], w, h, cx, base, 3.5);
}

function cactus(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const w = 14;
  const h = 22;
  const cx = 7;
  const base = 20;
  const top = 3 + rng.int(0, 3);
  const layer = new Img(w, h);
  const col = (x0: number, y0: number, y1: number, width: number): void => {
    for (let y = y0; y <= y1; y++) {
      for (let k = 0; k < width; k++) {
        if (y === y0 && (k === 0 || k === width - 1)) continue; // rounded top
        const t = k / (width - 1);
        layer.set(x0 + k, y, CACTUS[clamp(Math.round(3.6 - t * 3), 1, 4)]);
      }
    }
  };
  col(cx - 2, top, base, 4);
  const armL = top + rng.int(5, 8);
  col(cx - 5, armL - rng.int(3, 6), armL + 1, 2);
  for (let x = cx - 4; x < cx - 2; x++) { layer.set(x, armL, CACTUS[3]); layer.set(x, armL + 1, CACTUS[2]); }
  if (rng.next() < 0.8) {
    const armR = top + rng.int(3, 6);
    col(cx + 3, armR - rng.int(2, 5), armR + 1, 2);
    for (let x = cx + 2; x < cx + 3; x++) { layer.set(x, armR, CACTUS[2]); layer.set(x, armR + 1, CACTUS[1]); }
  }
  outlineLayer(layer, CACTUS);
  // Spines / highlights.
  for (let i = 0; i < 5; i++) {
    const x = cx - 2 + rng.int(0, 4);
    const y = rng.int(top + 1, base - 1);
    if (layer.alpha(x, y) > 0) layer.set(x, y, hex('#c8e08a'));
  }
  return finish(name, [layer], w, h, cx, base, 3);
}

// --- small vegetation ---

function bush(name: string, seed: number, leaves: Ramp, berries: RGBA | null, size = 1, flowers: RGBA[] = []): Sprite {
  const rng = new Rng(seed);
  const w = Math.round(16 * size);
  const h = Math.round(13 * size);
  const cx = w / 2;
  const base = h - 2;
  const blobs: Blob[] = [{ x: cx, y: base - 4 * size, r: 4.2 * size }];
  for (let i = 0; i < Math.round(4 * size); i++) blobs.push({ x: cx + rng.range(-3.5, 3.5) * size, y: base - rng.range(2.5, 5) * size, r: rng.range(2.4, 3.4) * size });
  const layer = new Img(w, h);
  paintFoliage(layer, blobs, leaves, rng, base - 8 * size, base, 0.05);
  outlineLayer(layer, leaves);
  for (let i = 0, put = 0; i < 200 && put < flowers.length * 5; i++) {
    const x = rng.int(2, w - 3);
    const y = rng.int(2, base - 2);
    if (layer.alpha(x, y) < 255 || layer.alpha(x, y - 1) < 255 || layer.get(x, y)[1] < 80) continue;
    layer.set(x, y, flowers[put % flowers.length]);
    put++;
  }
  if (berries) {
    for (let i = 0; i < 6; i++) {
      const x = rng.int(3, w - 3);
      const y = rng.int(4, base - 1);
      if (layer.alpha(x, y) > 0) layer.set(x, y, berries);
    }
  }
  return finish(name, [layer], w, h, Math.floor(cx), base, 5 * size);
}



function rock(name: string, seed: number, size: number, snowy: boolean, stone: Ramp = STONE): Sprite {
  const rng = new Rng(seed);
  const rx = 4 * size;
  const ry = 3 * size;
  const w = Math.ceil(rx * 2) + 4;
  const h = Math.ceil(ry * 2) + 3;
  const cx = w / 2;
  const cy = h - 2 - ry;
  const base = h - 2;
  const layer = new Img(w, h);
  const lumps = [0, 1, 2].map(() => ({ a: rng.range(0, Math.PI * 2), k: rng.range(0.05, 0.15) }));
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      const ang = Math.atan2(dy, dx);
      let r = 1;
      for (const l of lumps) r += Math.cos(ang * 3 + l.a) * l.k;
      const d = Math.hypot(dx, dy);
      if (d > r || y > base) continue;
      // Faceted normal: quantize the angle for chunky planes.
      const q = Math.round(ang / (Math.PI / 4)) * (Math.PI / 4);
      const nz = Math.sqrt(Math.max(0, 1 - Math.min(1, d * d)));
      const nx = Math.cos(q) * d;
      const ny = Math.sin(q) * d;
      const dot = nx * LIGHT[0] + ny * LIGHT[1] + nz * LIGHT[2];
      let c = shadeRamp(stone, 0.15 + dot * 0.85, x, y, 0.5, (rng.next() - 0.5) * 0.4);
      if (snowy && ny < -0.15 && dot > 0.3) c = shadeRamp(SNOW, 0.5 + dot * 0.5, x, y, 0.5);
      layer.set(x, y, c);
    }
  }
  outlineLayer(layer, stone);
  // A crack.
  const sx = Math.round(cx + rng.range(-rx * 0.4, rx * 0.3));
  let sy = Math.round(cy - ry * 0.3);
  for (let i = 0; i < Math.round(2 * size); i++) {
    if (layer.alpha(sx + (i & 1), sy) > 0) layer.set(sx + (i & 1), sy, stone[1]);
    sy++;
  }
  return finish(name, [layer], w, h, Math.floor(cx), base, rx * 0.9);
}

function flowers(name: string, seed: number, petal: RGBA, centre: RGBA): Sprite {
  const rng = new Rng(seed);
  const w = 12;
  const h = 10;
  const layer = new Img(w, h);
  const n = 3 + rng.int(0, 3);
  for (let i = 0; i < n; i++) {
    const x = rng.int(2, w - 2);
    const y = rng.int(2, h - 3);
    layer.set(x, y + 1, GRASS[2]);
    layer.set(x, y + 2, GRASS[1]);
    layer.set(x - 1, y, petal);
    layer.set(x + 1, y, petal);
    layer.set(x, y - 1, petal);
    layer.set(x, y, centre);
  }
  return finish(name, [layer], w, h, w / 2, h - 1);
}

function grassTuft(name: string, seed: number, g: Ramp): Sprite {
  const rng = new Rng(seed);
  const w = 12;
  const h = 9;
  const layer = new Img(w, h);
  const n = 5 + rng.int(0, 4);
  for (let i = 0; i < n; i++) {
    let x = rng.int(2, w - 2);
    const lean = rng.int(-1, 2);
    const len = rng.int(3, 7);
    for (let k = 0; k < len; k++) {
      if (k > 1 && k % 2 === 0) x += lean;
      layer.set(x, h - 1 - k, g[clamp(1 + Math.round((k / len) * 3), 0, g.length - 1)]);
    }
  }
  return finish(name, [layer], w, h, w / 2, h - 1);
}

function reeds(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const w = 12;
  const h = 16;
  const layer = new Img(w, h);
  for (let i = 0; i < 5; i++) {
    const x0 = rng.int(2, w - 2);
    const len = rng.int(7, 14);
    const lean = rng.range(-0.15, 0.15);
    for (let k = 0; k < len; k++) layer.set(x0 + lean * k, h - 1 - k, REED[clamp(Math.round((k / len) * 3), 0, 3)]);
    if (i < 2) {
      const tx = Math.round(x0 + lean * len);
      for (let k = 0; k < 3; k++) layer.set(tx, h - len + k, CATTAIL[k === 0 ? 2 : 1]);
    }
  }
  return finish(name, [layer], w, h, w / 2, h - 1);
}

function mushroom(name: string, seed: number): Sprite {
  const rng = new Rng(seed);
  const w = 10;
  const h = 8;
  const layer = new Img(w, h);
  const caps = 1 + rng.int(0, 2);
  for (let i = 0; i < caps; i++) {
    const x = 3 + i * 3;
    const y = 4 + i;
    layer.set(x, y + 1, hex('#e8dcc4'));
    layer.set(x, y + 2, hex('#c8b89c'));
    for (let k = -1; k <= 1; k++) layer.set(x + k, y, hex(k < 1 ? '#c8402e' : '#8c2a22'));
    layer.set(x, y - 1, hex('#e05a40'));
    layer.set(x - 1, y, hex('#f4ece0'));
  }
  return finish(name, [layer], w, h, w / 2, h - 1);
}

/** All sprites. Names are the contract with the game (see vegetation.ts). */
export function makeSprites(): Sprite[] {
  const s: Sprite[] = [];
  for (let i = 0; i < 3; i++) s.push(broadleaf(`oak_${i}`, 100 + i, LEAF_OAK, 1 + i * 0.08));
  for (let i = 0; i < 2; i++) s.push(broadleaf(`jungle_${i}`, 200 + i, LEAF_JUNGLE, 1.3 + i * 0.1, true));
  for (let i = 0; i < 3; i++) s.push(pine(`pine_${i}`, 300 + i, false, 0.9 + i * 0.12));
  for (let i = 0; i < 2; i++) s.push(pine(`pine_snow_${i}`, 400 + i, true, 0.95 + i * 0.1));
  s.push(palm('palm_0', 500, 4), palm('palm_1', 501, -3));
  s.push(acacia('acacia_0', 600), acacia('acacia_1', 601));
  s.push(deadTree('dead_0', 700), deadTree('dead_1', 701));
  s.push(cactus('cactus_0', 800), cactus('cactus_1', 801));
  s.push(bush('bush_0', 900, LEAF_OAK, null), bush('bush_1', 901, LEAF_OAK, null));
  s.push(bush('bush_berry', 902, LEAF_OAK, hex('#d23c3c')));
  // Village greenery: mature trees, a poplar, big and flowering bushes.
  s.push(broadleaf('oak_big_0', 110, LEAF_OAK, 1.45, false, 1.3), broadleaf('oak_big_1', 111, LEAF_OAK, 1.7, false, 1.35));
  s.push(poplar('poplar', 120, LEAF_OAK, 1));
  s.push(bush('bush_big', 905, LEAF_OAK, null, 1.5));
  s.push(bush('bush_flower', 906, LEAF_OAK, null, 1.2, [hex('#f2f2ea'), hex('#ec7aa0')]));
  s.push(bush('bush_dry_0', 903, LEAF_DRY, null), bush('bush_dry_1', 904, LEAF_DRY, null));
  s.push(rock('rock_0', 1000, 1, false), rock('rock_1', 1001, 0.8, false));
  s.push(rock('boulder', 1002, 1.7, false), rock('rock_snow', 1003, 1.3, true));
  s.push(rock('rock_sand', 1004, 1, false, ramp('#3a2c24', '#5a4434', '#7c6048', '#9e7e5e', '#c0a07a')));
  s.push(flowers('flowers_yellow', 1100, hex('#f2d24a'), hex('#c87a1e')));
  s.push(flowers('flowers_pink', 1101, hex('#ec7aa0'), hex('#f6e27a')));
  s.push(flowers('flowers_white', 1102, hex('#f2f2ea'), hex('#e8c040')));
  s.push(flowers('flowers_purple', 1103, hex('#9a6ad8'), hex('#f0e070')));
  s.push(grassTuft('grass_0', 1200, GRASS), grassTuft('grass_1', 1201, GRASS));
  s.push(grassTuft('grass_dry', 1202, GRASS_DRY));
  s.push(reeds('reeds_0', 1300), reeds('reeds_1', 1301));
  s.push(mushroom('mushrooms', 1400));
  return s;
}
