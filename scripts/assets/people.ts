/**
 * Pixel-art sprites for the lemonade game: villagers, the player's kid, thought bubbles and small overlays.
 * Drawn from character maps; names are the contract with src/game/play.
 */
import { type RGBA, Img, hex, shadow } from './raster.ts';
import type { Sprite } from './sprites.ts';

type Palette = Record<string, RGBA>;

const OUTLINE = hex('#1a1216');

/** Turns rows of characters into an image; '.' (and unknown characters) stay transparent. */
function art(rows: readonly string[], pal: Palette): Img {
  const img = new Img(rows[0].length, rows.length);
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = pal[row[x]];
      if (c) img.set(x, y, c);
    }
  });
  return img;
}

/** Darkens pixels whose right neighbour is empty: a cheap rim shadow. */
function rimShade(img: Img): void {
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (img.alpha(x, y) === 0 || img.alpha(x + 1, y) !== 0) continue;
      const c = img.get(x, y);
      img.set(x, y, [c[0] * 0.75, c[1] * 0.75, c[2] * 0.75, 255]);
    }
  }
}

/** Copy of `src` with a 1px outline around its silhouette (the result is 2px wider and taller). */
function outlined(src: Img, colour: RGBA = OUTLINE): Img {
  const out = new Img(src.w + 2, src.h + 2);
  for (let y = 0; y < out.h; y++) {
    for (let x = 0; x < out.w; x++) {
      const sx = x - 1;
      const sy = y - 1;
      if (src.alpha(sx, sy) > 0) out.set(x, y, src.get(sx, sy));
      else if (src.alpha(sx - 1, sy) > 0 || src.alpha(sx + 1, sy) > 0 || src.alpha(sx, sy - 1) > 0 || src.alpha(sx, sy + 1) > 0) out.set(x, y, colour);
    }
  }
  return out;
}

// --- people ---

const HEAD_SHORT = [
  '...HHHH...',
  '..HHHHHH..',
  '..HHHHHH..',
  '..HSSSSH..',
  '..SESSES..',
  '..SSSSSS..',
  '...SSSS...',
];
const BODY_PANTS = ['..CCCCCC..', '.CCCCCCCC.', '.CCCCCCCC.', '.SCCCCCCS.', '..CCCCCC..', '..PPPPPP..'];
const LEGS_PANTS = { a: ['..PP..PP..', '..PP..PP..', '..BB..BB..'], b: ['..PP..PP..', '..PP..BB..', '..BB......'] };

const HEAD_LONG = [
  '...HHHH...',
  '..HHHHHH..',
  '.HHHHHHHH.',
  '.HHSSSSHH.',
  '.HSESSESH.',
  '.HSSSSSSH.',
  '.H.SSSS.H.',
];
const BODY_SKIRT = ['..CCCCCC..', '.CCCCCCCC.', '.SCCCCCCS.', '..CCCCCC..', '..PPPPPP..', '.PPPPPPPP.'];
const LEGS_SKIRT = { a: ['...S..S...', '...S..S...', '...B..B...'], b: ['...S..S...', '...S..B...', '...B......'] };

const HEAD_KID = [
  '...HHHH...',
  '..HHHHHH..',
  '..HHHHHHH.',
  '..SSSSSS..',
  '..SESSES..',
  '..SSSSSS..',
  '...SSSS...',
];
const BODY_KID = ['..CCCCCC..', '.SCCCCCCS.', '..CCCCCC..'];
const LEGS_KID = { a: ['..PP..PP..', '..BB..BB..'], b: ['..PP..BB..', '..BB......'] };

function person(name: string, rows: readonly string[], pal: Palette): Sprite {
  const body = art(rows, pal);
  rimShade(body);
  const o = outlined(body);
  const img = new Img(o.w, o.h + 1);
  shadow(img, o.w / 2, o.h - 1, 4.5, 1.6, 70);
  img.draw(o);
  return { name, img, ax: o.w / 2, ay: o.h - 1 };
}

