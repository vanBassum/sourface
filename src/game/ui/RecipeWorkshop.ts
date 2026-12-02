import { RECIPE } from '../play/balance';
import { ITEMS, type Item, type Lemonade } from '../play/Lemonade';
import { FLAVOURS, type Flavour, type Recipe, type Taste, cupsOf, match, mostOf, sameRecipe, score, spaceOf, tasteOf, tipShare } from '../play/Recipe';
import { escapeHtml, formatMoney, percent } from './format';
import { ICON_HTML, ITEM_ICON, icon } from './icons';

const ITEM_NAME: Record<Item, string> = { lemons: 'Lemons', sugar: 'Sugar', water: 'Water' };
const FLAVOUR_NAME: Record<Flavour, string> = { sour: 'Sour', sweet: 'Sweet', light: 'Light' };
const FLAVOUR_ICON: Record<Flavour, string> = { sour: 'lemon', sweet: 'sugar', light: 'water' };
const ITEM_COLOR: Record<Item, string> = { lemons: '#f4cf3a', sugar: '#f2f0ea', water: '#4a9be0' };
const FLAVOUR_COLOR: Record<Flavour, string> = { sour: '#f4cf3a', sweet: '#ef86ae', light: '#4a9be0' };
/** Which ingredient to change for each flavour, for the tips. */
const MORE: Record<Flavour, string> = { sour: 'More lemons make it sourer', sweet: 'More sugar makes it sweeter', light: 'More water makes it lighter' };
const LESS: Record<Flavour, string> = { sour: 'Fewer lemons make it less sour', sweet: 'Less sugar makes it less sweet', light: 'Less water makes it stronger' };
/** Drink colours in the bottles: what a recipe tastes of most shows. */
const DRINK: Record<Flavour, [number, number, number]> = { sour: [244, 207, 58], sweet: [240, 140, 176], light: [150, 205, 240] };
const TYPICAL: Taste = { sour: 0.45, sweet: 0.2, light: 0.35 };

