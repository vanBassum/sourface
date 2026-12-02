import { RECIPE } from '../play/balance';
import { ITEMS, type Item, type Lemonade } from '../play/Lemonade';
import { FLAVOURS, type Flavour, type Recipe, type Taste, cupsOf, match, mostOf, sameRecipe, score, spaceOf, tasteOf, tipShare } from '../play/Recipe';
import { escapeHtml, formatMoney, percent } from './format';
import { ICON_HTML, ITEM_ICON, icon } from './icons';
import { live, lw } from './panel';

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
