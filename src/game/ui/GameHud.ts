import { NIGHT_UNTIL, type Occupation, SUN_DOWN } from '../play/balance';
import { CHAPTERS, isUpgrade } from '../play/progression';
import { type Ledger, spent } from '../play/Ledger';
import type { Lemonade } from '../play/Lemonade';
import { REMARKS } from '../play/Recipe';
import type { Villager } from '../play/VillageLife';
import { type Place, TASKS } from '../play/Worker';
import { formatMoney, formatTime, percent } from './format';
import { DEVELOPMENT_CSS, DevelopmentWindow } from './DevelopmentWindow';
import { ICON_HTML } from './icons';
import { INSIGHTS_CSS, InsightsWindow } from './InsightsWindow';
import type { ObjectiveEvent } from '../play/Objectives';
import { OBJECTIVES_CSS, ObjectivesPanel } from './ObjectivesPanel';
import { GROW, PANEL_CSS, btn } from './panel';
import { PEOPLE_CSS, PeopleWindow } from './PeopleWindow';
import { playChapterDone, playObjectiveDone } from './sound';
import { REMARK_TEXT, RecipeWorkshop, WORKSHOP_CSS } from './RecipeWorkshop';
import { STAND_CSS, StandWindow } from './StandWindow';
import { SUPPLY_CSS, SupplyWindow } from './SupplyWindow';

export { formatMoney } from './format';

/** The menus of the toolbar, plus windows about one thing in the world. */
const WINDOW_IDS = ['stand', 'recipe', 'people', 'market', 'finances', 'build', 'villager'] as const;
export type WindowId = (typeof WINDOW_IDS)[number];
export const isWindowId = (id: string): id is WindowId => (WINDOW_IDS as readonly string[]).includes(id);
/** Windows shown big, in the middle of the screen. */
const WIDE: readonly WindowId[] = ['stand', 'recipe', 'people', 'market', 'finances', 'build'];

const MENUS: readonly [WindowId, string, string][] = [
  ['stand', 'Stand', 'stand'],
  ['recipe', 'Recipe', 'cup'],
  ['people', 'People', 'person'],
  ['market', 'Supplies', 'crate'],
  ['finances', 'Insights', 'coin'],
  ['build', 'Develop', 'hammer'],
];

/**
 * Menus come one by one, with the chapters of progression.yaml (Finances is bought; Develop once a reached chapter has
 * something to develop, or always in a development build, for its cheats); the others are always there.
 */
function hasWindow(sim: Lemonade, id: WindowId): boolean {
  switch (id) {
    case 'recipe':
      return sim.objectives.isAvailable('recipe');
    case 'market':
      return sim.objectives.isAvailable('supplies');
    case 'people':
      return sim.objectives.isAvailable('people');
    case 'finances':
      return sim.built.finances;
    case 'build':
      return import.meta.env.DEV || CHAPTERS.some((chapter, i) => i <= sim.objectives.chapter && chapter.items.length > 0);
    default:
      return true;
  }
}


/** The label above one worker's head. */
/** A label floating over someone's head, in CSS pixels: what a worker is doing, or (`says`) what a customer says. */
export interface OverheadLabel {
  text: string;
  /** 0..1, or null for no progress bar. */
  progress: number | null;
  says: boolean;
  x: number;
  y: number;
}

interface Label {
  root: HTMLDivElement;
  text: HTMLElement;
  bar: HTMLElement;
  shownText: string;
  shownProgress: number;
}

/** The player only pauses and plays; faster speeds are a cheat for testing, in development builds only. */
const SPEEDS: readonly [number, string][] = [[0, '❚❚'], [1, '▶']];
export const CHEAT_SPEEDS: readonly number[] = import.meta.env.DEV ? [2, 4, 8] : [];


