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
// Grown-ups (the customers) and kids (the business) must never be mixed up: grown-ups are tall, with a small head,
// a neck, long arms and long legs; kids are small, with a big round head on a short body and a cap.

const HEAD_SHORT = [
  '...HHHH...',
  '..HHHHHH..',
  '..HSSSSH..',
  '..SESSES..',
  '..SSSSSS..',
  '...SSSS...',
  '....SS....',
];
/** Short hair with a moustache. */
const HEAD_MOUSTACHE = [
  '...HHHH...',
  '..HHHHHH..',
  '..HSSSSH..',
  '..SESSES..',
  '..SHHHHS..',
  '...SSSS...',
  '....SS....',
];
/** Short hair with glasses. */
const HEAD_GLASSES = [
  '...HHHH...',
  '..HHHHHH..',
  '..HSSSSH..',
  '..LELLEL..',
  '..SSSSSS..',
  '...SSSS...',
  '....SS....',
];
const BODY_PANTS = ['..CCCCCC..', '.CCCCCCCC.', '.CCCCCCCC.', '.CCCCCCCC.', '.SCCCCCCS.', '.S.PPPP.S.'];
const LEGS_PANTS = {
  a: ['...PPPP...', '...P..P...', '...P..P...', '...P..P...', '...P..P...', '..BB..BB..'],
  b: ['...PPPP...', '...P..P...', '...P...P..', '..P....P..', '..P....BB.', '.BB.......'],
};

const HEAD_LONG = [
  '...HHHH...',
  '..HHHHHH..',
  '.HHSSSSHH.',
  '.HSESSESH.',
  '.HSSSSSSH.',
  '.HHSSSSHH.',
  '.HH.SS.HH.',
];
const BODY_SKIRT = ['..CCCCCC..', '.CCCCCCCC.', '.CCCCCCCC.', '.SCCCCCCS.', '.SCCCCCCS.', '..PPPPPP..', '..PPPPPP..', '.PPPPPPPP.', '.PPPPPPPP.'];
const LEGS_SKIRT = {
  a: ['...S..S...', '...S..S...', '..BB..BB..'],
  b: ['...S..S...', '...S...S..', '..BB...BB.'],
};