export const WORKSHOP_CSS = `
.lh-win.lh-wide { top: calc(50% - 10px); left: 50%; transform: translate(-50%, -50%); width: min(1060px, calc(100vw - 32px)); max-height: calc(100vh - 180px);
  padding: 0; background: #7a5232; border-color: #3a2414; box-shadow: inset 0 0 0 3px #9a6a40, 0 5px 0 #2e1d12; }
.lw-head { display: flex; align-items: center; gap: 10px; padding: 10px 12px 0; }
.lw-plate { display: flex; align-items: center; gap: 10px; padding: 4px 18px 4px 10px; background: #5a3a22; color: #fbefd2; border: 3px solid #3a2414; border-radius: 9px;
  font-size: 24px; font-weight: 800; text-shadow: 0 2px 0 #2e1d12; box-shadow: inset 0 0 0 2px #7a5232; }
.lw-plate .lh-icon { width: 30px; }
.lw-cols { display: grid; grid-template-columns: 220px minmax(300px, 1fr) minmax(290px, 1fr); gap: 10px; padding: 10px 12px; }
@media (max-width: 920px) { .lw-cols { grid-template-columns: 1fr; } }
.lw-panel { background: #fbefd2; border: 3px solid #4a2f1e; border-radius: 10px; box-shadow: inset 0 0 0 2px #f6dfae; padding: 8px 10px; }
.lw-right { display: flex; flex-direction: column; gap: 10px; }
.lw-banner { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: -8px -10px 8px; padding: 6px 10px; background: #6a462c; color: #fbefd2;
  font-size: 19px; font-weight: 800; border-radius: 6px 6px 0 0; text-shadow: 0 1px 0 #2e1d12; }
.lw-sec { display: flex; align-items: center; justify-content: space-between; gap: 8px; margin: 8px -4px 6px; padding: 4px 8px; background: #f1dcae; border-radius: 6px; font-size: 16px; font-weight: 800; }
.lw-sec small { font-weight: 600; opacity: 0.7; }
.lw-item-wrap { position: relative; margin-bottom: 6px; }
.lh .lw-item { width: 100%; height: auto; display: flex; align-items: center; gap: 8px; padding: 6px 34px 6px 8px; text-align: left; background: #fff6df;
  border: 2px solid #d9bf8c; box-shadow: none; border-radius: 8px; font-weight: 700; }
.lh .lw-item:hover { background: #fff0c8; }
.lh .lw-item.on { color: #3a2a1c; background: #f8de7a; border-color: #d79e24; box-shadow: 0 0 0 2px #f6c94a; }
.lw-item .lh-icon { width: 20px; }
.lw-item small { display: block; font-size: 12px; font-weight: 600; opacity: 0.75; }
.lh .lw-star { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); min-width: 0; height: auto; padding: 0 3px; background: none; border: 0; box-shadow: none;
  font-size: 21px; line-height: 1; color: #c8a878; }
.lh .lw-star:hover { background: none; color: #e8a81c; }
.lh .lw-star.on { color: #e8a81c; background: none; box-shadow: none; text-shadow: 0 1px 0 #6a462c; }
.lh .lw-new { width: 100%; height: auto; padding: 8px; background: none; border: 2px dashed #c4a06a; box-shadow: none; font-weight: 700; }
.lh .lw-new:hover { background: #fff0c8; }
.lh .lw-plus { min-width: 30px; height: 30px; padding: 0; border-radius: 50%; background: #5aa83a; color: #fff; box-shadow: inset 0 -3px 0 #3d7a26; font-size: 20px; line-height: 1; }
.lw-title { display: flex; align-items: center; gap: 10px; }
.lw-title .lh-icon { width: 64px; }
.lw-name { font-size: 24px; font-weight: 800; line-height: 1.1; }
.lw-name small { font-size: 16px; font-weight: 700; opacity: 0.75; }
.lh .lw-pen { min-width: 0; height: auto; padding: 0 4px; background: none; border: 0; box-shadow: none; font-size: 18px; }
.lw-chips { display: flex; flex-wrap: wrap; gap: 6px; margin-top: 6px; }
.lw-chip { display: inline-flex; align-items: center; gap: 4px; padding: 1px 8px; background: #fff6df; border: 2px solid #d9bf8c; border-radius: 7px; font-size: 13px; font-weight: 700; }
.lw-chip .lh-icon { width: 14px; }
.lw-chip.warn { border-color: #d0703c; color: #a8432f; }
.lh button.lw-chip { height: auto; min-width: 0; box-shadow: none; }
.lw-total { display: inline-flex; align-items: center; gap: 6px; padding: 1px 4px 1px 10px; background: #5a3a22; color: #fbefd2; border-radius: 7px; font-size: 14px; }
.lw-ok, .lw-no { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; flex: none; border-radius: 50%; color: #fff; font-size: 13px;
  font-weight: 900; border: 2px solid #2e5a1e; background: #5aa83a; }
.lw-no { border-color: #7a2a1e; background: #c8483c; }
.lw-row { display: flex; align-items: center; gap: 8px; margin: 5px 0; white-space: nowrap; }
.lw-row > .lh-icon { width: 22px; }
.lw-label { min-width: 74px; font-weight: 700; }
.lw-label small { display: block; font-size: 11px; font-weight: 600; opacity: 0.7; margin-top: -3px; }
.lw-slider { -webkit-appearance: none; appearance: none; flex: 1; min-width: 80px; height: 14px; margin: 0; border-radius: 7px; border: 2px solid #b48a5a;
  background: linear-gradient(to right, var(--c) var(--p), #e3cf9e var(--p)); cursor: pointer; }
.lw-slider::-webkit-slider-thumb { -webkit-appearance: none; width: 24px; height: 24px; border-radius: 50%; background: #fbefd2; border: 3px solid #6a462c; box-shadow: 0 2px 0 #2e1d12; }
.lw-slider::-moz-range-thumb { width: 18px; height: 18px; border-radius: 50%; background: #fbefd2; border: 3px solid #6a462c; box-shadow: 0 2px 0 #2e1d12; }
.lw-box { min-width: 50px; text-align: center; padding: 1px 6px; background: #fff6df; border: 2px solid #d9bf8c; border-radius: 6px; font-weight: 800; font-size: 16px; }
.lw-bar { position: relative; flex: 1; min-width: 80px; height: 14px; border: 2px solid #b48a5a; border-radius: 4px; background: #e3cf9e; overflow: hidden; }
.lw-bar::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(to right, transparent 0 calc(10% - 2px), rgba(74, 47, 30, 0.3) calc(10% - 2px) 10%); }
.lw-bar > .fill { position: absolute; top: 0; bottom: 0; left: 0; background: var(--c); }
.lw-bar > .range { position: absolute; top: 0; bottom: 0; background: #7cc04a; }
.lw-bar > .best { position: absolute; top: 0; bottom: 0; width: 4px; margin-left: -2px; background: #2e3a1c; z-index: 1; }
.lw-bar > .now { position: absolute; top: 0; bottom: 0; width: 4px; margin-left: -2px; background: #fbefd2; border: 1px solid #6a462c; z-index: 1; }
.lw-score { min-width: 48px; text-align: right; font-weight: 800; }
.lw-score small { font-weight: 600; opacity: 0.6; }
.lw-legend { display: flex; flex-wrap: wrap; gap: 2px 14px; margin-top: 6px; font-size: 12px; opacity: 0.85; }
.lw-legend i { display: inline-block; vertical-align: middle; margin-right: 4px; }
.lw-city { display: flex; align-items: center; justify-content: center; gap: 6px; margin-bottom: 6px; }
.lw-city > span { display: flex; align-items: center; gap: 6px; padding: 2px 16px; background: #8a6040; color: #fbefd2; border-radius: 7px; font-weight: 800; font-size: 17px; }
.lw-city .lh-icon { width: 14px; }
.lw-match { display: grid; grid-template-columns: 1fr auto; gap: 8px; align-items: center; }
.lw-medal { display: flex; align-items: center; gap: 8px; }
.lw-medal .lh-icon { width: 40px; }
.lw-matchbar { flex: 1; height: 18px; border: 2px solid #4a2f1e; border-radius: 9px; background: #e3cf9e; overflow: hidden; }
.lw-matchbar > i { display: block; height: 100%; background: linear-gradient(#8ad05a, #4f9a3a); }
.lw-checks { display: grid; grid-template-columns: 1fr auto; gap: 10px; margin-top: 8px; }
.lw-tipbox { display: flex; flex-direction: column; align-items: center; justify-content: center; gap: 2px; padding: 6px 12px; background: #fff6df; border: 2px solid #d9bf8c;
  border-radius: 8px; font-weight: 800; }
.lw-tipbox b { display: flex; align-items: center; gap: 6px; font-size: 26px; }
.lw-tipbox .lh-icon { width: 32px; }
.lw-foot { display: flex; align-items: center; gap: 8px; padding: 0 12px 12px; flex-wrap: wrap; }
.lh .lw-foot > button { height: 38px; padding: 0 16px; }
.lh button.lw-save { background: #5aa83a; color: #fff; box-shadow: inset 0 -3px 0 #3d7a26; }
.lh button.lw-save:hover { background: #6cc046; }
.lw-hint { flex: 1; min-width: 260px; display: flex; align-items: center; gap: 10px; padding: 5px 12px; background: #fbefd2; border: 3px solid #4a2f1e; border-radius: 9px; font-size: 14px; }
.lw-hint .lh-icon { width: 18px; }
`;

