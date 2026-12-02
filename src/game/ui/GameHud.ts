import { ITEM_SIZE, JUGS, LEMON_MINUTES, MUM, RECIPE, UPGRADES, type UpgradeId } from '../play/balance';
import { BOUGHT, type Bought, ITEMS, type Item, type Lemonade, type Ledger, type Place, type Store, type Villager, stockTotal } from '../play/Lemonade';
import { FLAVOURS, type Flavour, type PresetId, type Recipe, sameRecipe, tasteOf } from '../play/Recipe';
import type { Stored } from '../play/Storage';

/** The menus of the toolbar, plus windows about one thing in the world. */
export type WindowId = 'stand' | 'recipe' | 'people' | 'stock' | 'market' | 'finances' | 'build' | 'villager';

const MENUS: readonly [WindowId, string, string][] = [
  ['stand', 'Stand', 'stand'],
  ['recipe', 'Recipe', 'cup'],
  ['people', 'People', 'person'],
  ['stock', 'Stock', 'crate'],
  ['market', 'Market', 'basket'],
  ['finances', 'Finances', 'coin'],
  ['build', 'Build', 'hammer'],
];

const SPEEDS: readonly [number, string][] = [[0, '❚❚'], [1, '1×'], [2, '2×'], [4, '4×']];