const CSS = `
.lh .lh-cheat { background: #f4d4c8; border-color: #b03a2e; color: #b03a2e; }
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
.lh-it.water .lh-icon { width: 20px; }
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
.lh-card { padding: 6px 8px; margin: 6px 0; background: #fff6df; border: 2px solid #d9bf8c; border-radius: 8px; }
.lh-bottom { left: 50%; bottom: 96px; transform: translateX(-50%); text-align: center; pointer-events: none; }
.lh-toast { display: inline-block; padding: 5px 14px; background: #fff; border: 3px solid #6a462c; border-radius: 10px; transition: opacity 0.4s; }
.lh-kid { transform: translate(-50%, -100%); padding: 2px 9px 4px; font-size: 13px; white-space: nowrap; background: #fbefd2; border: 3px solid #4a2f1e; border-radius: 8px; box-shadow: 0 2px 0 #2e1d12; pointer-events: none; }
.lh-kid.says { font-style: italic; background: #fff; border-color: #6a462c; border-radius: 12px; box-shadow: 0 2px 0 #6a462c; }
@keyframes lh-call { 0%, 100% { box-shadow: inset 0 -3px 0 #d79e24, 0 0 0 0 #fff0; } 50% { box-shadow: inset 0 -3px 0 #d79e24, 0 0 0 6px #fffa; } }
.lh-tools button.call { animation: lh-call 1.2s ease-in-out infinite; background: #fbdc72; }
.lh-bar { height: 6px; margin-top: 2px; background: #e3cf9e; border-radius: 3px; overflow: hidden; }
.lh-bar > i { display: block; height: 100%; background: #6fae3e; }
.lh-help { left: 12px; bottom: 10px; max-width: calc(50vw - 300px); color: #fff; text-shadow: 0 1px 2px #000; font-size: 12px; opacity: 0.8; pointer-events: none; }
.lh-summary { top: 50%; left: 50%; transform: translate(-50%, -50%); padding: 18px 28px; text-align: center; pointer-events: none; transition: opacity 0.6s; }
.lh-summary h2 { margin: 0 0 6px; font-size: 20px; }
`;

/** A bar; `kind` true colours it as bad, a string is a CSS class for its colour. */
function meter(fraction: number, kind: boolean | string = false): string {
  const p = Math.round(Math.max(0, Math.min(1, fraction)) * 100);
  const cls = kind === true ? ' bad' : typeof kind === 'string' ? ` ${kind}` : '';
  return `<span class="lh-meter${cls}"><i style="width:${p}%"></i></span>`;
}




const row = (...cells: string[]): string => `<div class="lh-row">${cells.join('')}</div>`;
const grow = GROW;

const OCCUPATION_TEXT: Record<Occupation, string> = { worker: 'Works in town', shopkeeper: 'Shopkeeper', farmer: 'Farmer', retired: 'Retired' };