const bottle = (r: Recipe): string => {
  // Each flavour counts by how far above the usual it is: the strongest one colours the drink.
  const t = tasteOf(r);
  const w = FLAVOURS.map((f) => Math.max(0.01, t[f] / TYPICAL[f]) ** 4);
  const total = w.reduce((a, b) => a + b, 0);
  const rgb = [0, 1, 2].map((k) => FLAVOURS.reduce((s, f, i) => s + (DRINK[f][k] * w[i]) / total, 0));
  const hex = (c: number[]): string => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  return icon('bottle', 2, { L: hex(rgb), D: hex(rgb.map((v) => v * 0.78)) });
};

const lw = (cls: string, ...cells: string[]): string => `<div class="${cls}">${cells.join('')}</div>`;
const live = (key: string, html: string, tag = 'div', cls = ''): string => `<${tag} data-live="${key}"${cls ? ` class="${cls}"` : ''}>${html}</${tag}>`;
const fmt = (n: number): string => String(Math.round(n));

/**
 * The recipe workshop: the player's recipes, the mix of the one being edited, what it tastes like,
 * and what the village seems to like (learned from the customers Sam served).
 */
export class RecipeWorkshop {
  /** The recipe being looked at, and its unsaved changes (null: none). */
  private selected = 0;
  private draft: Recipe | null = null;

  private current(sim: Lemonade): Recipe {
    this.selected = Math.min(this.selected, sim.recipes.length - 1);
    return this.draft ?? sim.recipes[this.selected].recipe;
  }

  /** Opens the workshop on the recipe being brewed. */
  reset(sim: Lemonade | null): void {
    this.selected = sim?.brewing ?? 0;
    this.draft = null;
  }

