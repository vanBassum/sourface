import type { Activity, DaySummary } from '../play/Lemonade';

export interface GameHudActions {
  /** 0 = pause. */
  setSpeed(speed: number): void;
  changePrice(steps: number): void;
  changeRecipe(steps: number): void;
  changeHours(which: 'open' | 'close', steps: number): void;
}

/** What the HUD shows; plain values, so it only touches the page when something changed. */
export interface GameHudView {
  day: number;
  minutes: number;
  speed: number;
  money: number;
  lemons: number;
  sugar: number;
  water: number;
  cups: number;
  price: number;
  recipeSugar: number;
  sold: number;
  revenue: number;
  /** Opening hours, minutes since midnight, and whether the stand is open now. */
  openAt: number;
  closeAt: number;
  open: boolean;
}

const SPEEDS: readonly [number, string][] = [[0, '❚❚'], [1, '1×'], [2, '2×'], [4, '4×']];

/** Pixel-art icons: one string per row, one character per pixel, '.' is transparent. */
const ICON_COLORS: Record<string, string> = {
  k: '#3a2a1c', y: '#f4cf3a', Y: '#fff2a0', o: '#d49a1c', g: '#4f9a3a',
  w: '#f6ecda', W: '#ffffff', s: '#d6c3a4', b: '#4a9be0', B: '#b2ddff', d: '#2f6fb0',
};
const ICONS: Record<string, readonly string[]> = {
  lemon: [
    '.......gg.',
    '....kkkgk.',
    '..kkYyyyk.',
    '.kYYyyyyyk',
    'kYyyyyyyok',
    'kyyyyyyyok',
    '.kyyyyyook',
    '.kkyyoook.',
    '...kkkkk..',
  ],
  sugar: [
    '..kkkk..',
    '.koooook',
    '..kkkk..',
    '.kWWWWk.',
    'kWWWWWsk',
    'kWWWWWsk',
    'kWWWWWsk',
    'kWWWWssk',
    '.kssssk.',
    '..kkkk..',
  ],
  water: [
    '...kk...',
    '...kbk..',
    '..kbbk..',
    '..kBbbk.',
    '.kBbbbk.',
    '.kBbbbdk',
    'kBbbbbdk',
    'kbbbbddk',
    '.kbdddk.',
    '..kkkk..',
  ],
  cup: [
    'kkkkkkkk',
    'kWwwwwWk',
    'kyyyyyyk',
    'kYyyyyok',
    'kYyyyyok',
    'kyyyyyok',
    '.kyyyok.',
    '.kyyyok.',
    '.kooook.',
    '.kkkkkk.',
  ],
};

function icon(name: string, scale = 2): string {
  const rows = ICONS[name];
  const w = Math.max(...rows.map((r) => r.length));
  let rects = '';
  rows.forEach((row, y) => {
    for (let x = 0; x < row.length; x++) {
      const c = ICON_COLORS[row[x]];
      if (c) rects += `<rect x="${x}" y="${y}" width="1" height="1" fill="${c}"/>`;
    }
  });
  return `<svg class="lh-icon" width="${w * scale}" height="${rows.length * scale}" viewBox="0 0 ${w} ${rows.length}" shape-rendering="crispEdges">${rects}</svg>`;
}

const CSS = `
.lh { position: fixed; color: #3a2a1c; font: 600 16px/1.5 ui-rounded, 'Segoe UI', system-ui, sans-serif; user-select: none; }
.lh-panel { top: 14px; left: 14px; padding: 12px 18px 12px; min-width: 300px; background: #fbefd2; border: 4px solid #4a2f1e; border-radius: 12px; box-shadow: inset 0 0 0 3px #f6dfae, 0 4px 0 #2e1d12; }
.lh-row { display: flex; align-items: center; gap: 10px; white-space: nowrap; }
.lh-row + .lh-row { margin-top: 4px; }
.lh-grow { flex: 1; }
.lh-money { font-size: 28px; font-weight: 800; margin: 2px 0 4px; }
.lh-item { font-size: 18px; }
.lh-icon { width: 26px; flex: none; display: block; }
.lh-count { font-weight: 800; min-width: 32px; text-align: right; }
.lh-sep { height: 0; margin: 8px 0 6px; border-top: 2px solid #d9bf8c; }
.lh-dim { opacity: 0.7; font-size: 13px; }
.lh button { font: inherit; font-weight: 800; min-width: 30px; height: 28px; padding: 0 7px; color: inherit; background: #f6c94a; border: 3px solid #4a2f1e; border-radius: 7px; box-shadow: inset 0 -3px 0 #d79e24; cursor: pointer; }
.lh button:hover { background: #fbdc72; }
.lh button:active { box-shadow: inset 0 3px 0 #d79e24; }
.lh button.on { background: #6a462c; color: #fbefd2; box-shadow: inset 0 -3px 0 #4a2f1e; }
.lh-value { display: inline-block; min-width: 72px; text-align: center; font-weight: 800; }
.lh-bottom { left: 50%; bottom: 28px; transform: translateX(-50%); text-align: center; pointer-events: none; }
.lh-toast { display: inline-block; padding: 5px 14px; background: #fff; border: 3px solid #6a462c; border-radius: 10px; transition: opacity 0.4s; }
.lh-badge { padding: 0 8px; border-radius: 6px; font-size: 13px; font-weight: 800; color: #fbefd2; background: #a8432f; }
.lh-badge.on { background: #4f8a36; }
.lh-kid { transform: translate(-50%, -100%); padding: 2px 9px 4px; font-size: 13px; white-space: nowrap; background: #fbefd2; border: 3px solid #4a2f1e; border-radius: 8px; box-shadow: 0 2px 0 #2e1d12; pointer-events: none; }
.lh-bar { height: 6px; margin-top: 2px; background: #e3cf9e; border-radius: 3px; overflow: hidden; }
.lh-bar > i { display: block; height: 100%; background: #6fae3e; }
.lh-help { left: 12px; bottom: 10px; color: #fff; text-shadow: 0 1px 2px #000; font-size: 12px; opacity: 0.8; pointer-events: none; }
.lh-summary { top: 50%; left: 50%; transform: translate(-50%, -50%); padding: 18px 28px; text-align: center; background: #fbf3d8; border: 3px solid #6a462c; border-radius: 12px; box-shadow: 0 4px 0 #4a2f1e; pointer-events: none; transition: opacity 0.6s; }
.lh-summary h2 { margin: 0 0 6px; font-size: 20px; }
`;