const SKIN = ['#f2c8a0', '#e0a878', '#b87a50', '#8a5a3a'].map((h) => hex(h));
const HAIR = ['#3a2a1c', '#6e4a2a', '#c89a4a', '#8a8a90', '#1e1e24', '#a8482c'].map((h) => hex(h));
const SHIRT = ['#c8483c', '#3c78c8', '#48a05a', '#e0b040', '#8a58b8', '#e8e4d8', '#d87a3c', '#3ca0a0'].map((h) => hex(h));
const LOWER = ['#3a4a6a', '#5a4a3a', '#2e2e36', '#6a3a4a'].map((h) => hex(h));
const SHOE = hex('#2a2024');
const EYE = hex('#1a1216');

/** Number of villager looks: sprites `person_<i>_a` (standing) and `person_<i>_b` (mid-step). */
export const PERSON_LOOKS = 8;

// --- thought bubbles ---

const ICON_PAL: Palette = {
  R: hex('#d83c3c'), r: hex('#8c2428'), w: hex('#f8b0b0'),
  Y: hex('#f4d040'), K: hex('#2a2024'),
  G: hex('#7cb84a'), T: hex('#e87a98'),
  A: hex('#e05038'),
  O: hex('#e0a830'), o: hex('#f8e078'), X: hex('#d02828'),
  B: hex('#3c8cd8'), b: hex('#a8d8f8'),
};

const ICONS: Record<string, string[]> = {
  love: ['.RR...RR.', 'RwRR.RRRR', 'RwRRRRRRR', 'RRRRRRRRR', '.RRRRRRr.', '..RRRRr..', '...RRr...', '....r....', '.........'],
  happy: ['..YYYYY..', '.YYYYYYY.', 'YYKYYYKYY', 'YYKYYYKYY', 'YYYYYYYYY', 'YKYYYYYKY', 'YYKKKKKYY', '.YYYYYYY.', '..YYYYY..'],
  yuck: ['..GGGGG..', '.GGGGGGG.', 'GKKGGGKKG', 'GGKGGGKGG', 'GGGGGGGGG', 'GGKKKKKGG', 'GGKTTTKGG', '.GGTTTGG.', '..GGGGG..'],
  angry: ['..AAAAA..', '.AAAAAAA.', 'AKKAAAKKA', 'AAKKAKKAA', 'AAKAAAKAA', 'AAAAAAAAA', 'AAKKKKKAA', '.AKAAAKA.', '..AAAAA..'],
  pricey: ['X.OOOOO.X', '.XOOOOOX.', 'OOXoooXOO', 'OOoXoXoOO', 'OOooXooOO', 'OOoXoXoOO', 'OOXoooXOO', '.XOOOOOX.', 'X.OOOOO.X'],
  thirsty: ['....B....', '....B....', '...BBB...', '...BbB...', '..BBbBB..', '.BBBBbBB.', '.BBBBbBB.', '.BBBBBBB.', '..BBBBB..'],
  wait: ['.........', '.........', '.........', '.........', 'KK.KK.KK.', 'KK.KK.KK.', '.........', '.........', '.........'],
  tired: ['.....KKKK', '.......K.', '......K..', '.....KKKK', 'KKKK.....', '..K......', '.K.......', 'KKKK.....', '.........'],
};

function bubble(name: string, icon: readonly string[]): Sprite {
  const W = 13;
  const H = 11;
  const body = new Img(W, H + 3);
  const white = hex('#fbf8f0');
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const corner = (x === 0 || x === W - 1) && (y === 0 || y === H - 1);
      if (!corner) body.set(x, y, white);
    }
  }
  // Tail.
  for (const [x, y] of [[5, H], [6, H], [7, H], [6, H + 1]]) body.set(x, y, white);
  body.draw(art(icon, ICON_PAL), 2, 1);
  const img = outlined(body, hex('#3a3238'));
  return { name, img, ax: Math.floor(img.w / 2), ay: img.h };
}

function tiny(name: string, rows: readonly string[], pal: Palette): Sprite {
  const img = art(rows, pal);
  return { name, img, ax: Math.floor(img.w / 2), ay: img.h };
}