/** What a villager out of doors is up to. */
function villagerDoing(v: Villager): string {
  if (v.state === 'queue') return 'Waiting in line';
  if (v.drinking > 0) return 'Enjoying a lemonade';
  const walking = v.state === 'walk';
  switch (v.goal) {
    case 'work':
      return walking ? 'On the way to work' : 'Working';
    case 'shop':
      return 'Shopping';
    case 'home':
      return 'Going home';
    case 'visit':
    case 'stroll':
    case 'queue':
      return walking ? 'Out for a walk' : 'Hanging around';
  }
}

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
  private readonly goals: HTMLDivElement;
  private goalsHtml = '';
  /** The message for a finished chapter. */
  private readonly cheer: HTMLDivElement;
  /** The speed to go on at once the chapter message is closed; null while none is open. */
  private resumeSpeed: number | null = null;
  private speed = 1;
  private readonly setSpeed: (speed: number) => void;
  /** Labels above heads: what the workers are doing, with a progress bar, and what customers say. */
  private readonly labels: Label[] = [];
  private readonly parent: HTMLElement;
  private visible = true;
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
  private readonly workshop = new RecipeWorkshop();
  private readonly standWindow = new StandWindow();
  private readonly supplyWindow = new SupplyWindow();
  private readonly insightsWindow = new InsightsWindow();
  private readonly peopleWindow = new PeopleWindow();
  private readonly developmentWindow = new DevelopmentWindow();
  private readonly objectivesPanel = new ObjectivesPanel();
  /** Whether the Recipe menu has opened by itself, for a game where the kid waits for a recipe: only once. */
  private askedForRecipe = false;

  constructor(setSpeed: (speed: number) => void, reset: () => void, parent: HTMLElement = document.body) {
    this.setSpeed = setSpeed;
    this.style = document.createElement('style');
    this.style.textContent = CSS + PANEL_CSS + STAND_CSS + SUPPLY_CSS + PEOPLE_CSS + INSIGHTS_CSS + OBJECTIVES_CSS + DEVELOPMENT_CSS + WORKSHOP_CSS;
    document.head.append(this.style);

    this.top = el('lh lh-box lh-top');
    this.top.innerHTML = `<span class="lh-money" data-f="money"></span><span class="lh-clock" data-f="clock"></span><span class="lh-badge" data-f="badge"></span><span data-f="speeds"></span><button data-f="reset" title="Start over from nothing">↺</button>`;
    this.tools = el('lh lh-box lh-tools');
    this.win = el('lh lh-box lh-win');
    this.win.style.display = 'none';
    this.bottom = el('lh lh-bottom');
    this.bottom.innerHTML = `<span class="lh-toast" data-f="toast" style="opacity:0"></span>`;
    this.help = el('lh lh-help');
    this.help.textContent = 'Drag / WASD: camera · wheel: zoom · click people and things · space: pause/play · M: map';
    this.summary = el('lh lh-box lh-summary');
    this.summary.style.opacity = '0';
    this.goals = el('lh lh-box lh-goals');
    this.goals.addEventListener('click', (e) => {
      if (!(e.target as HTMLElement).closest('[data-goals="toggle"]')) return;
      this.objectivesPanel.collapsed = !this.objectivesPanel.collapsed;
      this.renderGoals();
    });
    this.cheer = el('lh lh-box lh-cheer');
    this.cheer.style.opacity = '0';
    this.cheer.addEventListener('pointerdown', (e) => e.preventDefault());
    this.cheer.addEventListener('click', (e) => {
      if ((e.target as HTMLElement).closest('[data-cheer]')) this.closeCheer();
    });
    this.parent = parent;
    parent.append(this.top, this.goals, this.tools, this.win, this.bottom, this.help, this.summary, this.cheer);

    for (const root of [this.top, this.bottom]) {
      for (const f of root.querySelectorAll<HTMLElement>('[data-f]')) this.fields.set(f.dataset.f ?? '', f);
    }
    const speeds = this.fields.get('speeds');
    const cheats: [number, string][] = CHEAT_SPEEDS.map((speed) => [speed, `${speed}×`]);
    for (const [speed, label] of [...SPEEDS, ...cheats]) {
      const b = document.createElement('button');
      b.textContent = label;
      b.style.marginLeft = '3px';
      if (speed > 1) {
        b.classList.add('lh-cheat');
        b.title = 'Cheat: faster time';
      }
      this.bind(b, () => setSpeed(speed));
      this.speedButtons.set(speed, b);
      speeds?.append(b);
    }
    const resetButton = this.fields.get('reset') as HTMLButtonElement;
    this.bind(resetButton, () => {
      if (confirm('Start over from nothing? This game is lost.')) reset();
    });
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
    this.win.addEventListener('change', (e) => {
      const t = e.target as HTMLSelectElement;
      if (t.dataset.sel === 'brew') this.sim?.brewRecipe(Number(t.value));
      t.blur();
      this.pressing = false;
      this.winHtml = '';
      this.renderWindow();
    });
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
    if (id && this.sim && !hasWindow(this.sim, id)) return;
    if (id === 'recipe' && this.open !== 'recipe') this.workshop.reset(this.sim);
    this.open = id;
    this.villager = villager;
    this.winHtml = '';
    this.win.style.display = id ? '' : 'none';
    this.win.classList.toggle('lh-wide', id !== null && WIDE.includes(id));
    for (const [m, b] of this.menuButtons) b.classList.toggle('on', m === id);
    this.renderWindow();
  }

  /** A click in the world on something of the game. */
  inspect(target: { kind: 'worker' } | { kind: 'villager'; villager: Villager } | { kind: 'place'; place: Place }): void {
    if (target.kind === 'worker') this.show(this.sim && hasWindow(this.sim, 'people') ? 'people' : 'stand');
    else if (target.kind === 'villager') this.show('villager', target.villager);
    else if (target.place === 'stand') this.show('stand');
    else this.show('market');
  }

  /** A button in the window: `name`, `name:argument` or `name:argument:argument`. A number is always the last argument. */
  private act(action: string): void {
    const sim = this.sim;
    if (!sim) return;
    const [name, arg = '', arg2 = ''] = action.split(':');
    const amount = Number(arg2 || arg);
    const handledByWindow =
      this.workshop.act(sim, name, arg) ||
      this.standWindow.act(name) ||
      this.supplyWindow.act(sim, name, arg, amount) ||
      this.insightsWindow.act(name, arg) ||
      this.peopleWindow.act(name, arg) ||
      this.developmentWindow.act(sim, name, arg);
    if (handledByWindow) {
      this.winHtml = '';
      this.renderWindow();
      return;
    }
    switch (name) {
      case 'close':
        this.show(null);
        return;
      case 'price':
        sim.changePrice(amount);
        break;
      case 'show':
        if (isWindowId(arg)) this.show(arg);
        return;
      case 'open':
      case 'close-at':
        sim.changeHours(name === 'open' ? 'open' : 'close', amount);
        break;
      case 'build':
        if (isUpgrade(arg)) sim.build(arg);
        break;
      case 'hire':
        sim.hire(amount);
        break;
      case 'task': {
        const w = sim.workers[Number(arg)];
        const task = TASKS.find((t) => t === arg2);
        if (w && task) sim.toggleTask(w, task);
        break;
      }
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
    this.visible = visible;
    for (const e of [this.top, this.goals, this.tools, this.bottom, this.help, this.summary, this.cheer, ...this.labels.map((l) => l.root)]) e.style.display = display;
    this.win.style.display = visible && this.open ? '' : 'none';
  }

  update(sim: Lemonade, speed: number, seconds: number): void {
    this.sim = sim;
    this.speed = speed;
    const sun = sim.minutes >= NIGHT_UNTIL && sim.minutes < SUN_DOWN ? '☀' : '☾';
    this.set('clock', `${sun} Day ${sim.day} · ${formatTime(sim.minutes)}`);
    this.set('money', formatMoney(sim.money));
    this.set('badge', sim.open ? 'Open' : 'Closed');
    this.fields.get('badge')?.classList.toggle('on', sim.open);
    for (const [s, b] of this.speedButtons) b.classList.toggle('on', s === speed);
    for (const [m, b] of this.menuButtons) b.style.display = hasWindow(sim, m) ? '' : 'none';
    if (this.open && !hasWindow(sim, this.open)) this.show(null);
    this.askForRecipe(sim);

    if (this.toastTimer > 0 && (this.toastTimer -= seconds) <= 0) (this.fields.get('toast') as HTMLElement).style.opacity = '0';
    if (this.summaryTimer > 0 && (this.summaryTimer -= seconds) <= 0) this.summary.style.opacity = '0';
    if ((this.winTimer -= seconds) <= 0) {
      this.winTimer = 0.25;
      this.renderWindow();
      this.renderGoals();
    }
    this.celebrate(sim.objectives.events.splice(0));
  }

  /**
   * Reached objectives flash in the panel with a chime; a finished chapter gets a fanfare and a big message, and the
   * game waits (paused) until the player closes it.
   */
  private celebrate(events: ObjectiveEvent[]): void {
    if (events.length === 0) return;
    this.renderGoals();
    let chapterDone = false;
    for (const event of events) {
      if (event.kind === 'objective') {
        this.objectivesPanel.flash(this.goals, event.index);
        continue;
      }
      chapterDone = true;
      this.cheer.innerHTML = this.objectivesPanel.chapterHtml(event);
      this.cheer.style.opacity = '1';
      // Restarts the pop-in animation.
      this.cheer.classList.remove('show');
      void this.cheer.offsetWidth;
      this.cheer.classList.add('show');
      if (this.resumeSpeed === null) {
        this.resumeSpeed = this.speed > 0 ? this.speed : 1;
        this.setSpeed(0);
      }
    }
    if (chapterDone) playChapterDone();
    else playObjectiveDone();
  }

  private closeCheer(): void {
    this.cheer.style.opacity = '0';
    this.cheer.classList.remove('show');
    this.setSpeed(this.resumeSpeed ?? 1);
    this.resumeSpeed = null;
  }

  private renderGoals(): void {
    if (!this.sim) return;
    const html = this.objectivesPanel.html(this.sim);
    if (html === this.goalsHtml) return;
    this.goalsHtml = html;
    this.goals.innerHTML = html;
  }

  /** Redraws the open window if its content changed (not while a button in it is being pressed). */
  private renderWindow(): void {
    const sim = this.sim;
    // Not while a button is pressed or a drop-down list is open: rebuilding would take it away.
    if (!this.open || !sim || this.pressing || document.activeElement?.tagName === 'SELECT') return;
    const html = this.windowHtml(sim, this.open);
    if (html === this.winHtml) return;
    this.winHtml = html;
    const scroll = this.win.scrollTop;
    this.win.innerHTML = html;
    this.win.scrollTop = scroll;
  }

  private windowHtml(sim: Lemonade, id: WindowId): string {
    const title = (ic: string, text: string): string => `<h2>${ICON_HTML[ic] ?? ''}${text}${btn('close', '×', true, 'lh-close')}</h2>`;
    switch (id) {
      case 'stand':
        return this.standWindow.html(sim);
      case 'recipe':
        return this.workshop.html(sim);
      case 'people':
        return this.peopleWindow.html(sim);
      case 'market':
        return this.supplyWindow.html(sim);
      case 'finances':
        return this.insightsWindow.html(sim);
      case 'build':
        return this.developmentWindow.html(sim);
      case 'villager':
        return this.villager ? title('person', this.villager.name) + this.villagerHtml(sim, this.villager) : '';
    }
  }

  private villagerHtml(sim: Lemonade, v: Villager): string {
    const opinion = v.liking > 0.5 ? 'Loves your stand' : v.liking > 0.15 ? 'Likes your stand' : v.liking < -0.4 ? 'Avoids your stand' : v.liking < -0.1 ? 'Not a fan' : 'No opinion yet';
    const t = v.taste;
    const likes = [t.sour > 0.5 ? 'very sour' : t.sour > 0.38 ? 'sour' : 'mild', t.sweet > 0.32 ? 'very sweet' : t.sweet > 0.2 ? 'sweet' : 'not too sweet'];
    if (t.light > 0.4) likes.push('light');
    else if (t.light < 0.25) likes.push('strong');
    return [
      row('Job', grow, OCCUPATION_TEXT[v.occupation]),
      row('Doing', grow, villagerDoing(v)),
      row('Thirst', meter(v.thirst, v.thirst > 0.7)),
      row('Opinion', meter((v.liking + 1) / 2, v.liking < 0), `<span class="lh-dim">${opinion}</span>`),
      row('Pocket money', grow, `<b>${formatMoney(v.money)}</b>`),
      row('Cups bought', grow, `<b>${v.bought}</b>`),
      v.lastRemark === null ? '' : row('Thinks', grow, `<i>“${REMARK_TEXT[v.lastRemark]}”</i>`),
      // What they like exactly takes market research.
      sim.built.marketResearch ? row('Likes it', grow, likes.join(', ')) : '',
      sim.built.marketResearch && v.lastMatch !== null ? row('Last cup', meter(v.lastMatch, v.lastMatch < 0.5), `<span class="lh-dim">${percent(v.lastMatch)} to their taste</span>`) : '',
      `<div class="lh-dim">Would pay about ${formatMoney(Math.round(sim.worth(v) / 10) * 10)} for a cup right now.</div>`,
    ].join('');
  }

  /** One label per worker, its bottom centre at screen point (x, y) in CSS pixels. */
  /**
   * Until the player has picked a recipe the kid brews nothing: the Recipe menu opens by itself once, and its button
   * asks for attention until then.
   */
  private askForRecipe(sim: Lemonade): void {
    const waiting = !sim.recipeChosen && hasWindow(sim, 'recipe');
    this.menuButtons.get('recipe')?.classList.toggle('call', waiting && this.open !== 'recipe');
    if (!waiting || this.askedForRecipe) return;
    this.askedForRecipe = true;
    if (this.open === null) this.show('recipe');
  }

  setLabels(labels: readonly OverheadLabel[]): void {
    while (this.labels.length < labels.length) this.labels.push(this.newLabel());
    while (this.labels.length > labels.length) this.labels.pop()?.root.remove();
    labels.forEach((a, i) => {
      const label = this.labels[i];
      label.root.style.left = `${Math.round(a.x)}px`;
      label.root.style.top = `${Math.round(a.y)}px`;
      label.root.classList.toggle('says', a.says);
      if (label.shownText !== a.text) {
        label.shownText = a.text;
        label.text.textContent = a.text;
      }
      const p = a.progress === null ? -1 : Math.round(a.progress * 100);
      if (p === label.shownProgress) return;
      label.shownProgress = p;
      label.bar.style.display = p < 0 ? 'none' : '';
      (label.bar.firstElementChild as HTMLElement).style.width = `${Math.max(0, p)}%`;
    });
  }

  private newLabel(): Label {
    const root = el('lh lh-kid');
    root.innerHTML = '<div></div><div class="lh-bar"><i></i></div>';
    root.style.display = this.visible ? '' : 'none';
    // Before the rest of the interface, so windows and panels cover the labels.
    this.parent.insertBefore(root, this.top);
    return { root, text: root.firstElementChild as HTMLElement, bar: root.querySelector('.lh-bar') as HTMLElement, shownText: '', shownProgress: -2 };
  }

  toast(text: string): void {
    const f = this.fields.get('toast');
    if (!f) return;
    f.textContent = text;
    f.style.opacity = '1';
    this.toastTimer = 3;
  }

  showSummary(s: Ledger): void {
    const lines = [`${s.sold} cups sold`, `${formatMoney(s.revenue + s.tips)} in, ${formatMoney(spent(s))} out`];
    if (s.tips > 0) lines.push(`${formatMoney(s.tips)} of it in tips`);
    // Taste counts only once the player can make recipes; before that `liked` stays 0 and nobody remarks on a cup.
    if (s.liked > 0) lines.push(`${percent(s.liked / s.sold)} to people's taste`);
    const heardMost = REMARKS.reduce((a, b) => (s.remarks[b] > s.remarks[a] ? b : a));
    if (s.remarks[heardMost] > 0) lines.push(`Heard most: <i>“${REMARK_TEXT[heardMost]}”</i> (${s.remarks[heardMost]}×)`);
    if (s.missed > 0) lines.push(`${s.missed}× found it sold out`);
    if (s.pricey > 0) lines.push(`${s.pricey}× found it too pricey`);
    if (s.angry > 0) lines.push(`${s.angry} angry ${s.angry === 1 ? 'customer' : 'customers'}`);
    this.summary.innerHTML = `<h2>Day ${s.day} is over</h2>${lines.join('<br>')}`;
    this.summary.style.opacity = '1';
    this.summaryTimer = 6;
  }

  dispose(): void {
    for (const e of [this.style, this.top, this.goals, this.tools, this.win, this.bottom, this.help, this.summary, this.cheer, ...this.labels.map((l) => l.root)]) e.remove();
  }
}

function el(className: string): HTMLDivElement {
  const d = document.createElement('div');
  d.className = className;
  return d;
}