/** Pixel-art icons: one string per row, one character per pixel, '.' is transparent. */
const ICON_COLORS: Record<string, string> = {
  k: '#3a2a1c', y: '#f4cf3a', Y: '#fff2a0', o: '#d49a1c', g: '#4f9a3a', G: '#8ac35a',
  w: '#f6ecda', W: '#ffffff', s: '#d6c3a4', b: '#4a9be0', B: '#b2ddff', d: '#2f6fb0',
  r: '#c8483c', R: '#e8705c', n: '#8c6644', N: '#a88458', m: '#5a4030', p: '#f2c8a0', c: '#3c78c8', i: '#8a8e98', I: '#c8ccd4',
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
  hammer: ['.kkkkkk...', 'kIIIIIIk..', 'kiiiiiik..', '.kkkknk...', '....knk...', '....knk...', '....knk...', '....knk...', '....knk...', '....kkk...'],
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
const ICON_HTML = Object.fromEntries(Object.keys(ICONS).map((k) => [k, icon(k)]));
const ITEM_ICON: Record<Stored, string> = { lemons: 'lemon', sugar: 'sugar', water: 'water', cup: 'cup' };
const ITEM_LABEL: Record<Stored, string> = { lemons: 'Lemons', sugar: 'Sugar', water: 'Water', cup: 'Cups' };
const ITEM_ONE: Record<Stored, string> = { lemons: 'A lemon', sugar: 'A bag of sugar', water: 'A bucket of water', cup: 'A cup of lemonade' };
/** The flavour each ingredient brings. */
const FLAVOUR_OF: Record<Item, Flavour> = { lemons: 'sour', sugar: 'sweet', water: 'light' };
const TOO_MUCH: Record<Flavour, string> = { sour: 'Too sour', sweet: 'Too sweet', light: 'Too watery' };
const PRESETS: readonly [PresetId, string, string][] = [
  ['balanced', 'Balanced', 'cup'],
  ['sourer', 'Sourer', 'lemon'],
  ['sweeter', 'Sweeter', 'sugar'],
  ['lighter', 'Lighter', 'water'],
];
const recipeText = (r: Recipe): string => `${r.lemons} lemons, ${r.sugar} sugar, ${r.water} water`;

const CSS = `
.lh { position: fixed; color: #3a2a1c; font: 600 15px/1.45 ui-rounded, 'Segoe UI', system-ui, sans-serif; user-select: none; }
.lh-box { background: #fbefd2; border: 4px solid #4a2f1e; border-radius: 12px; box-shadow: inset 0 0 0 3px #f6dfae, 0 4px 0 #2e1d12; }
.lh-top { top: 12px; left: 50%; transform: translateX(-50%); display: flex; align-items: center; gap: 14px; padding: 6px 14px; white-space: nowrap; }
.lh-money { font-size: 24px; font-weight: 800; min-width: 110px; }
.lh-clock { font-weight: 800; min-width: 150px; }
.lh-row { display: flex; align-items: center; gap: 8px; white-space: nowrap; }
.lh-row + .lh-row { margin-top: 4px; }
.lh-grow { flex: 1; }
.lh-icon { width: 22px; flex: none; display: block; }
.lh-count { font-weight: 800; min-width: 28px; text-align: right; }
.lh-sep { height: 0; margin: 8px 0 6px; border-top: 2px solid #d9bf8c; }
.lh-dim { opacity: 0.7; font-size: 13px; }
.lh-warn { color: #a8432f; font-weight: 800; }
.lh-grid { position: relative; margin: 4px 0 2px; box-sizing: content-box; background-color: #ead3a2; border: 3px solid #4a2f1e; border-radius: 4px;
  background-image: linear-gradient(to right, #c4a06a 1px, transparent 1px), linear-gradient(to bottom, #c4a06a 1px, transparent 1px); background-size: 28px 28px; }
.lh-it { position: absolute; box-sizing: border-box; display: flex; align-items: center; justify-content: center; border: 2px solid; border-radius: 3px; box-shadow: inset 0 0 0 1px rgba(255,255,255,0.45); }
.lh-it.lemons { background: #f7e78e; border-color: #b8902a; }
.lh-it.sugar { background: #f6f1e6; border-color: #a0937a; }
.lh-it.water { background: #a9d5f2; border-color: #3a74aa; }
.lh-it.cup { background: #fdf3cf; border-color: #c08a2a; }
.lh-it .lh-icon { width: 18px; }
.lh-it.water .lh-icon { width: 34px; }
.lh button { font: inherit; font-weight: 800; min-width: 28px; height: 26px; padding: 0 7px; color: inherit; background: #f6c94a; border: 3px solid #4a2f1e; border-radius: 7px; box-shadow: inset 0 -3px 0 #d79e24; cursor: pointer; }
.lh button:hover { background: #fbdc72; }
.lh button:active { box-shadow: inset 0 3px 0 #d79e24; }
.lh button:disabled { opacity: 0.45; cursor: default; }
.lh button.on { background: #6a462c; color: #fbefd2; box-shadow: inset 0 -3px 0 #4a2f1e; }
.lh-value { display: inline-block; min-width: 64px; text-align: center; font-weight: 800; }
.lh-badge { padding: 0 8px; border-radius: 6px; font-size: 13px; font-weight: 800; color: #fbefd2; background: #a8432f; }
.lh-badge.on { background: #4f8a36; }
.lh-tools { left: 50%; bottom: 12px; transform: translateX(-50%); display: flex; gap: 6px; padding: 6px; }
.lh-tools button { height: auto; display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 5px 8px 4px; min-width: 70px; font-size: 13px; }
.lh-tools .lh-icon { width: 24px; }
.lh-win { top: 74px; left: 14px; width: 360px; max-height: calc(100vh - 170px); overflow-y: auto; padding: 10px 16px 12px; }
.lh-win h2 { margin: 0 0 6px; font-size: 19px; display: flex; align-items: center; gap: 8px; }
.lh-win h3 { margin: 8px 0 4px; font-size: 15px; }
.lh-win table { width: 100%; border-collapse: collapse; font-size: 14px; }
.lh-win td, .lh-win th { padding: 1px 4px; text-align: right; }
.lh-win td:first-child, .lh-win th:first-child { text-align: left; }
.lh-win th { font-size: 12px; opacity: 0.7; }
.lh-close { margin-left: auto; line-height: 1; }
.lh-meter { flex: 1; height: 9px; min-width: 80px; background: #e3cf9e; border-radius: 4px; overflow: hidden; }
.lh-meter > i { display: block; height: 100%; background: #6fae3e; }
.lh-meter.bad > i { background: #d0703c; }
.lh-meter.sour > i { background: #e8c228; }
.lh-meter.sweet > i { background: #cfc4ae; }
.lh-meter.light > i { background: #4a9be0; }
.lh-recipe { display: inline-flex; align-items: center; gap: 2px; font-weight: 800; }
.lh-recipe .lh-icon { width: 14px; margin-left: 4px; }
.lh-presets { display: grid; grid-template-columns: 1fr 1fr; gap: 6px; margin: 4px 0; }
.lh-presets button { height: 32px; display: flex; align-items: center; justify-content: center; gap: 6px; }
.lh-presets .lh-icon { width: 16px; }
.lh-card { padding: 6px 8px; margin: 6px 0; background: #fff6df; border: 2px solid #d9bf8c; border-radius: 8px; }
.lh-bottom { left: 50%; bottom: 96px; transform: translateX(-50%); text-align: center; pointer-events: none; }
.lh-toast { display: inline-block; padding: 5px 14px; background: #fff; border: 3px solid #6a462c; border-radius: 10px; transition: opacity 0.4s; }
.lh-kid { transform: translate(-50%, -100%); padding: 2px 9px 4px; font-size: 13px; white-space: nowrap; background: #fbefd2; border: 3px solid #4a2f1e; border-radius: 8px; box-shadow: 0 2px 0 #2e1d12; pointer-events: none; }
.lh-bar { height: 6px; margin-top: 2px; background: #e3cf9e; border-radius: 3px; overflow: hidden; }
.lh-bar > i { display: block; height: 100%; background: #6fae3e; }
.lh-help { left: 12px; bottom: 10px; max-width: calc(50vw - 300px); color: #fff; text-shadow: 0 1px 2px #000; font-size: 12px; opacity: 0.8; pointer-events: none; }
.lh-summary { top: 50%; left: 50%; transform: translate(-50%, -50%); padding: 18px 28px; text-align: center; pointer-events: none; transition: opacity 0.6s; }
.lh-summary h2 { margin: 0 0 6px; font-size: 20px; }
`;

export function formatMoney(cents: number): string {
  const sign = cents < 0 ? '−' : '';
  return `${sign}$${(Math.abs(cents) / 100).toFixed(2)}`;
}

function formatTime(minutes: number): string {
  const m = Math.floor(minutes);
  return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
}

const CELL = 28;

/** A store as its grid, inventory style: every lemon, bag and bucket on the cells it takes. */
function gridHtml(store: Store): string {
  const items = store.items.map((p) => {
    const { w, h } = ITEM_SIZE[p.item];
    const box = `left:${p.x * CELL}px;top:${p.y * CELL}px;width:${w * CELL + 1}px;height:${h * CELL + 1}px`;
    const what = p.recipe ? `${ITEM_ONE[p.item]}: ${recipeText(p.recipe)}` : ITEM_ONE[p.item];
    return `<span class="lh-it ${p.item}" style="${box}" title="${what}">${ICON_HTML[ITEM_ICON[p.item]]}</span>`;
  });
  return `<div class="lh-grid" style="width:${store.w * CELL + 1}px;height:${store.h * CELL + 1}px">${items.join('')}</div>`;
}

/** A bar; `kind` true colours it as bad, a string is a CSS class for its colour. */
function meter(fraction: number, kind: boolean | string = false): string {
  const p = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
  const cls = kind === true ? ' bad' : typeof kind === 'string' ? ` ${kind}` : '';
  return `<span class="lh-meter${cls}"><i style="width:${p}%"></i></span>`;
}

/** A recipe in a few icons: lemons, sugar and water per small jug. */
function recipeHtml(r: Recipe): string {
  return `<span class="lh-recipe" title="${recipeText(r)} per small jug">${ITEMS.map((i) => `${ICON_HTML[ITEM_ICON[i]]}${r[i]}`).join('')}</span>`;
}

const percent = (fraction: number): string => `${Math.round(fraction * 100)}%`;

function stars(n: number): string {
  return '★'.repeat(n) + '☆'.repeat(5 - n);
}

const btn = (action: string, label: string, enabled = true): string => `<button data-a="${action}"${enabled ? '' : ' disabled'}>${label}</button>`;
const stepper = (action: string, value: string): string => `${btn(`${action}:-1`, '−')}<span class="lh-value">${value}</span>${btn(`${action}:1`, '+')}`;
const row = (...cells: string[]): string => `<div class="lh-row">${cells.join('')}</div>`;
const grow = '<span class="lh-grow"></span>';

/**
 * The lemonade game's interface, after RollerCoaster Tycoon: a compact bar on top (money, day, time, speed),
 * a toolbar of menus at the bottom, one window at a time, the kid's label and messages.
 * Reads the simulation directly and calls its methods for the player's decisions.
 */
export class GameHud {
  private readonly style: HTMLStyleElement;
  private readonly top: HTMLDivElement;
  private readonly tools: HTMLDivElement;
  private readonly win: HTMLDivElement;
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
  private readonly menuButtons = new Map<WindowId, HTMLButtonElement>();
  private toastTimer = 0;
  private summaryTimer = 0;
  private open: WindowId | null = null;
  private villager: Villager | null = null;
  private winHtml = '';
  private winTimer = 0;
  private pressing = false;
  private sim: Lemonade | null = null;

  constructor(setSpeed: (speed: number) => void, parent: HTMLElement = document.body) {
    this.style = document.createElement('style');
    this.style.textContent = CSS;
    document.head.append(this.style);

    this.top = el('lh lh-box lh-top');
    this.top.innerHTML = `<span class="lh-money" data-f="money"></span><span class="lh-clock" data-f="clock"></span><span class="lh-badge" data-f="badge"></span><span data-f="speeds"></span>`;
    this.tools = el('lh lh-box lh-tools');
    this.win = el('lh lh-box lh-win');
    this.win.style.display = 'none';
    this.bottom = el('lh lh-bottom');
    this.bottom.innerHTML = `<span class="lh-toast" data-f="toast" style="opacity:0"></span>`;
    this.kid = el('lh lh-kid');
    this.kid.innerHTML = `<div data-f="activity"></div><div class="lh-bar"><i></i></div>`;
    this.kidBar = this.kid.querySelector('.lh-bar') as HTMLElement;
    this.help = el('lh lh-help');
    this.help.textContent = 'Drag / WASD: camera · wheel: zoom · click people and things · space: pause · 1 2 3: speed · M: map';
    this.summary = el('lh lh-box lh-summary');
    this.summary.style.opacity = '0';
    parent.append(this.kid, this.top, this.tools, this.win, this.bottom, this.help, this.summary);

    for (const root of [this.top, this.bottom, this.kid]) {
      for (const f of root.querySelectorAll<HTMLElement>('[data-f]')) this.fields.set(f.dataset.f ?? '', f);
    }
    const speeds = this.fields.get('speeds');
    for (const [speed, label] of SPEEDS) {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.marginLeft = '3px';
      this.bind(b, () => setSpeed(speed));
      this.speedButtons.set(speed, b);
      speeds?.append(b);
    }
    for (const [id, label, ic] of MENUS) {
      const b = document.createElement('button');
      b.innerHTML = `${ICON_HTML[ic]}${label}`;
      this.bind(b, () => this.toggle(id));
      this.menuButtons.set(id, b);
      this.tools.append(b);
    }
    // Buttons in the window are rebuilt now and then: one listener for all of them.
    this.win.addEventListener('pointerdown', (e) => {
      if ((e.target as HTMLElement).closest('button')) e.preventDefault();
      this.pressing = true;
    });
    window.addEventListener('pointerup', () => (this.pressing = false));
    this.win.addEventListener('click', (e) => {
      const b = (e.target as HTMLElement).closest<HTMLButtonElement>('button[data-a]');
      if (b && !b.disabled) this.act(b.dataset.a ?? '');
    });
  }

  /** Buttons never take keyboard focus: the keys belong to the game. */
  private bind(button: HTMLButtonElement, action: () => void): void {
    button.tabIndex = -1;
    button.addEventListener('pointerdown', (e) => e.preventDefault());
    button.addEventListener('click', action);
  }

  /** Opens a menu, or closes it when it is open already. */
  toggle(id: WindowId): void {
    this.show(this.open === id ? null : id);
  }

  /** Shows a window (null closes it). */
  show(id: WindowId | null, villager: Villager | null = null): void {
    this.open = id;
    this.villager = villager;
    this.winHtml = '';
    this.win.style.display = id ? '' : 'none';
    for (const [m, b] of this.menuButtons) b.classList.toggle('on', m === id);
    this.renderWindow();
  }

  /** A click in the world on something of the game. */
  inspect(target: { kind: 'kid' } | { kind: 'villager'; villager: Villager } | { kind: 'place'; place: Place }): void {
    if (target.kind === 'kid') this.show('people');
    else if (target.kind === 'villager') this.show('villager', target.villager);
    else if (target.place === 'stand') this.show('stand');
    else if (target.place === 'market') this.show('market');
    else this.show('stock');
  }

  /** A button in the window: `name:argument`. */
  private act(action: string): void {
    const sim = this.sim;
    if (!sim) return;
    const [name, arg = '', arg2 = ''] = action.split(':');
    const n = Number(arg2 || arg);
    switch (name) {
      case 'close':
        this.show(null);
        return;
      case 'price':
        sim.changePrice(n);
        break;
      case 'recipe':
        sim.changeRecipe(arg as Item, n);
        break;
      case 'preset':
        sim.useRecipe(arg as PresetId);
        break;
      case 'show':
        this.show(arg as WindowId);
        return;
      case 'open':
      case 'close-at':
        sim.changeHours(name === 'open' ? 'open' : 'close', n);
        break;
      case 'min': {
        const [item, delta] = action.split(':').slice(1);
        sim.setMinimum(item as Bought, Number(delta));
        break;
      }
      case 'clear':
        for (const item of BOUGHT) sim.minimum[item] = 0;
        break;
      case 'build':
        sim.build(arg as UpgradeId);
        break;
      default:
    }
    this.winHtml = '';
    this.renderWindow();
  }

  private set(field: string, text: string): void {
    if (this.shown.get(field) === text) return;
    this.shown.set(field, text);
    const f = this.fields.get(field);
    if (f) f.textContent = text;
  }

  setVisible(visible: boolean): void {
    const display = visible ? '' : 'none';
    for (const e of [this.top, this.tools, this.bottom, this.help, this.summary, this.kid]) e.style.display = display;
    this.win.style.display = visible && this.open ? '' : 'none';
  }

  update(sim: Lemonade, speed: number, seconds: number): void {
    this.sim = sim;
    const sun = sim.minutes >= 6 * 60 && sim.minutes < 20 * 60 ? '☀' : '☾';
    this.set('clock', `${sun} Day ${sim.day} · ${formatTime(sim.minutes)}`);
    this.set('money', formatMoney(sim.money));
    this.set('badge', sim.open ? 'Open' : 'Closed');
    this.fields.get('badge')?.classList.toggle('on', sim.open);
    for (const [s, b] of this.speedButtons) b.classList.toggle('on', s === speed);

    if (this.toastTimer > 0 && (this.toastTimer -= seconds) <= 0) (this.fields.get('toast') as HTMLElement).style.opacity = '0';
    if (this.summaryTimer > 0 && (this.summaryTimer -= seconds) <= 0) this.summary.style.opacity = '0';
    if ((this.winTimer -= seconds) <= 0) {
      this.winTimer = 0.25;
      this.renderWindow();
    }
  }

  /** Redraws the open window if its content changed (not while a button in it is being pressed). */
  private renderWindow(): void {
    const sim = this.sim;
    if (!this.open || !sim || this.pressing) return;
    const html = this.windowHtml(sim, this.open);
    if (html === this.winHtml) return;
    this.winHtml = html;
    const scroll = this.win.scrollTop;
    this.win.innerHTML = html;
    this.win.scrollTop = scroll;
  }

  private windowHtml(sim: Lemonade, id: WindowId): string {
    const title = (ic: string, text: string): string => `<h2>${ICON_HTML[ic] ?? ''}${text}${btn('close', '×')}</h2>`.replace('<button', '<button class="lh-close"');
    switch (id) {
      case 'stand':
        return title('stand', 'Lemonade stand') + this.standHtml(sim);
      case 'recipe':
        return title('cup', 'Recipe') + this.recipeHtml(sim);
      case 'people':
        return title('person', 'People') + this.peopleHtml(sim);
      case 'stock':
        return title('crate', 'Stock') + this.stockHtml(sim);
      case 'market':
        return title('basket', 'Shopping list') + this.marketHtml(sim);
      case 'finances':
        return title('coin', 'Finances') + this.financesHtml(sim);
      case 'build':
        return title('hammer', 'Build') + this.buildHtml(sim);
      case 'villager':
        return this.villager ? title('person', this.villager.name) + this.villagerHtml(sim, this.villager) : '';
    }
  }

  private standHtml(sim: Lemonade): string {
    const size = sim.standSize;
    const jug = sim.jug;
    const need = sim.jugNeeds;
    const t = sim.today;
    const rep = sim.reputation;
    return [
      row(`<span class="lh-badge${sim.open ? ' on' : ''}">${sim.open ? 'Open' : 'Closed'}</span>`, grow, `<span class="lh-dim">${sim.built.stand ? 'Big stand' : 'Small stand'} · ${sim.built.jug ? 'big jug' : 'small jug'}</span>`),
      '<div class="lh-sep"></div>',
      row('Price per cup', grow, stepper('price', formatMoney(sim.price))),
      `<div class="lh-dim" style="text-align:right">a cup costs about ${formatMoney(Math.round(stockTotal(sim.cupCost())))} to make</div>`,
      row('Recipe', grow, recipeHtml(sim.recipe), btn('show:recipe', 'Change')),
      row('Opens at', grow, stepper('open', formatTime(sim.openAt))),
      row('Closes at', grow, stepper('close-at', formatTime(sim.closeAt))),
      `<div class="lh-dim">One jug: ${recipeText(need)} → ${jug.cups} cups</div>`,
      '<div class="lh-sep"></div>',
      `<h3>On the stand <span class="lh-dim">· ${sim.stand.used}/${sim.stand.cells} cells</span></h3>`,
      gridHtml(sim.stand),
      sim.jugFits ? '' : `<div class="lh-warn">A jug's ingredients don't fit in the stand's ${sim.stand.w}×${sim.stand.h} grid.</div>`,
      '<div class="lh-sep"></div>',
      '<h3>Today</h3>',
      row('Cups sold', grow, `<b>${t.sold}</b>`),
      row('Found it sold out', grow, `<b${t.missed > 0 ? ' class="lh-warn"' : ''}>${t.missed}</b>`),
      row('Found it too pricey', grow, `<b>${t.pricey}</b>`),
      row('Left the line angry', grow, `<b${t.angry > 0 ? ' class="lh-warn"' : ''}>${t.angry}</b>`),
      row('Reputation', meter((rep + 1) / 2, rep < 0)),
      `<div class="lh-dim">Seen from ${size.sight} steps away · serving takes ${size.serveMinutes} min</div>`,
    ].join('');
  }

  /** Estimated cost of a cup with the current recipe, and what is left of the price. */
  private costHtml(sim: Lemonade): string {
    const cost = sim.cupCost();
    const total = stockTotal(cost);
    const margin = sim.price - total;
    const cents = (c: number): string => (c > 0 ? `${Math.round(c)}¢` : 'free');
    const parts = ITEMS.map((i) => `${ITEM_LABEL[i].toLowerCase()} ${cents(cost[i])}`).join(', ');
    return [
      row('Cost per cup', grow, `<b>≈ ${formatMoney(Math.round(total))}</b>`),
      row(`Left of the ${formatMoney(sim.price)} price`, grow, `<b${margin < 0 ? ' class="lh-warn"' : ''}>≈ ${formatMoney(Math.round(margin))}</b>`),
      `<div class="lh-dim">${parts}, at today's shop prices. Lemons from the trees and mum's free sugar cost nothing.</div>`,
    ].join('');
  }

  private recipeHtml(sim: Lemonade): string {
    const r = sim.recipe;
    const taste = tasteOf(r);
    const ingredient = (item: Item): string => {
      const f = FLAVOUR_OF[item];
      return row(
        ICON_HTML[ITEM_ICON[item]],
        `<span style="min-width:52px">${ITEM_LABEL[item]}</span>`,
        meter(taste[f], f),
        `<b style="min-width:38px;text-align:right">${percent(taste[f])}</b>`,
        stepper(`recipe:${item}`, String(r[item])),
      );
    };
    const presets = PRESETS.map(([id, label, ic]) => {
      const on = sameRecipe(r, RECIPE.presets[id]);
      return `<button data-a="preset:${id}"${on ? ' class="on"' : ''}>${ICON_HTML[ic]}${label}</button>`;
    }).join('');

    // What is on the stand now, by recipe.
    const groups: { recipe: Recipe; cups: number }[] = [];
    for (const p of sim.cupsOnStand) {
      const rec = p.recipe ?? r;
      const g = groups.find((x) => sameRecipe(x.recipe, rec));
      if (g) g.cups++;
      else groups.push({ recipe: rec, cups: 1 });
    }
    const poured = groups.length > 0
      ? groups.map((g) => row(recipeHtml(g.recipe), grow, `<b>${g.cups}</b>&nbsp;${g.cups === 1 ? 'cup' : 'cups'}`))
      : ['<div class="lh-dim">No cups poured.</div>'];

    const t = sim.today;
    const complaints = FLAVOURS.map((f) => row(TOO_MUCH[f], grow, `<b${t.complaints[f] > 0 ? ' class="lh-warn"' : ''}>${t.complaints[f]}</b>`));
    return [
      `<div class="lh-dim">Ingredients per small jug${sim.built.jug ? ' (the big jug takes twice as much)' : ''}. The bars show how much of the taste each one makes up.</div>`,
      ...ITEMS.map(ingredient),
      `<div class="lh-dim">One jug: ${recipeText(sim.jugNeeds)} → ${sim.jug.cups} cups</div>`,
      this.costHtml(sim),
      sim.jugFits ? '' : `<div class="lh-warn">A jug's ingredients don't fit in the stand's ${sim.stand.w}×${sim.stand.h} grid.</div>`,
      '<h3>Quick choices</h3>',
      `<div class="lh-presets">${presets}</div>`,
      '<div class="lh-sep"></div>',
      '<h3>Poured cups</h3>',
      ...poured,
      `<div class="lh-dim">Cups keep the recipe they were made with. ${sim.kid.name} gives every customer the cup that suits them best.</div>`,
      '<div class="lh-sep"></div>',
      '<h3>What customers said today</h3>',
      row('To their taste', grow, t.sold > 0 ? `<b>${percent(t.liked / t.sold)}</b>` : '<span class="lh-dim">nothing sold yet</span>'),
      row('Tips', grow, `<b>${formatMoney(t.tips)}</b>`),
      ...complaints,
      `<div class="lh-dim">Every village has its own taste, and everyone in it their own twist. A cup to someone's taste earns a tip.</div>`,
    ].join('');
  }

  private peopleHtml(sim: Lemonade): string {
    const k = sim.kid;
    const act = sim.activity();
    const mood = k.exhausted ? 'Exhausted' : k.energy < 0.25 ? 'Tired and slow' : k.energy < 0.6 ? 'Busy' : sim.today.sold > 10 ? 'Proud' : 'Cheerful';
    const carried = ITEMS.filter((i) => k.carry[i] > 0).map((i) => `${k.carry[i]} ${i}`).join(', ') || 'nothing';
    const log = sim.workLog;
    const h = (m: number): string => `${(m / 60).toFixed(1)}h`;
    const fans = sim.villagers.filter((v) => v.liking > 0.3).length;
    const unhappy = sim.villagers.filter((v) => v.liking < -0.2).length;
    return [
      `<div class="lh-card">`,
      row(`<b>${k.name}</b>`, grow, '<span class="lh-dim">owner · age 9</span>'),
      row('Doing', grow, act.text),
      row('Energy', meter(k.energy, k.energy < 0.25)),
      row('Mood', grow, mood),
      row('Carrying', grow, carried),
      row('Walking', grow, stars(3)),
      row('Brewing', grow, stars(2)),
      row('Stamina', grow, stars(2)),
      `<div class="lh-dim">Today: ${h(log.walk)} walking, ${h(log.work)} working, ${h(log.wait)} waiting</div>`,
      `</div>`,
      row(btn('hire', 'Hire a friend', false), '<span class="lh-dim">Friends will be able to help later.</span>'),
      '<h3>Customers</h3>',
      row('Villagers', grow, `<b>${sim.villagers.length}</b>`),
      row('Fans of the stand', grow, `<b>${fans}</b>`),
      row('Unhappy', grow, `<b${unhappy > 0 ? ' class="lh-warn"' : ''}>${unhappy}</b>`),
      `<div class="lh-dim">Click someone in the village to see what they think.</div>`,
    ].join('');
  }

  private stockHtml(sim: Lemonade): string {
    const used = (store: Store): string => `<span class="lh-dim">· ${store.used}/${store.cells} cells</span>`;
    const carried = ITEMS.filter((i) => sim.kid.carry[i] > 0).map((i) => `${sim.kid.carry[i]} ${ITEM_LABEL[i].toLowerCase()}`);
    const stores = [
      `<h3>Stand ${used(sim.stand)}</h3>`,
      gridHtml(sim.stand),
      sim.built.shed ? `<h3>Storage crate ${used(sim.shed)}</h3>${gridHtml(sim.shed)}` : '<h3>Storage crate</h3><div class="lh-dim">Not built yet.</div>',
      row('Carried', grow, carried.length > 0 ? `<b>${carried.join(', ')}</b>` : '<span class="lh-dim">nothing</span>'),
      `<div class="lh-dim">Nothing stacks: a lemon or a cup takes 1 cell, a bag of sugar 1×2, a bucket of water 2×2. ${sim.kid.name} tidies up when something doesn't fit.</div>`,
    ].join('');
    const far = (p: Place): string => {
      const d = sim.distanceTo(p);
      return d === undefined ? '' : `<span class="lh-dim">${d} steps</span>`;
    };
    const sources: string[] = [];
    sim.trees.forEach((t, i) => {
      const place: Place = i === 0 ? 'tree0' : 'tree1';
      const what = t.growing > 0 ? `<span class="lh-dim">growing, ${Math.ceil(t.growing / 60)}h to go</span>` : `<b>${t.ripe}/${t.capacity}</b> ripe`;
      sources.push(row(ICON_HTML.lemon, i === 0 ? 'Lemon tree' : 'Young lemon tree', grow, what, far(place)));
    });
    sources.push(row(ICON_HTML.water, 'Yard well', grow, `<b>${sim.yardWell.water}/${sim.yardWell.capacity}</b>`, far('yardWell')));
    if (sim.squareWell) sources.push(row(ICON_HTML.water, 'Village well', grow, `<b>${sim.squareWell.water}/${sim.squareWell.capacity}</b>`, far('squareWell')));
    sources.push(row(ICON_HTML.sugar, "Mum's free sugar", grow, `<b>${sim.mumFree}/${MUM.free}</b>`, far('home')));
    return [
      stores,
      '<h3>Free sources</h3>',
      ...sources,
      `<div class="lh-dim">Trees ripen a lemon every ${LEMON_MINUTES} min of daylight, wells refill slowly, mum puts out sugar every morning.</div>`,
    ].join('');
  }

  private marketHtml(sim: Lemonade): string {
    const name = sim.kid.name;
    const line = (item: Bought): string => {
      const shop = sim.shopFor(item);
      const where = shop ? `at ${shop === 'mum' ? 'mum' : 'the market'} for ${formatMoney(sim.priceOf(shop, item))} each` : 'nowhere to buy right now';
      const low = sim.minimum[item] > 0 && sim.belowMinimum(item);
      const rule = sim.minimum[item] > 0 ? `Below ${sim.minimum[item]}: restock to ${sim.minimum[item] * 2}, ${where}.` : `Never bought (${where}).`;
      return [
        row(ICON_HTML[ITEM_ICON[item]], `<b>${ITEM_LABEL[item]}</b>`, grow, '<span class="lh-dim">in stock</span>', `<b${low ? ' class="lh-warn"' : ''}>${sim.owned(item)}</b>`),
        row('Keep at least', grow, stepper(`min:${item}`, String(sim.minimum[item]))),
        `<div class="lh-dim">${rule}</div>`,
      ].join('');
    };
    const space = (item: Item): number => sim.stand.spaceFor(item) + (sim.built.shed ? sim.shed.spaceFor(item) : 0);
    const marketFar = sim.distanceTo('market');
    return [
      `<div class="lh-dim">Stock is what is on the stand, in the crate and in ${name}'s hands. When it drops below the minimum, ${name} goes shopping without being asked.</div>`,
      '<h3>Minimum stock</h3>',
      line('lemons'),
      '<div class="lh-sep"></div>',
      line('sugar'),
      '<h3>Shops</h3>',
      sim.market && marketFar !== undefined
        ? row('Market stall', grow, `<span class="lh-dim">${marketFar} steps · ${sim.market.lemons} lemons, ${sim.market.sugar} sugar left</span>`)
        : row('Market stall', grow, '<span class="lh-dim">none in this village</span>'),
      row('Mum', grow, `<span class="lh-dim">${sim.distanceTo('home') ?? 0} steps · ${sim.mumForSale} sugar for sale</span>`),
      row('Room in storage', grow, `<b>${space('lemons')} lemons or ${space('sugar')} sugar</b>`),
      '<div class="lh-dim">One trip carries a crate of 12. Shops restock every night.</div>',
      row(grow, btn('clear', 'Stop buying')),
    ].join('');
  }

  private financesHtml(sim: Lemonade): string {
    const days = [...sim.history.slice(-6), sim.today];
    const income = (l: Ledger): number => l.revenue + l.tips;
    const profit = (l: Ledger): number => income(l) - l.supplies - l.building;
    const max = Math.max(1, ...days.map((l) => Math.max(income(l), l.supplies + l.building)));
    const bars = days
      .map((l) => {
        const h = (v: number): number => Math.round((v / max) * 60);
        return `<div style="display:flex;flex-direction:column;align-items:center;gap:2px;flex:1"><div style="display:flex;align-items:flex-end;gap:2px;height:60px"><i style="display:block;width:9px;height:${h(income(l))}px;background:#6fae3e"></i><i style="display:block;width:9px;height:${h(l.supplies + l.building)}px;background:#d0703c"></i></div><span class="lh-dim">${l.day}</span></div>`;
      })
      .join('');
    const rows = days
      .slice()
      .reverse()
      .map((l) => {
        const p = profit(l);
        return `<tr><td>${l === sim.today ? 'Today' : `Day ${l.day}`}</td><td>${l.sold}</td><td>${formatMoney(income(l))}</td><td>${formatMoney(l.supplies + l.building)}</td><td${p < 0 ? ' class="lh-warn"' : ''}>${formatMoney(p)}</td></tr>`;
      })
      .join('');
    const t = sim.today;
    return [
      row('Cash', grow, `<b style="font-size:20px">${formatMoney(sim.money)}</b>`),
      '<h3>Today</h3>',
      row('Sales', grow, formatMoney(t.revenue)),
      row('Tips', grow, formatMoney(t.tips)),
      row('Ingredients', grow, formatMoney(-t.supplies)),
      row('Building', grow, formatMoney(-t.building)),
      row('<b>Profit</b>', grow, `<b>${formatMoney(profit(t))}</b>`),
      `<h3>Last days <span class="lh-dim">· green in, orange out</span></h3>`,
      `<div style="display:flex;gap:4px;margin:4px 0">${bars}</div>`,
      `<table><tr><th></th><th>Cups</th><th>In</th><th>Out</th><th>Profit</th></tr>${rows}</table>`,
    ].join('');
  }

  private buildHtml(sim: Lemonade): string {
    const order: UpgradeId[] = ['jug', 'shed', 'tree', 'stand'];
    return order
      .map((id) => {
        const u = UPGRADES[id];
        const action = sim.built[id] ? '<b style="color:#4f8a36">Built ✓</b>' : btn(`build:${id}`, `Build ${formatMoney(u.cost)}`, sim.canBuild(id));
        return `<div class="lh-card">${row(`<b>${u.name}</b>`, grow, action)}<div class="lh-dim">${u.text}</div></div>`;
      })
      .join('') + `<div class="lh-dim">Now: a ${sim.stand.w}×${sim.stand.h} stand, ${sim.built.jug ? JUGS.big.cups : JUGS.small.cups} cups per jug.</div>`;
  }

  private villagerHtml(sim: Lemonade, v: Villager): string {
    const doing =
      v.state === 'queue' ? 'Waiting in line' : v.state === 'home' ? 'At home' : v.state === 'inside' ? 'Visiting someone' : v.drinking > 0 ? 'Enjoying a lemonade' : v.state === 'idle' ? 'Hanging around' : 'Walking';
    const opinion = v.liking > 0.5 ? 'Loves your stand' : v.liking > 0.15 ? 'Likes your stand' : v.liking < -0.4 ? 'Avoids your stand' : v.liking < -0.1 ? 'Not a fan' : 'No opinion yet';
    const t = v.taste;
    const likes = [t.sour > 0.5 ? 'very sour' : t.sour > 0.38 ? 'sour' : 'mild', t.sweet > 0.32 ? 'very sweet' : t.sweet > 0.2 ? 'sweet' : 'not too sweet'];
    if (t.light > 0.4) likes.push('light');
    else if (t.light < 0.25) likes.push('strong');
    return [
      row('Doing', grow, doing),
      row('Thirst', meter(v.thirst, v.thirst > 0.7)),
      row('Opinion', meter((v.liking + 1) / 2, v.liking < 0), `<span class="lh-dim">${opinion}</span>`),
      row('Pocket money', grow, `<b>${formatMoney(v.money)}</b>`),
      row('Likes it', grow, likes.join(', ')),
      row('Cups bought', grow, `<b>${v.bought}</b>`),
      v.lastMatch === null ? '' : row('Last cup', meter(v.lastMatch, v.lastMatch < 0.5), `<span class="lh-dim">${percent(v.lastMatch)} to their taste</span>`),
      `<div class="lh-dim">Would pay about ${formatMoney(Math.round(sim.worth(v) / 10) * 10)} for a cup right now.</div>`,
    ].join('');
  }

  /** Puts the kid's label at screen point (x, y) in CSS pixels: the bottom centre of the label. */
  setActivity(text: string, progress: number | null, x: number, y: number): void {
    this.set('activity', text);
    this.kid.style.left = `${Math.round(x)}px`;
    this.kid.style.top = `${Math.round(y)}px`;
    const p = progress === null ? -1 : Math.round(progress * 100);
    if (p === this.shownProgress) return;
    this.shownProgress = p;
    this.kidBar.style.display = p < 0 ? 'none' : '';
    (this.kidBar.firstElementChild as HTMLElement).style.width = `${Math.max(0, p)}%`;
  }

  toast(text: string): void {
    const f = this.fields.get('toast');
    if (!f) return;
    f.textContent = text;
    f.style.opacity = '1';
    this.toastTimer = 3;
  }

  showSummary(s: Ledger): void {
    const lines = [`${s.sold} cups sold`, `${formatMoney(s.revenue + s.tips)} in, ${formatMoney(s.supplies + s.building)} out`];
    if (s.tips > 0) lines.push(`${formatMoney(s.tips)} of it in tips`);
    if (s.sold > 0) lines.push(`${percent(s.liked / s.sold)} to people's taste`);
    if (s.missed > 0) lines.push(`${s.missed}× found it sold out`);
    if (s.pricey > 0) lines.push(`${s.pricey}× found it too pricey`);
    if (s.angry > 0) lines.push(`${s.angry} angry ${s.angry === 1 ? 'customer' : 'customers'}`);
    this.summary.innerHTML = `<h2>Day ${s.day} is over</h2>${lines.join('<br>')}`;
    this.summary.style.opacity = '1';
    this.summaryTimer = 6;
  }

  dispose(): void {
    for (const e of [this.style, this.top, this.tools, this.win, this.bottom, this.help, this.summary, this.kid]) e.remove();
  }
}

function el(className: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = className;
  return d;
}
