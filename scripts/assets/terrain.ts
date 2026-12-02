/**
 * Tileable 16×16 pixel-art ground textures, a few variants per ground type.
 * The game tints each tile by the local terrain colour (texel × colour / tile average),
 * so these define texture and relative shading, not the final hue.
 */
import { Rng } from '../../src/engine/math/Rng.ts';
import { type RGBA, Img, hex } from './raster.ts';

export const TILE = 16;
export const VARIANTS = 4;

/** Order is the contract with the game (GroundType in src/game/world/local/ground.ts). */
export const GROUND_TYPES = ['grass', 'forest', 'dry', 'sand', 'rock', 'snow', 'tundra', 'mud', 'water', 'path', 'cobble', 'soil'] as const;

type Painter = (img: Img, rng: Rng) => void;

/** Scatters single pixels with probability `p`. */
function speckle(img: Img, rng: Rng, p: number, c: RGBA): void {
  for (let y = 0; y < TILE; y++) for (let x = 0; x < TILE; x++) if (rng.next() < p) img.set(x, y, c);
}

/** Short vertical strokes (grass blades): dark base, lighter tip. */
function blades(img: Img, rng: Rng, n: number, dark: RGBA, light: RGBA): void {
  for (let i = 0; i < n; i++) {
    const x = rng.int(0, TILE);
    const y = rng.int(0, TILE);
    img.setWrap(x, y, dark);
    img.setWrap(x, y - 1, rng.next() < 0.6 ? dark : light);
    if (rng.next() < 0.5) img.setWrap(x + (rng.next() < 0.5 ? -1 : 1), y - 2, light);
  }
}

/** A small V-shaped grass tuft (3 blades) with its base at (x, y). */
function tuft(img: Img, x: number, y: number, dark: RGBA, light: RGBA): void {
  img.setWrap(x, y, dark);
  img.setWrap(x, y - 1, dark);
  img.setWrap(x - 1, y - 1, dark);
  img.setWrap(x + 1, y - 1, dark);
  img.setWrap(x - 1, y - 2, light);
  img.setWrap(x + 1, y - 2, light);
  img.setWrap(x, y - 2, light);
}

/** Soft irregular blob, wrapped. */
function patch(img: Img, rng: Rng, c: RGBA, r: number): void {
  const cx = rng.range(0, TILE);
  const cy = rng.range(0, TILE);
  for (let y = -r - 1; y <= r + 1; y++) {
    for (let x = -r - 1; x <= r + 1; x++) {
      const d = Math.hypot(x, y * 1.2) + rng.range(-0.6, 0.6);
      if (d < r) img.setWrap(cx + x, cy + y, c);
    }
  }
}

function dash(img: Img, x: number, y: number, len: number, c: RGBA): void {
  for (let k = 0; k < len; k++) img.setWrap(x + k, y, c);
}