const HEAD_KID = [
  '...HHHH...',
  '..HHHHHH..',
  '..HHHHHHH.',
  '..SSSSSS..',
  '..SESSES..',
  '..SSSSSS..',
  '...SSSS...',
];
/** A kid without a cap: short hair. */
const HEAD_KID_SHORT = [
  '...HHHH...',
  '..HHHHHH..',
  '..HHHHHH..',
  '..HSSSSH..',
  '..SESSES..',
  '..SSSSSS..',
  '...SSSS...',
];
/** A kid with long hair. */
const HEAD_KID_LONG = [
  '...HHHH...',
  '..HHHHHH..',
  '.HHHHHHHH.',
  '.HSSSSSSH.',
  '.HSESSESH.',
  '.HSSSSSSH.',
  '.H.SSSS.H.',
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

/**
 * Mum: a grown-up in a long purple dress and a white apron, hair in a bun, frowning. Walking (a, b), from behind
 * on a ladder (climb), and with a paintbrush raised (paint).
 */
const MUM_HEAD = ['....HH....', '...HHHH...', '..HHHHHH..', '..HKSSKH..', '..SESSES..', '..SSKKSS..', '...SSSS...', '....SS....'];
const MUM_BODY = [
  '..CCCCCC..', '.CCAAAACC.', '.CCAAAACC.', '.CCAAAACC.', '.SCAAAACS.', '.S.AAAA.S.',
  '..CCCCCC..', '..CCCCCC..', '.CCCCCCCC.', '.CCCCCCCC.',
];
const MUM_LEGS = { a: ['...S..S...', '...S..S...', '..BB..BB..'], b: ['...S..S...', '...S...S..', '..BB...BB.'] };
const MUM_CLIMB = [
  '....HH....', '...HHHH...', '..HHHHHH..', 'S.HHHHHH.S', 'S.HHHHHH.S', 'S..HHHH..S', 'C...SS...C', 'CCCCCCCCCC',
  '.CCCCCCCC.', '.CCCAACCC.', '.CCCCCCCC.', '..CCCCCC..', '..CCCCCC..', '.CCCCCCCC.', '.CCCCCCCC.',
  '...S..S...', '...S..S...', '..BB..BB..',
];
const MUM_PAINT = [
  '....HH...W.', '...HHHH..W.', '..HHHHHH.n.', '..HKSSKH.n.', '..SESSES.S.', '..SSKKSS.S.', '...SSSS..S.', '....SS...S.',
  '..CCCCCCCS.', '.CCAAAACC..', '.CCAAAACC..', '.CCAAAACC..', '.SCAAAAC...', '.S.AAAA....',
  '..CCCCCC...', '..CCCCCC...', '.CCCCCCCC..', '.CCCCCCCC..',
  '...S..S....', '...S..S....', '..BB..BB...',
];

/** A figure without a shadow under it (for someone up a ladder or on a roof). */
function figure(name: string, rows: readonly string[], pal: Palette): Sprite {
  const body = art(rows, pal);
  rimShade(body);
  const img = outlined(body);
  return { name, img, ax: img.w / 2, ay: img.h - 1 };
}

const SKIN = ['#f2c8a0', '#e0a878', '#b87a50', '#8a5a3a'].map((h) => hex(h));
const HAIR = ['#3a2a1c', '#6e4a2a', '#c89a4a', '#8a8a90', '#1e1e24', '#a8482c'].map((h) => hex(h));
const SHIRT = ['#c8483c', '#3c78c8', '#48a05a', '#e0b040', '#8a58b8', '#e8e4d8', '#d87a3c', '#3ca0a0'].map((h) => hex(h));
const LOWER = ['#3a4a6a', '#5a4a3a', '#2e2e36', '#6a3a4a'].map((h) => hex(h));
const SHOE = hex('#2a2024');
const LENS = hex('#d8ecf4');
const EYE = hex('#1a1216');

/** Number of villager looks: sprites `person_<i>_a` (standing) and `person_<i>_b` (mid-step). */
export const PERSON_LOOKS = 8;

/**
 * The kids who come looking for work, sprites `helper_<i>_a` and `_b`: cap or hair (`hair` colours either), skin, shirt
 * and trousers. Keep the count in step with `STAFF.looks` in src/game/play/balance.ts.
 */
const HELPERS = [
  { head: HEAD_KID, hair: '#3f8f4a', skin: 2, shirt: '#5fb35a', pants: '#6a4a2e' },
  { head: HEAD_KID, hair: '#3c6ac8', skin: 0, shirt: '#e8e4d8', pants: '#3a4a6a' },
  { head: HEAD_KID_LONG, hair: '#6e4a2a', skin: 1, shirt: '#e07a9a', pants: '#3a4a6a' },
  { head: HEAD_KID_SHORT, hair: '#1e1e24', skin: 3, shirt: '#e0b040', pants: '#5a4a3a' },
  { head: HEAD_KID_LONG, hair: '#a8482c', skin: 0, shirt: '#3ca0a0', pants: '#2e2e36' },
  { head: HEAD_KID, hair: '#c8483c', skin: 3, shirt: '#8a58b8', pants: '#3a4a6a' },
  { head: HEAD_KID_SHORT, hair: '#c89a4a', skin: 1, shirt: '#3c78c8', pants: '#5a4a3a' },
  { head: HEAD_KID_LONG, hair: '#1e1e24', skin: 2, shirt: '#d87a3c', pants: '#6a3a4a' },
];

/**
 * The girl next door, who sneaks out at night to salt the cups on the stand. She must be known at a glance: ginger
 * pigtails with pink bows sticking out, a grin, a pink nightgown to her ankles, bare feet on tiptoe.
 */
export const GIRL_HEAD = [
  '.....HHHH.....',
  '....HHHHHH....',
  '.RR.HHHHHH.RR.',
  '.RRHHSSSSHHRR.',
  '..HHSESSESHH..',
  '.HH.SSSSSS.HH.',
  '.H...SKKS...H.',
  '.....SSSS.....',
];
const GIRL_GOWN = ['....CCCCCC....', '...SCCCCCCS...', '....CCCCCC....', '....CCCCCC....', '...CCCCCCCC...'];
/** Her dress by day: shorter than the nightgown. */
const GIRL_DRESS = ['....CCCCCC....', '...SCCCCCCS...', '....CCCCCC....', '...CCCCCCCC...'];
const GIRL_TIPTOE ={ a: ['.....S..S.....', '.....B..B.....'], b: ['....S....S....', '....B....B....'] };

/** Pixel letters for the bubbles with words in them, 3 wide (the ! 1) and 5 high. */
const LETTERS: Record<string, string[]> = {
  B: ['KK.', 'K.K', 'KK.', 'K.K', 'KK.'],
  L: ['K..', 'K..', 'K..', 'K..', 'KKK'],
  E: ['KKK', 'K..', 'KK.', 'K..', 'KKK'],
  H: ['K.K', 'K.K', 'KKK', 'K.K', 'K.K'],
  I: ['KKK', '.K.', '.K.', '.K.', 'KKK'],
  '!': ['K', 'K', 'K', '.', 'K'],
};

/** A speech bubble with a word in it, in `ink`. */
function wordBubble(name: string, word: string, ink: string): Sprite {
  const glyphs = [...word].map((c) => LETTERS[c]);
  const textW = glyphs.reduce((w, g) => w + g[0].length, 0) + glyphs.length - 1;
  const W = textW + 4;
  const H = 9;
  const body = new Img(W, H + 3);
  const white = hex('#fbf8f0');
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const corner = (x === 0 || x === W - 1) && (y === 0 || y === H - 1);
      if (!corner) body.set(x, y, white);
    }
  }
  const mid = Math.floor(W / 2);
  for (const [x, y] of [[mid - 1, H], [mid, H], [mid + 1, H], [mid, H + 1]]) body.set(x, y, white);
  let x = 2;
  for (const g of glyphs) {
    body.draw(art(g, { K: hex(ink) }), x, 2);
    x += g[0].length + 1;
  }
  const img = outlined(body, hex('#3a3238'));
  return { name, img, ax: Math.floor(img.w / 2), ay: img.h };
}