export function formatMoney(cents: number): string {
  return `€ ${(cents / 100).toFixed(2).replace('.', ',')}`;
}

function formatTime(minutes: number): string {
  const m = Math.floor(minutes);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

/** The lemonade game's interface: money, stock, price, recipe, opening hours, clock and speed; what the kid does; messages. */
export class GameHud {
  private readonly style: HTMLStyleElement;
  private readonly panel: HTMLDivElement;
  private readonly bottom: HTMLDivElement;
  private readonly help: HTMLDivElement;
  private readonly summary: HTMLDivElement;
  /** Label above the kid: what they are doing, with a progress bar. */
  private readonly kid: HTMLDivElement;
  private readonly kidBar: HTMLElement;
  private shownProgress = -2;
  private readonly fields = new Map<string, HTMLElement>();
  private readonly shown = new Map<string, string>();
  private readonly speedButtons = new Map<number, HTMLButtonElement>();
  private toastTimer = 0;
  private summaryTimer = 0;

  constructor(actions: GameHudActions, parent: HTMLElement = document.body) {
    this.style = document.createElement('style');
    this.style.textContent = CSS;
    document.head.append(this.style);

    this.panel = document.createElement('div');
    this.panel.className = 'lh lh-panel';
    this.panel.innerHTML = `
      <div class="lh-row"><b data-f="clock"></b><span class="lh-badge" data-f="badge"></span><span class="lh-grow"></span><span data-f="speeds"></span></div>
      <div class="lh-row lh-money" data-f="money"></div>
      ${(
        [
          ['lemon', 'Citroenen', 'lemons'],
          ['sugar', 'Suiker', 'sugar'],
          ['water', 'Water', 'water'],
          ['cup', 'Limonade', 'cups'],
        ] as const
      )
        .map(([ic, label, f]) => `<div class="lh-row lh-item">${icon(ic)}${label}<span class="lh-grow"></span><span class="lh-count" data-f="${f}"></span></div>`)
        .join('')}
      <div class="lh-sep"></div>
      <div class="lh-row">Prijs per glas<span class="lh-grow"></span><button data-a="price-">−</button><span class="lh-value" data-f="price"></span><button data-a="price+">+</button></div>
      <div class="lh-row">Suiker per kan<span class="lh-grow"></span><button data-a="recipe-">−</button><span class="lh-value" data-f="recipe"></span><button data-a="recipe+">+</button></div>
      <div class="lh-row">Open vanaf<span class="lh-grow"></span><button data-a="open-">−</button><span class="lh-value" data-f="openAt"></span><button data-a="open+">+</button></div>
      <div class="lh-row">Dicht om<span class="lh-grow"></span><button data-a="close-">−</button><span class="lh-value" data-f="closeAt"></span><button data-a="close+">+</button></div>
      <div class="lh-row lh-dim" data-f="today"></div>`;
    this.bottom = document.createElement('div');
    this.bottom.className = 'lh lh-bottom';
    this.bottom.innerHTML = `<span class="lh-toast" data-f="toast" style="opacity:0"></span>`;
    this.kid = document.createElement('div');
    this.kid.className = 'lh lh-kid';
    this.kid.innerHTML = `<div data-f="activity"></div><div class="lh-bar"><i></i></div>`;
    this.kidBar = this.kid.querySelector('.lh-bar') as HTMLElement;
    this.help = document.createElement('div');
    this.help.className = 'lh lh-help';
    this.help.textContent = 'Slepen / WASD camera · scroll zoom · − / + prijs · [ / ] suiker · spatie pauze · 1 2 3 snelheid · M kaart';
    this.summary = document.createElement('div');
    this.summary.className = 'lh lh-summary';
    this.summary.style.opacity = '0';
    parent.append(this.kid, this.panel, this.bottom, this.help, this.summary);

    for (const root of [this.panel, this.bottom, this.kid]) {
      for (const el of root.querySelectorAll<HTMLElement>('[data-f]')) this.fields.set(el.dataset.f ?? '', el);
    }
    const speeds = this.fields.get('speeds');
    for (const [speed, label] of SPEEDS) {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.marginLeft = '3px';
      this.bind(b, () => actions.setSpeed(speed));
      this.speedButtons.set(speed, b);
      speeds?.append(b);
    }
    const handlers: Record<string, () => void> = {
      'price-': () => actions.changePrice(-1),
      'price+': () => actions.changePrice(1),
      'recipe-': () => actions.changeRecipe(-1),
      'recipe+': () => actions.changeRecipe(1),
      'open-': () => actions.changeHours('open', -1),
      'open+': () => actions.changeHours('open', 1),
      'close-': () => actions.changeHours('close', -1),
      'close+': () => actions.changeHours('close', 1),
    };
    for (const b of this.panel.querySelectorAll<HTMLButtonElement>('[data-a]')) this.bind(b, handlers[b.dataset.a ?? '']);
  }

  /** Buttons never take keyboard focus: the keys belong to the game. */
  private bind(button: HTMLButtonElement, action: () => void): void {
    button.tabIndex = -1;
    button.addEventListener('pointerdown', (e) => e.preventDefault());
    button.addEventListener('click', action);
  }

  private set(field: string, text: string): void {
    if (this.shown.get(field) === text) return;
    this.shown.set(field, text);
    const el = this.fields.get(field);
    if (el) el.textContent = text;
  }

  setVisible(visible: boolean): void {
    const display = visible ? '' : 'none';
    for (const el of [this.panel, this.bottom, this.help, this.summary, this.kid]) el.style.display = display;
  }

  update(v: GameHudView, seconds: number): void {
    this.set('clock', `Dag ${v.day} · ${formatTime(v.minutes)}`);
    this.set('money', formatMoney(v.money));
    this.set('lemons', String(v.lemons));
    this.set('sugar', String(v.sugar));
    this.set('water', String(v.water));
    this.set('cups', String(v.cups));
    this.set('price', formatMoney(v.price));
    this.set('recipe', String(v.recipeSugar));
    this.set('today', `Vandaag: ${v.sold} verkocht · ${formatMoney(v.revenue)}`);
    this.set('openAt', formatTime(v.openAt));
    this.set('closeAt', formatTime(v.closeAt));
    this.set('badge', v.open ? 'Open' : 'Gesloten');
    this.fields.get('badge')?.classList.toggle('on', v.open);
    for (const [speed, b] of this.speedButtons) b.classList.toggle('on', speed === v.speed);

    if (this.toastTimer > 0 && (this.toastTimer -= seconds) <= 0) (this.fields.get('toast') as HTMLElement).style.opacity = '0';
    if (this.summaryTimer > 0 && (this.summaryTimer -= seconds) <= 0) this.summary.style.opacity = '0';
  }

  /** Puts the kid's label at screen point (x, y) in CSS pixels: the bottom centre of the label. */
  setActivity(activity: Activity, x: number, y: number): void {
    this.set('activity', activity.text);
    this.kid.style.left = `${Math.round(x)}px`;
    this.kid.style.top = `${Math.round(y)}px`;
    const p = activity.progress === null ? -1 : Math.round(activity.progress * 100);
    if (p === this.shownProgress) return;
    this.shownProgress = p;
    this.kidBar.style.display = p < 0 ? 'none' : '';
    (this.kidBar.firstElementChild as HTMLElement).style.width = `${Math.max(0, p)}%`;
  }

  toast(text: string): void {
    const el = this.fields.get('toast');
    if (!el) return;
    el.textContent = text;
    el.style.opacity = '1';
    this.toastTimer = 3;
  }

  showSummary(s: DaySummary): void {
    const lines = [`${s.sold} bekers verkocht`, `${formatMoney(s.revenue)} verdiend`];
    if (s.pricey > 0) lines.push(`${s.pricey}× te duur gevonden`);
    if (s.angry > 0) lines.push(`${s.angry} boze ${s.angry === 1 ? 'klant' : 'klanten'}`);
    this.summary.innerHTML = `<h2>Dag ${s.day} zit erop</h2>${lines.join('<br>')}`;
    this.summary.style.opacity = '1';
    this.summaryTimer = 6;
  }

  dispose(): void {
    for (const el of [this.style, this.panel, this.bottom, this.help, this.summary, this.kid]) el.remove();
  }
}