const PAINTERS: Record<(typeof GROUND_TYPES)[number], Painter> = {
  grass(img, rng) {
    // Mostly flat lawn with a few small tufts: calm enough that houses and people read clearly.
    img.fill(hex('#5e9b3f'));
    speckle(img, rng, 0.025, hex('#58933b'));
    speckle(img, rng, 0.02, hex('#64a244'));
    const tufts = rng.int(1, 3);
    for (let i = 0; i < tufts; i++) tuft(img, rng.int(0, 16), rng.int(0, 16), hex('#4f8a36'), hex('#6dab4a'));
  },
  forest(img, rng) {
    img.fill(hex('#4b7a3a'));
    patch(img, rng, hex('#436f34'), 3);
    speckle(img, rng, 0.08, hex('#3e6830'));
    speckle(img, rng, 0.05, hex('#6b6a3c'));
    speckle(img, rng, 0.03, hex('#7a5e3a'));
    blades(img, rng, 4, hex('#3d6a2f'), hex('#5d8c44'));
  },
  dry(img, rng) {
    img.fill(hex('#b0a45a'));
    speckle(img, rng, 0.1, hex('#a69a52'));
    blades(img, rng, 10, hex('#958a48'), hex('#c8bc72'));
    speckle(img, rng, 0.03, hex('#8c8a50'));
  },
  sand(img, rng) {
    img.fill(hex('#d8c690'));
    speckle(img, rng, 0.08, hex('#cdb982'));
    speckle(img, rng, 0.05, hex('#e4d4a2'));
    for (let i = 0; i < 2; i++) dash(img, rng.int(0, 16), rng.int(0, 16), rng.int(3, 6), hex('#ccb780'));
    speckle(img, rng, 0.012, hex('#a8957a'));
  },
  rock(img, rng) {
    img.fill(hex('#7d7872'));
    speckle(img, rng, 0.12, hex('#75706a'));
    speckle(img, rng, 0.06, hex('#88837c'));
    for (let i = 0; i < 2; i++) {
      let x = rng.int(0, 16);
      let y = rng.int(0, 16);
      const len = rng.int(4, 8);
      for (let k = 0; k < len; k++) {
        img.setWrap(x, y, hex('#5c5753'));
        img.setWrap(x, y - 1, hex('#958f87'));
        x += rng.next() < 0.7 ? 1 : 0;
        y += rng.next() < 0.4 ? (rng.next() < 0.5 ? 1 : -1) : 0;
      }
    }
  },
  snow(img, rng) {
    img.fill(hex('#e8eef4'));
    speckle(img, rng, 0.07, hex('#dbe4ee'));
    for (let i = 0; i < 3; i++) dash(img, rng.int(0, 16), rng.int(0, 16), rng.int(2, 5), hex('#d2dce8'));
    speckle(img, rng, 0.02, hex('#ffffff'));
  },
  tundra(img, rng) {
    img.fill(hex('#9c9a78'));
    patch(img, rng, hex('#8b9262'), 2.5);
    patch(img, rng, hex('#a5a282'), 2);
    speckle(img, rng, 0.08, hex('#8f8d6c'));
    speckle(img, rng, 0.04, hex('#b4af86'));
  },
  mud(img, rng) {
    img.fill(hex('#5d6040'));
    patch(img, rng, hex('#4b5036'), 2.5);
    speckle(img, rng, 0.08, hex('#666a46'));
    blades(img, rng, 4, hex('#4e5a34'), hex('#6e7a46'));
  },
  water(img, rng) {
    img.fill(hex('#3f7fb5'));
    speckle(img, rng, 0.05, hex('#3b78ac'));
    for (let i = 0; i < 3; i++) {
      const x = rng.int(0, 16);
      const y = rng.int(0, 16);
      const len = rng.int(3, 5);
      dash(img, x, y, len, hex('#5b9acb'));
      dash(img, x + 1, y + 1, len - 1, hex('#37709f'));
    }
  },
  path(img, rng) {
    // Packed sand: flat, a light grain and the odd pebble.
    img.fill(hex('#b89a6a'));
    speckle(img, rng, 0.04, hex('#ae9062'));
    speckle(img, rng, 0.03, hex('#c4a878'));
    if (rng.next() < 0.6) {
      const x = rng.int(0, 16);
      const y = rng.int(0, 16);
      img.setWrap(x, y, hex('#9a7e56'));
      img.setWrap(x + 1, y, hex('#a68a5e'));
      img.setWrap(x, y - 1, hex('#ccb284'));
    }
  },
  cobble(img, rng) {
    img.fill(hex('#77726a'));
    for (let row = 0; row < 4; row++) {
      let x = rng.int(0, 4);
      const end = x + TILE;
      while (x < end) {
        const wd = Math.min(end - x, rng.int(3, 7));
        const body = hex(rng.next() < 0.3 ? '#a6a196' : rng.next() < 0.5 ? '#969186' : '#9e998e');
        for (let dx = 0; dx < wd - 1; dx++) {
          img.setWrap(x + dx, row * 4, hex('#b4afa4'));
          img.setWrap(x + dx, row * 4 + 1, body);
          img.setWrap(x + dx, row * 4 + 2, dx === wd - 2 ? hex('#8a857b') : body);
        }
        x += wd;
      }
    }
  },
  soil(img, rng) {
    img.fill(hex('#6e4e34'));
    for (let y = 0; y < TILE; y++) {
      if (y % 4 === 3) dash(img, 0, y, TILE, hex('#573c27'));
      else if (y % 4 === 0) dash(img, 0, y, TILE, hex('#80603e'));
    }
    speckle(img, rng, 0.07, hex('#644630'));
    speckle(img, rng, 0.03, hex('#8c6a46'));
  },
};

/** Atlas: one row per ground type, VARIANTS columns. */
export function makeTerrainAtlas(): Img {
  const atlas = new Img(TILE * VARIANTS, TILE * GROUND_TYPES.length);
  GROUND_TYPES.forEach((type, row) => {
    for (let v = 0; v < VARIANTS; v++) {
      const tile = new Img(TILE, TILE);
      PAINTERS[type](tile, new Rng(`${type}:${v}`));
      atlas.copy(tile, v * TILE, row * TILE);
    }
  });
  return atlas;
}
