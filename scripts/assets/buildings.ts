/**
 * Procedural pixel-art sprites for the village that look the same from any side: wells, lamps, barrels, crops,
 * lemon trees. Houses, stalls, stands and other boxy things are modelled in 3D in iso-models.ts.
 */
import { Rng } from '../../src/engine/math/Rng.ts';
import { type RGBA, type Ramp, Img, clamp, hex, outlineLayer, ramp, shadeRamp, shadow } from './raster.ts';
import { type Sprite, BARK, LEAF_OAK, SHADOW_SHIFT, STONE, broadleaf } from './sprites.ts';


const ROOF_BROWN = ramp('#2c1c14', '#47301f', '#65462c', '#84603c', '#a37c50', '#bf9a6a');
const WALL_WOOD = ramp('#4a3020', '#6a4830', '#8c6644', '#a88458');
const OUTLINE = ramp('#1a1216', '#2e2228');
const IRON = ramp('#1c1e24', '#2e3038', '#4a4e58', '#6c727e');
const FOUNDATION: Ramp = STONE.slice(1);

/** Offset brick/stone pattern. */
function brick(r: Ramp, x: number, y: number, rng: Rng): RGBA {
  const row = Math.floor(y / 3);
  if (y % 3 === 2 || (x + (row % 2) * 3) % 6 === 5) return r[1];
  return r[rng.next() < 0.25 ? 3 : 2];
}

function rect(img: Img, x0: number, y0: number, x1: number, y1: number, c: RGBA | ((x: number, y: number) => RGBA)): void {
  for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) img.set(x, y, typeof c === 'function' ? c(x, y) : c);
}

function finish(name: string, layer: Img, base: number, shadowRx: number): Sprite {
  outlineLayer(layer, OUTLINE);
  const ax = Math.floor(layer.w / 2);
  const pad = Math.max(0, Math.ceil(ax + shadowRx * (1 + SHADOW_SHIFT) + 1 - layer.w));
  const img = new Img(layer.w + pad, layer.h);
  shadow(img, layer.w / 2 + shadowRx * SHADOW_SHIFT, base - 0.5, shadowRx, Math.max(1.5, shadowRx * 0.3), 74);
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
  return [
    well('well', 2100),
    lamp('lamp'),
    barrel('barrel'),
    crop('crop_0', 2300, 0, null),
    crop('crop_1', 2301, 1, null),
    crop('crop_2', 2302, 1, hex('#f08a2c')),
    lemonTree('lemon_tree', 2400),
    // The player's tree: ripe lemons are drawn on top by the game.
    broadleaf('lemon_tree_bare', 2400, LEAF_OAK, 0.9),
    yardWell('well_yard', 2500, false),
    yardWell('well_yard_dry', 2500, true),
    sapling('sapling'),
  ];
}