/** The girl next door's colours: hair, bows, skin, nightgown, bare feet, eyes, grin. */
export const GIRL: Palette = { H: hex('#d8642c'), R: hex('#e83c78'), S: SKIN[0], C: hex('#f4a8c8'), B: SKIN[1], E: EYE, K: OUTLINE };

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

/** A ladder against a wall that faces east: the rails 6 pixels apart, the south one 3 pixels lower, rungs between. */
function sideLadder(): Sprite {
  const H = 34;
  const img = new Img(8, H + 3);
  const rail = hex('#7a5232');
  const rung = hex('#a8784a');
  for (let y = 0; y < H; y++) {
    img.set(6, y, rail);
    img.set(1, y + 3, rail);
  }
  for (let y = 2; y < H; y += 4) for (let x = 2; x <= 5; x++) img.set(x, y + Math.round((6 - x) / 2), rung);
  return { name: 'ladder', img, ax: 4, ay: img.h };
}

/** All gameplay sprites. */
export function makePeople(): Sprite[] {
  const s: Sprite[] = [];
  for (let i = 0; i < PERSON_LOOKS; i++) {
    const long = i % 2 === 1;
    const pal: Palette = { H: HAIR[(i * 5 + 1) % HAIR.length], S: SKIN[(i * 3) % SKIN.length], C: SHIRT[i % SHIRT.length], P: LOWER[(i * 3 + 1) % LOWER.length], B: SHOE, E: EYE, L: LENS };
    const head = long ? HEAD_LONG : i % 4 === 0 ? HEAD_MOUSTACHE : i % 4 === 2 ? HEAD_GLASSES : HEAD_SHORT;
    const body = long ? BODY_SKIRT : BODY_PANTS;
    const legs = long ? LEGS_SKIRT : LEGS_PANTS;
    s.push(person(`person_${i}_a`, [...head, ...body, ...legs.a], pal));
    s.push(person(`person_${i}_b`, [...head, ...body, ...legs.b], pal));
  }
  // The player: a kid with a yellow cap.
  const kid: Palette = { H: hex('#f2cf4a'), S: SKIN[0], C: hex('#e8503c'), P: hex('#3a5a9a'), B: SHOE, E: EYE };
  s.push(person('kid_a', [...HEAD_KID, ...BODY_KID, ...LEGS_KID.a], kid));
  s.push(person('kid_b', [...HEAD_KID, ...BODY_KID, ...LEGS_KID.b], kid));
  // The kids looking for work: built like the kid, each their own.
  HELPERS.forEach((h, i) => {
    const pal: Palette = { H: hex(h.hair), S: SKIN[h.skin], C: hex(h.shirt), P: hex(h.pants), B: SHOE, E: EYE };
    s.push(person(`helper_${i}_a`, [...h.head, ...BODY_KID, ...LEGS_KID.a], pal));
    s.push(person(`helper_${i}_b`, [...h.head, ...BODY_KID, ...LEGS_KID.b], pal));
  });

  const mum: Palette = {
    H: hex('#6e4a2a'), S: SKIN[0], C: hex('#8a58b8'), A: hex('#f2ede0'), P: hex('#8a58b8'), B: SHOE, E: EYE, K: OUTLINE,
    W: hex('#fbf7ec'), n: hex('#a8784a'),
  };
  s.push(person('mum_a', [...MUM_HEAD, ...MUM_BODY, ...MUM_LEGS.a], mum));
  s.push(person('mum_b', [...MUM_HEAD, ...MUM_BODY, ...MUM_LEGS.b], mum));
  s.push(figure('mum_climb', MUM_CLIMB, mum));
  s.push(figure('mum_paint', MUM_PAINT, mum));

  for (const [name, icon] of Object.entries(ICONS)) s.push(bubble(`bubble_${name}`, icon));
  // A customer with a salted cup, and the girl next door hearing about it.
  s.push(wordBubble('bubble_bleh', 'BLEH!', '#4a8a2a'));
  s.push(wordBubble('bubble_giggle', 'HIHI', '#d83c78'));

  s.push(person('neighbour_a', [...GIRL_HEAD, ...GIRL_GOWN, ...GIRL_TIPTOE.a], GIRL));
  s.push(person('neighbour_b', [...GIRL_HEAD, ...GIRL_GOWN, ...GIRL_TIPTOE.b], GIRL));
  const salt: Palette = { W: hex('#f4f4f0'), s: hex('#c8ccd4'), g: hex('#8a8e98') };
  s.push(tiny('salt_shaker', ['.gg.', 'WWWW', 'WssW', 'WWWW', 'WWWW'], salt));
  s.push(tiny('salt_grains', ['W..W', '.W..', 'W.W.', '..W.'], salt));
  // Her night of stealing: a coin from the money box in her hand.
  s.push(tiny('stolen_coin', ['.yy.', 'yYYy', 'yYYy', '.yy.'], { y: hex('#c8901c'), Y: hex('#f4d040') }));
  // The day after, out for sweets in a dress and shoes, and a lollipop in her front yard.
  const girlByDay: Palette = { ...GIRL, C: hex('#f2c84a'), B: SHOE };
  s.push(person('neighbour_day_a', [...GIRL_HEAD, ...GIRL_DRESS, ...GIRL_TIPTOE.a], girlByDay));
  s.push(person('neighbour_day_b', [...GIRL_HEAD, ...GIRL_DRESS, ...GIRL_TIPTOE.b], girlByDay));
  s.push(tiny('lollipop', ['.rr.', 'rwrr', 'rrwr', '.rr.', '..s.', '..s.', '..s.'], { r: hex('#e83c78'), w: hex('#fbe0ec'), s: hex('#f4f4f0') }));
  // Her trail: small bare feet, left and right.
  const mud: Palette = { f: [92, 66, 44, 150] };
  s.push(tiny('footprint_l', ['.f', 'ff', 'ff', '.f'], mud));
  s.push(tiny('footprint_r', ['f.', 'ff', 'ff', 'f.'], mud));
  // A salty cup thrown down: on its side in a puddle of lemonade.
  s.push(
    tiny('spilled_cup', ['....WWWW...', '..yYWYYWy..', '.yYYWWWWYy.', 'yYYYYYYYYYy', '.yyyyyyyyy.'], { W: hex('#e8f4f8'), Y: hex('#f4dc4a', 200), y: hex('#c8a82c', 160) }),
  );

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
  // Mum has had enough of Sam taking her sugar: a sign with the sugar bag crossed out, and a mousetrap baited with a
  // sugar cube in front of her door.
  // Mum's ladder against the east end of the house (seen side-on, so the rungs slope): it stays there once she used it.
  s.push(sideLadder());
  s.push(
    tiny(
      'mousetrap',
      [
        '.........SS.',
        '..GGGGGG.Ss.',
        '..G....G.ss.',
        'KKKKKKKKKKKK',
        'KWWWWWWWWWWK',
        'KwwwwwwwwwwK',
        '.KKKKKKKKKK.',
      ],
      { ...goods, S: hex('#ffffff'), s: hex('#cfc8bc') },
    ),
  );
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
