import type { Stored } from '../play/Storage';

/** Pixel-art icons: one string per row, one character per pixel, '.' is transparent. */
const ICON_COLORS: Record<string, string> = {
  k: '#3a2a1c', y: '#f4cf3a', Y: '#fff2a0', o: '#d49a1c', g: '#4f9a3a', G: '#8ac35a',
  w: '#f6ecda', W: '#ffffff', s: '#d6c3a4', b: '#4a9be0', B: '#b2ddff', d: '#2f6fb0',
  r: '#c8483c', R: '#e8705c', n: '#8c6644', N: '#a88458', m: '#5a4030', p: '#f2c8a0', c: '#3c78c8', i: '#8a8e98', I: '#c8ccd4',
  P: '#d89a6a', q: '#e070c0', Q: '#f6a8e0',
};
const ICONS: Record<string, readonly string[]> = {
  lemon: ['.......gg.', '....kkkgk.', '..kkYyyyk.', '.kYYyyyyyk', 'kYyyyyyyok', 'kyyyyyyyok', '.kyyyyyook', '.kkyyoook.', '...kkkkk..'],
  sugar: ['..kkkk..', '.koooook', '..kkkk..', '.kWWWWk.', 'kWWWWWsk', 'kWWWWWsk', 'kWWWWWsk', 'kWWWWssk', '.kssssk.', '..kkkk..'],
  water: ['...kk...', '...kbk..', '..kbbk..', '..kBbbk.', '.kBbbbk.', '.kBbbbdk', 'kBbbbbdk', 'kbbbbddk', '.kbdddk.', '..kkkk..'],
  cup: ['kkkkkkkk', 'kWwwwwWk', 'kyyyyyyk', 'kYyyyyok', 'kYyyyyok', 'kyyyyyok', '.kyyyok.', '.kyyyok.', '.kooook.', '.kkkkkk.'],
  stand: ['kkkkkkkkkk', 'kywywywywk', 'kywywywywk', '.k......k.', '.k......k.', 'kkkkkkkkkk', 'knnwwwwnnk', 'knwwyywwnk', 'knnwwwwnnk', 'kkkkkkkkkk'],
  person: ['...kkkk...', '..kmmmmk..', '..kppppk..', '..kpkpkp..', '...kppk...', '..krrrrk..', '.krrrrrrk.', '.kprrrrpk.', '..kcccck..', '..kk..kk..'],
  crate: ['kkkkkkkkkk', 'kNNNNNNNNk', 'knnnnnnnnk', 'kNkNNNNkNk', 'knnknnknnk', 'kNNNkkNNNk', 'knnknnknnk', 'kNkNNNNkNk', 'knnnnnnnnk', 'kkkkkkkkkk'],
  basket: ['...kkkk...', '..k....k..', '.k......k.', 'kkkkkkkkkk', 'kyyGyyoyyk', 'knNnNnNnNk', 'kNnNnNnNnk', 'knNnNnNnNk', '.kNnNnNnk.', '..kkkkkk..'],
  coin: ['..kkkkk...', '.kYYyyok..', 'kYyykyyok.', 'kyykkkyok.', 'kyyykyyok.', 'kyykkkyok.', 'kyyykyyok.', '.kyyyyok..', '..kkkkk...'],
  // L / D: the drink (light / dark), set per recipe.
  bottle: ['...kkkk...', '...knnk...', '...kkkk...', '...kWsk...', '..kWwwsk..', '.kWwwwwsk.', 'kWLLLLLLDk', 'kWLLLLLLDk', 'kLLLLLLLDk', 'kLLLLLLDDk', '.kLLLLDDk.', '..kkkkkk..'],
  pitcher: [
    '..kkkkkkkkkk....', '.kWWWWWWWWWWk...', '..kWwwwwwwwsk...', '..kWYYyyyyysk...', '.kWYyyyyyyyyskk.', '.kWYyyGGyyyysk.k', '.kWyyyGyyyyysk.k',
    '.kWyyyyyyyyysk.k', '.kWyyyyyyyyosk.k', '.kWyyyyyyyyoskk.', '.kWoyyyyyyoosk..', '..kWooooooosk...', '...kkkkkkkkk....',
  ],
  medal: ['.kRk..kRk.', '.kRrkkrRk.', '..kRrrRk..', '...kyyk...', '..kYyyok..', '.kYyYyyok.', '.kyYYYyok.', '.kyyYyyok.', '..kyyyok..', '...kkkk...'],
  coins: ['...kkkkk..', '..kYYyyok.', '..kkkkkkk.', '.kYYyyyok.', 'kkkkkkkkk.', 'kYYyyyyok.', 'kyyyyyyok.', 'kkkkkkkkk.', 'kYyyyyyok.', '.kkkkkkk..'],
  bulb: ['..kkkk..', '.kYYYyk.', 'kYYyyyyk', 'kYyyyyok', 'kyyyyyok', '.kyyyok.', '..kook..', '..kiik..', '..kIIk..', '...kk...'],
  grid: ['kkk.kkk', 'kkk.kkk', 'kkk.kkk', '.......', 'kkk.kkk', 'kkk.kkk', 'kkk.kkk'],
  list: ['kk.kkkkk', 'kk.kkkkk', '........', 'kk.kkkkk', 'kk.kkkkk', '........', 'kk.kkkkk', 'kk.kkkkk'],
  pin: ['..kkkk..', '.krRRrk.', 'krRWWrrk', 'krRWWrrk', 'krrrrrrk', '.krrrrk.', '..krrk..', '...kk...'],
  star: ['.....k.....', '....kyk....', '....kYk....', 'kkkkyYykkkk', 'kYYyyyyyyok', '.kyyyyyyok.', '..kyyyyyk..', '.kyyokyyok.', '.kyok.kook.', '.kkk...kkk.'],
  arm: ['...kkk....', '..kpppk...', '..kpPpk...', '...kpk.kk.', '...kpkkppk', '..kpppppPk', '.kpppppPk.', 'kpppppPk..', 'kPPPPPk...', '.kkkkk....'],
  flask: ['..kkkkk..', '...kWk...', '...kwk...', '...kwk...', '..kwwwk..', '.kwQQQwk.', 'kwQqqqqwk', 'kQqqqqqqk', 'kqqqqqqqk', '.kkkkkkk.'],
  crown: ['k....k....k', 'kk..kyk..kk', 'kyk.kyk.kyk', 'kyykyyykyyk', 'kyyyyRyyyyk', 'kyyyyyyyyok', 'koooooooook', 'kkkkkkkkkkk'],
  info: ['..kkkkk..', '.k.....k.', 'k...k...k', 'k.......k', 'k...k...k', 'k...k...k', 'k...k...k', '.k.....k.', '..kkkkk..'],
  chart: ['.......kkk', '.......kGk', '....kkkkGk', '....kGkkGk', '.kkkkGkkGk', '.kGkkGkkGk', '.kGkkGkkGk', '.kgkkgkkgk', 'kkkkkkkkkk'],
  grip: ['ii.ii', 'ii.ii', '.....', 'ii.ii', 'ii.ii', '.....', 'ii.ii', 'ii.ii'],
  heart: ['.kk.kk.', 'kRrkRrk', 'kRrrrrk', 'krrrrrk', '.krrrk.', '..krk..', '...k...'],
  lock: ['..kkkk..', '.k....k.', '.k....k.', 'kkkkkkkk', 'kNNNNNNk', 'kNNkkNNk', 'kNNkkNNk', 'kNNNNNNk', 'kkkkkkkk'],
  hammer: ['.kkkkkk...', 'kIIIIIIk..', 'kiiiiiik..', '.kkkknk...', '....knk...', '....knk...', '....knk...', '....knk...', '....knk...', '....kkk...'],
};

/** An icon as inline SVG; `colors` overrides palette letters (e.g. the colour of a drink), `cls` is an extra CSS class. */
export function icon(name: string, scale = 2, colors: Record<string, string> = {}, cls = ''): string {
  const rows = ICONS[name];
  const w = Math.max(...rows.map((r) => r.length));
  let rects = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = colors[row[x]] ?? ICON_COLORS[row[x]];
      if (c) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`;
    }
  });
  return `<svg class="lh-icon${cls ? ` ${cls}` : ''}" width="${w * scale}" height="${rows.length * scale}" viewBox="0 0 ${w} ${rows.length}" shape-rendering="crispEdges">${rects}</svg>`;
}
export const ICON_HTML: Record<string, string> = Object.fromEntries(Object.keys(ICONS).map((k) => [k, icon(k)]));
export const ITEM_ICON: Record<Stored, string> = { lemons: 'lemon', sugar: 'sugar', water: 'water', cup: 'cup' };
