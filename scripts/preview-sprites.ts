/**
 * Development aid: draws the named sprites side by side on grass, scaled up, to look at them without the game.
 *   node --experimental-strip-types scripts/preview-sprites.ts <out.png> <name> [name...]
 */
import { writeFileSync } from 'node:fs';
import { makeBuildings } from './assets/buildings.ts';
import { makeDecor } from './assets/decor.ts';
import { makeIso } from './assets/iso-models.ts';
import { makePeople } from './assets/people.ts';
import { encodePng } from './assets/png.ts';
import { Img } from './assets/raster.ts';
import { makeSprites } from './assets/sprites.ts';

const [out, ...names] = process.argv.slice(2);
const all = new Map([...makeSprites(), ...makeBuildings(), ...makeDecor(), ...makePeople(), ...makeIso()].map((s) => [s.name, s]));
const picked = names.map((n) => {
  const s = all.get(n);
  if (!s) throw new Error(`No sprite ${n}`);
  return s;
});
const SCALE = 3;
const PAD = 8;
const w = picked.reduce((sum, s) => sum + s.img.w + PAD, PAD);
const h = Math.max(...picked.map((s) => s.img.h)) + 2 * PAD;
const sheet = new Img(w, h);
sheet.fill([104, 150, 64, 255]);
let x = PAD;
for (const s of picked) {
  sheet.draw(s.img, x, h - PAD - s.img.h);
  x += s.img.w + PAD;
}
const big = new Img(w * SCALE, h * SCALE);
for (let y = 0; y < big.h; y++) for (let x2 = 0; x2 < big.w; x2++) big.set(x2, y, sheet.get(Math.floor(x2 / SCALE), Math.floor(y / SCALE)));
writeFileSync(out, encodePng(big.w, big.h, big.data));
