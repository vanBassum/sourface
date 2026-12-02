/**
 * Generates the pixel-art assets in src/assets (deterministic: same code = same files).
 *   npm run assets
 * Outputs: terrain.png/json (ground tiles, incl. village roads) and sprites.png/json (vegetation, rocks, village buildings and props).
 * Any of these files can later be replaced by hand-made or AI-made art with the same layout/names.
 */
import { writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { makeBuildings } from './assets/buildings.ts';
import { makeDecor } from './assets/decor.ts';
import { makePeople } from './assets/people.ts';
import { encodePng } from './assets/png.ts';
import { Img } from './assets/raster.ts';
import { makeSprites } from './assets/sprites.ts';
import { GROUND_TYPES, TILE, VARIANTS, makeTerrainAtlas } from './assets/terrain.ts';

const out = (name: string): string => fileURLToPath(new URL(`../src/assets/${name}`, import.meta.url));

/** Sprites sit on an 8px grid with ≥ 8px spacing so mipmaps up to level 3 never bleed. */
const CELL = 8;
const ATLAS_W = 256;

function writeImage(name: string, img: Img): void {
  writeFileSync(out(name), encodePng(img.w, img.h, img.data));
}

// --- terrain ---
const terrain = makeTerrainAtlas();
writeImage('terrain.png', terrain);
writeFileSync(out('terrain.json'), JSON.stringify({ tileSize: TILE, variants: VARIANTS, types: GROUND_TYPES }, null, 2) + '\n');

// --- sprites: simple shelf packing ---
const sprites = [...makeSprites(), ...makeBuildings(), ...makeDecor(), ...makePeople()].sort((a, b) => b.img.h - a.img.h || a.name.localeCompare(b.name));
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
const manifest: Record<string, { x: number; y: number; w: number; h: number; ax: number; ay: number }> = {};
sprites.forEach((s, i) => {
  const p = placed[i];
  atlas.copy(s.img, p.x, p.y);
  manifest[s.name] = { x: p.x, y: p.y, w: s.img.w, h: s.img.h, ax: s.ax, ay: s.ay };
});
writeImage('sprites.png', atlas);
const sorted = Object.fromEntries(Object.entries(manifest).sort(([a], [b]) => a.localeCompare(b)));
writeFileSync(out('sprites.json'), JSON.stringify({ sprites: sorted }, null, 2) + '\n');

console.log(`terrain ${terrain.w}x${terrain.h}, sprites ${atlas.w}x${atlas.h} (${sprites.length})`);