  /** A slider moved; returns the amount that fits in the jug. */
  slide(sim: Lemonade, item: Item, value: number): number {
    const r = this.current(sim);
    const amount = Math.min(value, mostOf(r, item, sim.jug.holds));
    const next = { ...r, [item]: amount };
    this.draft = sameRecipe(next, sim.recipes[this.selected].recipe) ? null : next;
    return amount;
  }

  /** A button of the workshop (`w-...`); returns false if it was not one. */
  act(sim: Lemonade, name: string, arg: string): boolean {
    const i = Number(arg);
    const named = sim.recipes[this.selected];
    switch (name) {
      case 'w-select':
        this.selected = i;
        this.draft = null;
        return true;
      case 'w-brew':
        // Starring the recipe being edited brews it with its changes.
        if (i === this.selected && this.draft) this.save(sim);
        sim.brewRecipe(i);
        return true;
      case 'w-save':
        this.save(sim);
        return true;
      case 'w-new': {
        const name = window.prompt('Name of the new recipe', `${named.name} 2`);
        if (!name) return true;
        const at = sim.addRecipe(name, this.current(sim));
        if (at < 0) window.alert(`You can keep at most ${RECIPE.maxSaved} recipes.`);
        else {
          this.selected = at;
          this.draft = null;
        }
        return true;
      }
      case 'w-rename': {
        const name = window.prompt('New name', named.name);
        if (name) sim.renameRecipe(this.selected, name);
        return true;
      }
      case 'w-delete':
        if (sim.recipes.length > 1 && window.confirm(`Throw away the recipe "${named.name}"?`)) {
          sim.deleteRecipe(this.selected);
          this.selected = Math.max(0, this.selected - 1);
          this.draft = null;
        }
        return true;
      default:
        return false;
    }
  }

  private save(sim: Lemonade): void {
    if (this.draft) sim.saveRecipe(this.selected, this.draft);
    this.draft = null;
  }

  html(sim: Lemonade): string {
    const r = this.current(sim);
    const named = sim.recipes[this.selected];
    const brewing = this.selected === sim.brewing;
    const lv = this.live(sim);

    const list = sim.recipes
      .map((s, i) => {
        const on = i === this.selected;
        const star = i === sim.brewing;
        const shown = on ? r : s.recipe;
        return `<div class="lw-item-wrap"><button class="lw-item${on ? ' on' : ''}" data-a="w-select:${i}">${bottle(shown)}<span>${escapeHtml(s.name)}${star ? '<small>(brewing)</small>' : ''}</span></button><button class="lw-star${star ? ' on' : ''}" data-a="w-brew:${i}" title="${star ? 'Being brewed' : 'Brew this recipe'}">${star ? '★' : '☆'}</button></div>`;
      })
      .join('');
    const left = lw(
      'lw-panel',
      `<div class="lw-banner">Recipes<button class="lw-plus" data-a="w-new" title="New variant of this recipe">+</button></div>`,
      list,
      sim.recipes.length < RECIPE.maxSaved ? `<button class="lw-new" data-a="w-new">＋ New variant…</button>` : '',
    );

    const slider = (item: Item): string => {
      // The slider goes as far as the jug would take with nothing else in it; it stops where the jug is full.
      const min = RECIPE.min[item];
      const max = mostOf(RECIPE.min, item, sim.jug.holds);
      const p = ((r[item] - min) / Math.max(1, max - min)) * 100;
      return lw(
        'lw-row',
        ICON_HTML[ITEM_ICON[item]],
        `<span class="lw-label">${ITEM_NAME[item]}${live(`units-${item}`, this.units(r, item), 'small')}</span>`,
        `<input class="lw-slider" type="range" data-r="${item}" min="${min}" max="${max}" step="1" value="${r[item]}" style="--c:${ITEM_COLOR[item]};--p:${p}%">`,
        live(`amount-${item}`, String(r[item]), 'span', 'lw-box'),
      );
    };
    const chips = [
      live('cups', lv.cups, 'span', 'lw-chip'),
      brewing ? '<span class="lw-chip">★ Brewing now</span>' : `<button class="lw-chip" data-a="w-brew:${this.selected}">☆ Brew this one</button>`,
      this.draft ? '<span class="lw-chip warn">Unsaved changes</span>' : '',
    ];
    const middle = lw(
      'lw-panel',
      lw(
        'lw-title',
        icon('pitcher', 4),
        `<div><div class="lw-name">${escapeHtml(named.name)} ${brewing ? '<small>(brewing)</small>' : ''}<button class="lw-pen" data-a="w-rename" title="Rename">✎</button></div><div class="lw-chips">${chips.join('')}</div></div>`,
      ),
      `<div class="lw-sec">Ingredients <small>per batch</small>${live('jug', lv.jug, 'span', 'lw-total')}</div>`,
      ...ITEMS.map(slider),
      `<div class="lw-sec">Taste profile <small>(calculated)</small><span title="Sour, sweet and light on a scale of 10, from how much of each is in the jug. A bucket of water counts double.">ⓘ</span></div>`,
      live('profile', lv.profile),
      live('cost', lv.cost),
    );

    const right = lw(
      'lw-right',
      lw(
        'lw-panel',
        '<div class="lw-banner">Customer preferences</div>',
        `<div class="lw-city"><button disabled title="Other villages come later">‹</button><span>${ICON_HTML.pin}${escapeHtml(sim.villageName)}</span><button disabled title="Other villages come later">›</button></div>`,
        live('prefs', lv.prefs),
        `<div class="lw-legend"><span><i style="width:18px;height:10px;background:#7cc04a"></i>Liked range (village average)</span><span><i style="width:4px;height:12px;background:#2e3a1c"></i>Best (happiest customers)</span><span><i style="width:4px;height:12px;background:#fbefd2;border:1px solid #6a462c"></i>This recipe</span></div>`,
      ),
      lw('lw-panel', live('match', lv.match)),
    );

    return [
      `<div class="lw-head"><span class="lw-plate">${icon('bottle', 3, { L: '#f4cf3a', D: '#d49a1c' })}Lemonade Workshop</span><span class="lh-grow"></span><button class="lh-close" data-a="close">×</button></div>`,
      `<div class="lw-cols">${left}${middle}${right}</div>`,
      lw(
        'lw-foot',
        `<button class="lw-save" data-a="w-save"${this.draft ? '' : ' disabled'}>💾 Save</button>`,
        `<button data-a="w-new"${sim.recipes.length < RECIPE.maxSaved ? '' : ' disabled'}>Save as…</button>`,
        `<button data-a="w-delete"${sim.recipes.length > 1 ? '' : ' disabled'}>🗑 Delete</button>`,
        `<div class="lw-hint">${ICON_HTML.bulb}${live('hint', lv.hint, 'span')}</div>`,
      ),
    ].join('');
  }