/** All gameplay sprites. */
export function makePeople(): Sprite[] {
  const s: Sprite[] = [];
  for (let i = 0; i < PERSON_LOOKS; i++) {
    const long = i % 2 === 1;
    const pal: Palette = { H: HAIR[(i * 5 + 1) % HAIR.length], S: SKIN[(i * 3) % SKIN.length], C: SHIRT[i % SHIRT.length], P: LOWER[(i * 3 + 1) % LOWER.length], B: SHOE, E: EYE };
    const head = long ? HEAD_LONG : HEAD_SHORT;
    const body = long ? BODY_SKIRT : BODY_PANTS;
    const legs = long ? LEGS_SKIRT : LEGS_PANTS;
    s.push(person(`person_${i}_a`, [...head, ...body, ...legs.a], pal));
    s.push(person(`person_${i}_b`, [...head, ...body, ...legs.b], pal));
  }
  // The player: a kid with a yellow cap.
  const kid: Palette = { H: hex('#f2cf4a'), S: SKIN[0], C: hex('#e8503c'), P: hex('#3a5a9a'), B: SHOE, E: EYE };
  s.push(person('kid_a', [...HEAD_KID, ...BODY_KID, ...LEGS_KID.a], kid));
  s.push(person('kid_b', [...HEAD_KID, ...BODY_KID, ...LEGS_KID.b], kid));

  for (const [name, icon] of Object.entries(ICONS)) s.push(bubble(`bubble_${name}`, icon));

  const glass: Palette = { W: hex('#e8f4f8'), g: hex('#a8d0e0'), Y: hex('#f4dc4a'), L: hex('#fbee7a'), y: hex('#c8a82c') };
  s.push(tiny('pitcher', ['WWWW..', 'WggWW.', 'WYYW.W', 'WYYWW.', 'WYYW..', 'WYYW..', 'WWWW..'], glass));
  s.push(tiny('cup', ['WYW', 'WYW', 'WYW', '.W.'], glass));
  s.push(tiny('lemon', ['LY.', 'YYy', '.yy'], glass));
  s.push(tiny('pitcher_big', ['WWWWW...', 'WgggWW..', 'WYYYW.W.', 'WYYYW..W', 'WYYYWWW.', 'WYYYW...', 'WYYYW...', 'WWWWW...'], glass));
  s.push(tiny('spoon', ['k', 'k', 'k', 'k', 'K'], { k: hex('#c8ccd4'), K: hex('#8a8e98') }));

  // Things carried and stored.
  const goods: Palette = {
    K: OUTLINE, w: hex('#7a5232'), W: hex('#a8784a'), y: hex('#f4dc4a'), Y: hex('#fbee7a'), o: hex('#c8a82c'),
    s: hex('#f4f0e8'), S: hex('#cfc8bc'), g: hex('#8a8e98'), G: hex('#c8ccd4'), b: hex('#4a8cc8'), B: hex('#8fc8ec'),
  };
  s.push(tiny('carry_bucket', ['GKKKKG', 'gBBbbg', 'gbbbbg', 'gbbbbg', '.gggg.'], goods));
  s.push(tiny('carry_basket', ['.W..W..', 'KYyYyoK', 'KwWwWwK', 'KwWwWwK', '.KKKKK.'], goods));
  s.push(tiny('carry_sack', ['.KK.', 'KssK', 'sssS', 'sssS', 'SSSS'], goods));
  s.push(tiny('carry_crate', ['.YysY..', 'KKKKKKK', 'KWwWwWK', 'KwWwWwK', 'KKKKKKK'], goods));
  s.push(tiny('sugar_bag', ['.KK.', 'KssK', 'sssS', 'sssS', 'sssS', 'SSSS'], goods));
  s.push(tiny('water_bucket', ['GKKKKG', 'gBBbbg', 'gbbbbg', 'gbbbbg', 'gbbbbg', '.gggg.'], goods));
  // A board on a post: the stand is closed.
  s.push(tiny('sign_closed', ['KKKKKKKK', 'KrrrrrrK', 'KrsssssK', 'KrrrrrrK', 'KKKKKKKK', '...ww...', '...ww...', '...ww...'], { ...goods, r: hex('#c8483c') }));
  // A pool of lamp light (soft, see-through).
  const glow = new Img(40, 20);
  for (let y = 0; y < glow.h; y++) {
    for (let x = 0; x < glow.w; x++) {
      const d = Math.hypot((x + 0.5 - 20) / 20, (y + 0.5 - 10) / 10);
      if (d < 1) glow.set(x, y, [255, 214, 120, Math.round(110 * (1 - d) ** 1.5)]);
    }
  }
  s.push({ name: 'glow', img: glow, ax: 20, ay: 10 });
  return s;
}
