import { RECIPE, TASTE } from '../play/balance';
import { cupsSoldEver } from '../play/progression';
import type { Lemonade } from '../play/Lemonade';
import { ITEMS, type Item } from '../play/Storage';
import { FLAVOURS, type Flavour, REMARKS, type Recipe, type Remark, type Taste, cupsOf, match, mostOf, sameRecipe, score, spaceOf, tasteOf, tipShare } from '../play/Recipe';
import { escapeHtml, formatMoney, percent } from './format';
import { ICON_HTML, ITEM_ICON, icon } from './icons';
import { btn, lw, windowHead } from './panel';

const ITEM_NAME: Record<Item, string> = { lemons: 'Lemons', sugar: 'Sugar', water: 'Water' };
const FLAVOUR_NAME: Record<Flavour, string> = { sour: 'Sour', sweet: 'Sweet', light: 'Light' };
const FLAVOUR_ICON: Record<Flavour, string> = { sour: 'lemon', sweet: 'sugar', light: 'water' };
const ITEM_COLOR: Record<Item, string> = { lemons: '#f4cf3a', sugar: '#f6f3ec', water: '#4a9be0' };
/** Drink colours in the bottles: what a recipe tastes of most shows. */
const DRINK: Record<Flavour, [number, number, number]> = { sour: [244, 207, 58], sweet: [240, 140, 176], light: [150, 205, 240] };
/** What customers think of their cup, in their words. */
export const REMARK_TEXT: Record<Remark, string> = {
  perfect: 'Perfectly refreshing!',
  moreSour: 'Could use more lemon!',
  lessSour: 'Way too sour for me.',
  moreSweet: 'Needs a bit more sugar.',
  lessSweet: 'A little too sweet for me.',
  moreLight: 'Too strong, add some water?',
  lessLight: 'Tastes like water…',
};
const TYPICAL: Taste = { sour: 0.45, sweet: 0.2, light: 0.35 };

