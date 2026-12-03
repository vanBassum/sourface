/**
 * Generates the pixel-art assets in src/assets (deterministic: same code = same files).
 *   npm run assets
 * Outputs: terrain.png/json (ground tiles, incl. village roads) and sprites.png/json (vegetation, rocks, village buildings and props),
 * plus sprites_depth.png: the depth of every sprite pixel, so buildings and people can be sorted per pixel.
 * Any of these files can later be replaced by hand-made or AI-made art with the same layout/names.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeBuildings } from './assets/buildings.ts';
import { makeDecor } from './assets/decor.ts';
import { makeIso } from './assets/iso-models.ts';
import { makePeople } from './assets/people.ts';
import { encodePng } from './assets/png.ts';
import { Img } from './assets/raster.ts';
import { type Sprite, makeSprites } from './assets/sprites.ts';
import { GROUND_TYPES, TILE, VARIANTS, makeTerrainAtlas } from './assets/terrain.ts';

const out = (name: string): string => fileURLToPath(new URL(`../src/assets/${name}`, import.meta.url));

/** Sprites sit on an 8px grid with ≥ 8px spacing so mipmaps up to level 3 never bleed. */
const CELL = 8;
const ATLAS_W = 1024;

function writeImage(name: string, img: Img): void {
  writeFileSync(out(name), encodePng(img.w, img.h, img.data));
}

// --- terrain ---
const terrain = makeTerrainAtlas();
writeImage('terrain.png', terrain);
writeFileSync(out('terrain.json'), JSON.stringify({ tileSize: TILE, variants: VARIANTS, types: GROUND_TYPES }, null, 2) + '\n');

// --- sprites: simple shelf packing ---
const sprites = [...makeSprites(), ...makeBuildings(), ...makeDecor(), ...makePeople(), ...makeIso()].sort((a, b) => b.img.h - a.img.h || a.name.localeCompare(b.name));
const roundUp = (v: number): number => Math.ceil(v / CELL) * CELL;
const placed: { x: number; y: number }[] = [];
let x = 0;
let y = 0;
let shelf = 0;
for (const s of sprites) {
  const w = roundUp(s.img.w) + CELL;
  if (x + w > ATLAS_W) {
    x = 0;
    y += shelf;
    shelf = 0;
  }
  placed.push({ x, y });
  x += w;
  shelf = Math.max(shelf, roundUp(s.img.h) + CELL);
}
const atlas = new Img(ATLAS_W, roundUp(y + shelf));
const depth = new Img(atlas.w, atlas.h);
depth.fill([128, 0, 0, 255]);
const manifest: Record<string, { x: number; y: number; w: number; h: number; ax: number; ay: number }> = {};
const seen = new Set<string>();
sprites.forEach((s, i) => {
  if (seen.has(s.name)) throw new Error(`Sprite ${s.name} is made twice`);
  seen.add(s.name);
  const p = placed[i];
  atlas.copy(s.img, p.x, p.y);
  writeDepth(s, p.x, p.y);
  manifest[s.name] = { x: p.x, y: p.y, w: s.img.w, h: s.img.h, ax: s.ax, ay: s.ay };
});
writeImage('sprites.png', atlas);
writeImage('sprites_depth.png', depth);

/**
 * Depth of each opaque pixel in art pixels nearer the viewer than the sprite's anchor, as 16 bits in red and green
 * (1/8 pixel steps around 32768); blue 255 marks a pixel that has a depth. A flat sprite stands upright at its
 * anchor, so a pixel h rows above the anchor is h nearer. Soft pixels (shadows) get none: they never hide anything.
 */
function writeDepth(s: Sprite, x0: number, y0: number): void {
  for (let y = 0; y < s.img.h; y++) {
    for (let x = 0; x < s.img.w; x++) {
      const a = s.img.alpha(x, y);
      const d = s.depth ? s.depth[y * s.img.w + x] : a >= 128 ? s.ay - y : Number.NaN;
      if (a === 0 || Number.isNaN(d)) continue;
      const v = Math.max(0, Math.min(65535, Math.round(d * 8) + 32768));
      depth.set(x0 + x, y0 + y, [v >> 8, v & 255, 255, 255]);
    }
  }
}
const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(out('sprites.json'), JSON.stringify({ width: atlas.w, height: atlas.h, sprites: sorted }, null, 2) + '\n');

console.log(`terrain ${terrain.w}x${terrain.h}, sprites ${atlas.w}x${atlas.h} (${sprites.length})`);