  /** Puts the parts that follow the recipe being edited into the window, without rebuilding it (sliders keep working). */
  patch(root: HTMLElement, sim: Lemonade): void {
    const parts = this.live(sim);
    for (const e of root.querySelectorAll<HTMLElement>('[data-live]')) {
      const html = parts[e.dataset.live ?? ''];
      if (html !== undefined && e.innerHTML !== html) e.innerHTML = html;
    }
  }

  /** What an ingredient adds to the batch. */
  private units(r: Recipe, item: Item): string {
    if (item === 'sugar') return 'only sweetens';
    const cups = r[item] * RECIPE.cupsFrom[item];
    return `+${cups} ${cups === 1 ? 'cup' : 'cups'}`;
  }

  private live(sim: Lemonade): Record<string, string> {
    const r = this.current(sim);
    const t = tasteOf(r);
    const heard = sim.heard;
    const liked = heard.mean();
    const parts: Record<string, string> = {};
    for (const item of ITEMS) {
      parts[`units-${item}`] = this.units(r, item);
      parts[`amount-${item}`] = String(r[item]);
    }
    const cups = cupsOf(r);
    parts.cups = `${ICON_HTML.cup}${cups} cups per batch`;
    const full = spaceOf(r) >= sim.jug.holds;
    parts.jug = `${full ? 'Jug full' : 'Jug'}: ${spaceOf(r)} / ${sim.jug.holds} parts <span class="lw-ok">✓</span>`;

    parts.profile = FLAVOURS.map((f) => {
      const s = score(t, f);
      return lw(
        'lw-row',
        ICON_HTML[FLAVOUR_ICON[f]],
        `<span class="lw-label">${f === 'light' ? 'Lightness' : FLAVOUR_NAME[f]}</span>`,
        `<span class="lw-bar" style="--c:${FLAVOUR_COLOR[f]}"><i class="fill" style="width:${s * 10}%"></i></span>`,
        `<span class="lw-score">${s.toFixed(1)}<small> / 10</small></span>`,
      );
    }).join('');

    const cost = sim.cupCost(r);
    const total = cost.lemons + cost.sugar + cost.water;
    const margin = sim.price - total;
    parts.cost = lw(
      'lw-row',
      `<span>Cost per cup <b>≈ ${formatMoney(Math.round(total))}</b></span>`,
      '<span class="lh-grow"></span>',
      `<span>left of ${formatMoney(sim.price)}: <b${margin < 0 ? ' class="lh-warn"' : ''}>≈ ${formatMoney(Math.round(margin))}</b></span>`,
    );

    parts.prefs = FLAVOURS.map((f) => {
      const range = heard.range(f);
      const now = score(t, f);
      const marks = range
        ? `<i class="range" style="left:${range.lo * 10}%;width:${(range.hi - range.lo) * 10}%"></i><i class="best" style="left:${range.best * 10}%"></i>`
        : '';
      return lw(
        'lw-row',
        ICON_HTML[FLAVOUR_ICON[f]],
        `<span class="lw-label">${FLAVOUR_NAME[f]}</span>`,
        `<span class="lw-bar">${marks}<i class="now" style="left:${now * 10}%"></i></span>`,
        `<span class="lw-box">${range ? `${fmt(range.lo)} – ${fmt(range.hi)}` : '?'}</span>`,
      );
    }).join('') + `<div class="lh-dim" style="text-align:center">${heard.n === 0 ? `Nobody in ${escapeHtml(sim.villageName)} told ${sim.kid.name} how they like it yet.` : `What ${heard.n} ${heard.n === 1 ? 'customer' : 'customers'} told ${sim.kid.name}: the more customers, the surer.`}</div>`;

    if (liked) {
      const m = match(t, liked);
      const generosity = sim.villagers.reduce((s, v) => s + v.generosity, 0) / Math.max(1, sim.villagers.length);
      const tip = tipShare(m) * generosity;
      const checks = FLAVOURS.map((f) => {
        const range = heard.range(f);
        const s = score(t, f);
        if (!range || (s >= range.lo && s <= range.hi)) return lw('lw-row', '<span class="lw-ok">✓</span>', `${FLAVOUR_NAME[f]} within liking`);
        return lw('lw-row', '<span class="lw-no">✗</span>', s > range.hi ? `Too ${f === 'light' ? 'watery' : FLAVOUR_NAME[f].toLowerCase()}` : `Not ${FLAVOUR_NAME[f].toLowerCase()} enough`);
      }).join('');
      parts.match = [
        lw('lw-match', lw('lw-medal', ICON_HTML.medal, `<div style="flex:1"><b style="font-size:17px">Match with ${escapeHtml(sim.villageName)}</b>${lw('lw-row', `<span class="lw-matchbar"><i style="width:${m * 100}%"></i></span>`)}</div>`), `<span class="lw-box" style="font-size:22px">${percent(m)}</span>`),
        lw('lw-checks', `<div>${checks}</div>`, `<div class="lw-tipbox">Expected tip<b>${ICON_HTML.coins}+${percent(tip)}</b></div>`),
      ].join('');
    } else {
      parts.match = lw('lw-match', lw('lw-medal', ICON_HTML.medal, `<div><b style="font-size:17px">Match with ${escapeHtml(sim.villageName)}'s taste</b><div class="lh-dim">Sell a few cups first: ${sim.kid.name} asks every customer how they like it.</div></div>`), '<span class="lw-box" style="font-size:22px">?</span>');
    }

    parts.hint = this.hint(sim, t);
    return parts;
  }

  private hint(sim: Lemonade, t: Taste): string {
    const heard = sim.heard;
    if (heard.n === 0) return `Tip: serve some customers. ${sim.kid.name} learns what ${escapeHtml(sim.villageName)} likes from every cup sold.`;
    let worst: { f: Flavour; off: number } | null = null;
    for (const f of FLAVOURS) {
      const range = heard.range(f);
      if (!range) continue;
      const s = score(t, f);
      const off = s > range.hi ? s - range.hi : s < range.lo ? s - range.lo : 0;
      if (off !== 0 && (!worst || Math.abs(off) > Math.abs(worst.off))) worst = { f, off };
    }
    if (worst) return `Tip: ${(worst.off > 0 ? LESS : MORE)[worst.f].toLowerCase()}, closer to the taste of ${escapeHtml(sim.villageName)}.`;
    if (this.draft) return this.selected === sim.brewing ? `Tip: save, and ${sim.kid.name} brews it from the next jug on.` : `Tip: save it, then click its star to have ${sim.kid.name} brew it.`;
    if (this.selected !== sim.brewing) return `Tip: click the star to have ${sim.kid.name} brew this recipe.`;
    return `Spot on for the taste of ${escapeHtml(sim.villageName)}.`;
  }
}