export const WORKSHOP_CSS = `
.rw-cols { display: grid; grid-template-columns: 230px minmax(330px, 1fr) minmax(300px, 1fr); gap: 10px; padding: 10px 12px; }
@media (max-width: 920px) { .rw-cols { grid-template-columns: 1fr; } }
.rw-item-wrap { position: relative; margin-bottom: 6px; }
.lh .rw-item { width: 100%; height: auto; display: flex; align-items: center; gap: 8px; padding: 6px 34px 6px 8px; text-align: left; background: #fff6df;
  border: 2px solid #d9bf8c; box-shadow: none; border-radius: 8px; font-weight: 700; }
.lh .rw-item:hover { background: #fff0c8; }
.lh .rw-item.on { color: #3a2a1c; background: #f8de7a; border-color: #d79e24; box-shadow: 0 0 0 2px #f6c94a; }
.rw-item .lh-icon { width: 20px; }
.rw-item small { display: block; font-size: 12px; font-weight: 600; opacity: 0.75; }
.lh .rw-star { position: absolute; right: 6px; top: 50%; transform: translateY(-50%); min-width: 0; height: auto; padding: 0 3px; background: none; border: 0; box-shadow: none;
  font-size: 21px; line-height: 1; color: #c8a878; }
.lh .rw-star:hover { background: none; color: #e8a81c; }
.lh .rw-star.on { color: #e8a81c; background: none; box-shadow: none; text-shadow: 0 1px 0 #6a462c; }
.lh .rw-plus { min-width: 30px; height: 30px; padding: 0; border-radius: 50%; background: #5aa83a; color: #fff; box-shadow: inset 0 -3px 0 #3d7a26; font-size: 20px; line-height: 1; }
.rw-top { display: flex; gap: 10px; align-items: stretch; }
.rw-title { flex: 1; display: flex; align-items: center; gap: 10px; min-width: 0; }
.rw-title > .lh-icon { width: 48px; }
.rw-name { font-size: 22px; font-weight: 800; line-height: 1.1; display: flex; align-items: center; gap: 4px; }
.lh .rw-pen { min-width: 0; height: auto; padding: 0 4px; background: none; border: 0; box-shadow: none; font-size: 17px; }
.rw-chip { display: inline-flex; align-items: center; gap: 4px; margin-top: 6px; padding: 1px 8px; background: #fff6df; border: 2px solid #d9bf8c; border-radius: 7px; font-size: 13px; font-weight: 700; }
.rw-chip .lh-icon { width: 14px; }
.rw-jug { display: flex; flex-direction: column; justify-content: center; gap: 4px; padding: 6px 10px; background: #fff6df; border: 2px solid #d9bf8c; border-radius: 8px; }
.rw-jug .lw-row { margin: 0; gap: 6px; font-size: 13px; }
.rw-jug .lh-icon { width: 24px; }
.rw-sec { margin: 10px -4px 6px; padding: 4px 8px; background: #f1dcae; border-radius: 6px; font-size: 16px; font-weight: 800; }
.rw-ing { display: grid; grid-template-columns: 24px 70px auto minmax(60px, 1fr); align-items: center; gap: 8px; padding: 4px 6px; margin-bottom: 4px;
  background: #fff6df; border: 2px solid #ecd6a8; border-radius: 8px; }
.rw-ing .lh-icon { width: 22px; }
.rw-step { display: inline-flex; align-items: center; gap: 4px; }
.rw-step b { min-width: 26px; text-align: center; font-size: 17px; }
.rw-seg { display: flex; gap: 2px; height: 14px; padding: 2px; border: 2px solid #b48a5a; border-radius: 4px; background: #e3cf9e; }
.rw-seg > i { flex: 1; border-radius: 1px; background: #f1e2bd; }
.rw-seg > i.on { background: var(--c); box-shadow: inset 0 -2px 0 rgba(0,0,0,0.15); }
.rw-city { display: flex; align-items: center; justify-content: center; gap: 6px; margin-bottom: 8px; }
.rw-city > span { display: flex; align-items: center; gap: 6px; padding: 2px 16px; background: #fff6df; border: 2px solid #d9bf8c; border-radius: 7px; font-weight: 800; font-size: 16px; }
.rw-city .lh-icon { width: 14px; }
.rw-taste { display: grid; grid-template-columns: 24px 50px 1fr 40px; align-items: center; gap: 8px; margin: 6px 0; }
.rw-taste .lh-icon { width: 22px; }
.rw-taste b { text-align: right; }
.rw-taste b.off { color: #a8432f; }
.rw-bar { position: relative; height: 16px; border: 2px solid #b48a5a; border-radius: 4px; background: #e3cf9e; overflow: hidden; }
.rw-bar::after { content: ''; position: absolute; inset: 0; background: repeating-linear-gradient(to right, transparent 0 calc(10% - 2px), rgba(74, 47, 30, 0.2) calc(10% - 2px) 10%); }
.rw-thought { display: grid; grid-template-columns: 28px auto 1fr; align-items: baseline; gap: 6px; margin: 3px 0; font-size: 14px; }
.rw-thought > b { text-align: right; }
.rw-thought > span { opacity: 0.7; font-size: 12px; }
.rw-sec small { font-weight: 600; opacity: 0.7; font-size: 12px; margin-left: 6px; }
.rw-unknown { position: absolute; inset: 0; display: flex; align-items: center; justify-content: center; font-size: 11px; font-weight: 800; opacity: 0.6; z-index: 1; }
.rw-bar > .range { position: absolute; top: 0; bottom: 0; background: #7cc04a; }
.rw-bar > .now { position: absolute; top: -1px; bottom: -1px; width: 6px; margin-left: -3px; background: #fbefd2; border: 2px solid #3a2a1c; border-radius: 2px; z-index: 1; }
.rw-legend { display: flex; justify-content: space-between; gap: 8px; margin: 6px 0 2px; font-size: 12px; opacity: 0.85; }
.rw-legend i { display: inline-block; vertical-align: middle; margin-right: 4px; }
.rw-score { display: grid; grid-template-columns: 1fr 1fr; margin-top: 10px; background: #fff6df; border: 2px solid #d9bf8c; border-radius: 8px; }
.rw-score > div { display: flex; flex-direction: column; align-items: center; padding: 6px; font-weight: 700; }
.rw-score > div + div { border-left: 2px solid #ecd6a8; }
.rw-score b { display: flex; align-items: center; gap: 6px; font-size: 26px; line-height: 1.2; }
.rw-score b.good { color: #3f7a2a; }
.rw-score .lh-icon { width: 28px; }
.rw-note { margin-top: 6px; font-size: 13px; opacity: 0.75; text-align: center; white-space: normal; }
.rw-tip { position: relative; margin: 4px 0 14px; padding: 7px 12px; background: #fff; border: 3px solid #4a2f1e; border-radius: 12px; font-size: 14px; font-weight: 700;
  white-space: normal; box-shadow: 0 3px 0 #2e1d12; animation: rw-bob 1.4s ease-in-out infinite; }
.rw-tip::after { content: ''; position: absolute; left: var(--at, 28px); bottom: -11px; border: 8px solid transparent; border-top-color: #4a2f1e; border-bottom: 0; }
.rw-tip.right { --at: calc(100% - 70px); margin: 0 12px 10px; }
@keyframes rw-bob { 0%, 100% { transform: translateY(0); } 50% { transform: translateY(-3px); } }
.rw-foot { display: flex; align-items: center; gap: 8px; margin: 0 12px 12px; padding: 6px 10px; background: #fbefd2; border: 3px solid #4a2f1e; border-radius: 9px; }
.rw-foot > span { flex: 1; font-size: 15px; }
.lh .rw-foot > button { height: 36px; padding: 0 16px; }
.lh button.rw-save { background: #f6c94a; }
`;

/** A bottle of the drink a recipe makes, in its colour. */
export const bottle = (r: Recipe, scale = 2): string => {
  // Each flavour counts by how far above the usual it is: the strongest one colours the drink.
  const t = tasteOf(r);
  const w = FLAVOURS.map((f) => Math.max(0.01, t[f] / TYPICAL[f]) ** 4);
  const total = w.reduce((a, b) => a + b, 0);
  const rgb = [0, 1, 2].map((k) => FLAVOURS.reduce((s, f, i) => s + (DRINK[f][k] * w[i]) / total, 0));
  const hex = (c: number[]): string => `#${c.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('')}`;
  return icon('bottle', scale, { L: hex(rgb), D: hex(rgb.map((v) => v * 0.78)) });
};


/** A bar of `total` blocks, the first `filled` in colour `color`. */
const segments = (filled: number, total: number, color: string): string =>
  `<span class="rw-seg" style="--c:${color}">${Array.from({ length: total }, (_, i) => `<i${i < filled ? ' class="on"' : ''}></i>`).join('')}</span>`;

/**
 * The recipe workshop: the player's recipes, the mix of the one being edited, and how its taste compares with what
 * the village likes (learned from the customers Sam served).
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

  /** One more or one less of an ingredient, as far as the jug and the recipe's minimum allow. */
  private change(sim: Lemonade, item: Item, delta: number): void {
    const r = this.current(sim);
    const amount = Math.max(RECIPE.min[item], Math.min(r[item] + delta, mostOf(r, item, sim.jug.holds)));
    const next = { ...r, [item]: amount };
    this.draft = sameRecipe(next, sim.recipes[this.selected].recipe) ? null : next;
  }

  /** A button of the workshop (`w-...`); returns false if it was not one. */
  act(sim: Lemonade, name: string, arg: string): boolean {
    const i = Number(arg);
    const named = sim.recipes[this.selected];
    switch (name) {
      case 'w-more':
      case 'w-less': {
        const item = ITEMS.find((it) => it === arg);
        if (item) this.change(sim, item, name === 'w-more' ? 1 : -1);
        return true;
      }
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
    const head = windowHead(icon('bottle', 3, { L: '#f4cf3a', D: '#d49a1c' }), 'Lemonade Workshop');
    const cost = sim.cupCost(r);
    const perCup = Math.round(cost.lemons + cost.sugar + cost.water);
    const foot = lw(
      'rw-foot',
      `<span>Estimated cost per cup: <b>${formatMoney(perCup)}</b></span>`,
      btn('w-new', 'Save as…', sim.recipes.length < RECIPE.maxSaved),
      btn('w-save', '💾 Save recipe', this.draft !== null, 'rw-save'),
    );
    const saveTip = this.firstSteps(sim) === 'save' ? `<div class="rw-tip right">Happy with it? Save the recipe and ${sim.kid.name} starts brewing it.</div>` : '';
    return head + `<div class="rw-cols">${this.list(sim, r)}${this.mix(sim, r)}${this.taste(sim, r)}</div>` + saveTip + foot;
  }

  /**
   * Where a new player is in making their first recipe, for the balloons that show the way: mixing it, saving it,
   * then listening to the first customers. Null once a cup has been sold.
   */
  private firstSteps(sim: Lemonade): 'mix' | 'save' | 'listen' | null {
    if (!sim.recipeChosen) return this.draft === null ? 'mix' : 'save';
    return cupsSoldEver(sim) === 0 ? 'listen' : null;
  }

  private list(sim: Lemonade, r: Recipe): string {
    const items = sim.recipes
      .map((s, i) => {
        const on = i === this.selected;
        const star = sim.recipeChosen && i === sim.brewing;
        return `<div class="rw-item-wrap"><button class="rw-item${on ? ' on' : ''}" data-a="w-select:${i}">${bottle(on ? r : s.recipe)}<span>${escapeHtml(s.name)}${star ? '<small>brewing</small>' : ''}</span></button><button class="rw-star${star ? ' on' : ''}" data-a="w-brew:${i}" title="${star ? 'Being brewed' : 'Brew this recipe'}">${star ? '★' : '☆'}</button></div>`;
      })
      .join('');
    const plus = sim.recipes.length < RECIPE.maxSaved ? btn('w-new', '+', true, 'rw-plus') : '';
    return lw('lw-panel', `<div class="lw-banner">Recipes${plus}</div>`, items);
  }

  /** The recipe being edited: its name, what a batch gives, the jug and the ingredients. */
  private mix(sim: Lemonade, r: Recipe): string {
    const named = sim.recipes[this.selected];
    const cups = cupsOf(r);
    const title = lw(
      'rw-title',
      bottle(r, 4),
      `<div><div class="rw-name">${escapeHtml(named.name)}${btn('w-rename', '✎', true, 'rw-pen')}${sim.recipes.length > 1 ? btn('w-delete', '🗑', true, 'rw-pen') : ''}</div>` +
        `<span class="rw-chip">${ICON_HTML.cup}${cups} ${cups === 1 ? 'cup' : 'cups'} per batch · ${Math.round(sim.brewMinutes(r))} min</span></div>`,
    );
    const used = spaceOf(r);
    const jug = lw('rw-jug', lw('lw-row', icon('pitcher', 2), `<span><b>Jug</b> ${used} / ${sim.jug.holds} parts</span>`), segments(used, sim.jug.holds, '#f4cf3a'));
    const rows = ITEMS.map((item) => {
      const most = mostOf(r, item, sim.jug.holds);
      const stepper = `<span class="rw-step">${btn(`w-less:${item}`, '−', r[item] > RECIPE.min[item])}<b>${r[item]}</b>${btn(`w-more:${item}`, '+', r[item] < most)}</span>`;
      return lw('rw-ing', ICON_HTML[ITEM_ICON[item]], `<b>${ITEM_NAME[item]}</b>`, stepper, segments(r[item], mostOf(RECIPE.min, item, sim.jug.holds), ITEM_COLOR[item]));
    }).join('');
    const tip = this.firstSteps(sim) === 'mix'
      ? `<div class="rw-tip">Mix your first lemonade: add lemons, sugar and water with <b>+</b>. Sour, sweet or light, it is up to you: the jug holds ${sim.jug.holds} parts.</div>`
      : '';
    return lw('lw-panel', lw('rw-top', title, jug), '<div class="rw-sec">Ingredients</div>', tip, rows);
  }

/**
   * What customers think, after Roller Coaster Tycoon's guest thoughts: the recipe's make-up and what customers said
   * about their cups today (or yesterday, before anyone tasted today). Exact numbers take market research.
   */
  private taste(sim: Lemonade, r: Recipe): string {
    if (sim.built.marketResearch) return this.research(sim, r);
    const t = tasteOf(r);
    const rows = FLAVOURS.map((f) => {
      const now = score(t, f);
      return lw('rw-taste', ICON_HTML[FLAVOUR_ICON[f]], `<b style="text-align:left">${FLAVOUR_NAME[f]}</b>`, `<span class="rw-bar"><i class="range" style="left:0;width:${now}%;background:#e8c870"></i></span>`, `<b>${Math.round(now)}%</b>`);
    }).join('');
    const day = sim.today.sold > 0 ? sim.today : (sim.history[sim.history.length - 1] ?? sim.today);
    const said = REMARKS.filter((k) => day.remarks[k] > 0).sort((a, b) => day.remarks[b] - day.remarks[a]);
    const listen = this.firstSteps(sim) === 'listen'
      ? `<div class="rw-tip">${sim.kid.name} is brewing it. Every customer says what they think of their cup: watch here, and change the recipe to make it better.</div>`
      : '';
    const thoughts = said.length === 0
      ? `<div class="rw-note">Nobody tasted it yet. ${sim.kid.name} hears what customers think of every cup.</div>`
      : said.map((k) => lw('rw-thought', `<b>${day.remarks[k]}</b>`, `<span>${day.remarks[k] === 1 ? 'customer' : 'customers'}:</span>`, `<i>“${REMARK_TEXT[k]}”</i>`)).join('');
    return lw(
      'lw-panel',
      '<div class="lw-banner">Taste &amp; Customers</div>',
      `<div class="rw-sec" style="margin-top:0">This recipe</div>`,
      rows,
      `<div class="rw-sec">What customers think <small>${day === sim.today ? 'today' : `day ${day.day}`}</small></div>`,
      listen,
      thoughts,
    );
  }

  /** With market research: the recipe's taste against what the village likes, and what that earns. */
  private research(sim: Lemonade, r: Recipe): string {
    const t = tasteOf(r);
    const heard = sim.heard;
    const village = escapeHtml(sim.villageName);
    const city = `<div class="rw-city"><button disabled title="Other villages come later">‹</button><span>${ICON_HTML.pin}${village}</span><button disabled title="Other villages come later">›</button></div>`;
    const rows = FLAVOURS.map((f) => {
      const range = heard.range(f);
      const now = score(t, f);
      const off = range !== null && (now < range.lo || now > range.hi);
      const liked = range ? `<i class="range" style="left:${range.lo}%;width:${range.hi - range.lo}%"></i>` : '';
      const unknown = range ? '' : `<span class="rw-unknown">? ${heard.n} / ${TASTE.reveal[f]} customers</span>`;
      return lw('rw-taste', ICON_HTML[FLAVOUR_ICON[f]], `<b style="text-align:left">${FLAVOUR_NAME[f]}</b>`, `<span class="rw-bar">${liked}${unknown}<i class="now" style="left:${now}%"></i></span>`, `<b${off ? ' class="off"' : ''}>${Math.round(now)}%</b>`);
    }).join('');
    const legend = `<div class="rw-legend"><span><i style="width:16px;height:10px;background:#7cc04a"></i>Liked by customers</span><span><i style="width:4px;height:12px;background:#fbefd2;border:2px solid #3a2a1c"></i>Your recipe</span></div>`;

    const liked = heard.mean();
    let score_: string;
    if (liked) {
      const m = match(t, liked);
      const generosity = sim.villagers.reduce((s, v) => s + v.generosity, 0) / Math.max(1, sim.villagers.length);
      score_ = lw('rw-score', `<div>Match<b${m >= 0.6 ? ' class="good"' : ''}>${m >= 0.6 ? '✓ ' : ''}${percent(m)}</b></div>`, `<div>Expected tip<b>${ICON_HTML.coins}+${percent(tipShare(m) * generosity)}</b></div>`);
    } else {
      score_ = lw('rw-score', '<div>Match<b>?</b></div>', '<div>Expected tip<b>?</b></div>') + `<div class="rw-note">${sim.kid.name} asks every customer how they like it: the more customers, the more you learn.</div>`;
    }
    const note = heard.n > 0 ? `<div class="rw-note">From what ${heard.n} ${heard.n === 1 ? 'customer' : 'customers'} told ${sim.kid.name}.</div>` : '';
    return lw('lw-panel', '<div class="lw-banner">Taste &amp; Customers</div>', city, rows, legend, score_, note);
  }
}
