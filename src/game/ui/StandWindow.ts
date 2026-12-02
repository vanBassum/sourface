import { ITEM_SIZE, SHED_GRID, SHELF, STANDS, UPGRADES } from '../play/balance';
import { ITEMS, type Lemonade, type Store } from '../play/Lemonade';
import { cupsOf } from '../play/Recipe';
import type { Stored } from '../play/Storage';
import { escapeHtml, formatMoney, formatTime, percent } from './format';
import { ICON_HTML, ITEM_ICON, icon } from './icons';
import { lw, sprite } from './panel';
import { bottle } from './RecipeWorkshop';

const ITEM_ONE: Record<Stored, string> = { lemons: 'A lemon', sugar: 'A bag of sugar', water: 'A bucket of water', cup: 'A cup of lemonade' };
const ITEM_NAME: Record<Stored, string> = { lemons: 'lemons', sugar: 'sugar', water: 'water', cup: 'cups' };
const count = (n: number, i: Stored): string => `${n} ${n === 1 && i === 'lemons' ? 'lemon' : n === 1 && i === 'cup' ? 'cup' : ITEM_NAME[i]}`;
const CELL = 28;
/** Cups on the shelf get bigger cells. */
const SHELF_CELL = 36;

export const STAND_CSS = `
.ls-cols { display: grid; grid-template-columns: 196px 318px minmax(0, 1fr); gap: 10px; padding: 10px 12px 12px; }
@media (max-width: 1000px) { .ls-cols { grid-template-columns: 318px minmax(0, 1fr); } .ls-scene { display: none; } }
.ls-scene { position: relative; min-height: 430px; border: 3px solid #4a2f1e; border-radius: 10px; overflow: hidden;
  background: linear-gradient(#a8d4ee 0 30%, #cfe8a8 30% 31%, #86c25c 31% 100%); box-shadow: inset 0 0 0 2px rgba(255,255,255,0.25); }
.ls-scene > * { position: absolute; }
.ls-pill { display: flex; align-items: center; font-weight: 800; height: 28px; padding: 0 16px; border-radius: 9px; font-size: 18px; color: #fff; background: #5aa83a; border: 3px solid #2e5a1e; box-shadow: inset 0 -3px 0 #3d7a26; }
.ls-pill.closed { background: #c8483c; border-color: #7a2a1e; box-shadow: inset 0 -3px 0 #8a3020; }
.ls-sub { display: flex; align-items: center; justify-content: space-between; margin: 10px 0 4px; font-weight: 800; }
.ls-buy { display: flex; align-items: center; gap: 10px; margin-top: 8px; padding: 6px 8px; background: #fff6df; border: 2px dashed #c4a06a; border-radius: 8px; font-size: 13px; }
.ls-buy b { display: block; font-size: 14px; }
.ls-right { display: flex; flex-direction: column; gap: 10px; }
.ls-recipe { display: flex; align-items: center; gap: 10px; }
.ls-recipe select { flex: 1; min-width: 0; height: 36px; padding: 0 8px; font: inherit; font-size: 19px; font-weight: 800; color: #3a2a1c; background: #fff6df;
  border: 2px solid #d9bf8c; border-radius: 8px; cursor: pointer; }
.ls-recipe .lh-icon { width: 24px; }
.ls-prod { display: flex; gap: 12px; align-items: flex-start; }
.ls-prod > div { flex: 1; min-width: 0; }
.ls-big { font-size: 22px; font-weight: 800; line-height: 1.1; }
.ls-grid-shelf .lh-it .lh-icon { width: 24px; }
.ls-cards { display: grid; grid-template-columns: repeat(3, minmax(0, 1fr)); gap: 8px; }
.ls-card b { font-size: 15px; white-space: nowrap; }
.ls-card { padding: 4px 8px 6px; background: #fbefd2; border: 3px solid #4a2f1e; border-radius: 10px; box-shadow: inset 0 0 0 2px #f6dfae; }
.ls-card h4 { margin: 0 0 4px; font-size: 14px; display: flex; align-items: center; gap: 5px; }
.ls-card h4 .lh-icon { width: 16px; }
.ls-card .lw-row { margin: 0; justify-content: space-between; }
.ls-card .lh-value { min-width: 0; }
.ls-today .lw-row { padding: 3px 2px; border-bottom: 2px solid #ecd6a8; }
.ls-today .lw-row:last-child { border-bottom: 0; }
.ls-today .lh-icon { width: 22px; }
.ls-smile { display: inline-flex; align-items: center; justify-content: center; width: 24px; height: 24px; border-radius: 50%; color: #fff; font-size: 17px;
  background: #5aa83a; border: 2px solid #2e5a1e; }
.ls-smile.meh { background: #e0a830; border-color: #8a6010; }
.ls-smile.sad { background: #c8483c; border-color: #7a2a1e; }
`;

/** A store as its grid, inventory style: every lemon, bag and bucket on the cells it takes. */
function gridHtml(sim: Lemonade, store: Store, cell = CELL, cls = ''): string {
  const items = store.items.map((p) => {
    const { w, h } = ITEM_SIZE[p.item];
    const box = `left:${p.x * cell}px;top:${p.y * cell}px;width:${w * cell + 1}px;height:${h * cell + 1}px`;
    const what = p.recipe ? `${ITEM_ONE[p.item]}: ${sim.nameOf(p.recipe) ?? 'an old recipe'}` : ITEM_ONE[p.item];
    const ic = p.item === 'cup' && p.recipe ? bottle(p.recipe) : ICON_HTML[ITEM_ICON[p.item]];
    return `<span class="lh-it ${p.item}" style="${box}" title="${escapeHtml(what)}">${ic}</span>`;
  });
  const size = `width:${store.w * cell + 1}px;height:${store.h * cell + 1}px;background-size:${cell}px ${cell}px`;
  return `<div class="lh-grid${cls ? ` ${cls}` : ''}" style="${size}">${items.join('')}</div>`;
}

const btn = (action: string, label: string, enabled = true, cls = ''): string =>
  `<button data-a="${action}"${cls ? ` class="${cls}"` : ''}${enabled ? '' : ' disabled'}>${label}</button>`;
const stepper = (action: string, value: string): string => `${btn(`${action}:-1`, '−')}<span class="lh-value">${value}</span>${btn(`${action}:1`, '+')}`;

/**
 * The lemonade stand: what is in it (and in the storage crate), what is being made, the hours, the price,
 * the people working there and how today went.
 */
export class StandWindow {
  private editHours = false;

  /** A button of this window (`s-...`); returns false if it was not one. */
  act(name: string): boolean {
    if (name === 's-hours') this.editHours = !this.editHours;
    else return false;
    return true;
  }

  html(sim: Lemonade): string {
    const head = `<div class="lw-head"><span class="lw-plate">${icon('lemon', 3)}Lemonade Stand</span><span class="lh-grow"></span><span class="ls-pill${sim.open ? '' : ' closed'}">${sim.open ? 'Open' : 'Closed'}</span><button class="lh-close" data-a="close">×</button></div>`;
    return head + `<div class="ls-cols">${this.scene(sim)}${this.inventory(sim)}${lw('ls-right', this.recipe(sim), this.production(sim), this.cards(sim), this.today(sim))}</div>`;
  }

  /** The stand itself, drawn with the game's own sprites. */
  private scene(sim: Lemonade): string {
    const at = (html: string, left: number, bottom: number, z = 0): string => html.replace('style="', `style="left:${left}px;bottom:${bottom}px;z-index:${z};`);
    const parts = [
      at(sprite('lemon_tree', 4), -14, 236),
      at(sprite('lamp', 4), 154, 150, 1),
      at(sprite('stand_big', 4), 6, 146, 2),
      at(sprite(sim.built.jug ? 'pitcher_big' : 'pitcher', 4), 66, 206, 3),
      at(sprite('cup', 4), 112, 206, 3),
      sim.built.shed ? at(sprite('storage_crate', 3), 104, 44, 2) : at(sprite('crate', 4), 122, 46, 2),
      at(sprite('barrel', 4), 10, 40, 2),
      at(sprite('sugar_bag', 4), 66, 42, 3),
      at(sprite('water_bucket', 4), 86, 40, 3),
      at(sprite('flowers_purple', 4), 4, 4, 3),
      at(sprite('flowers_pink', 4), 128, 6, 3),
    ];
    if (!sim.open) parts.push(at(sprite('sign_closed', 4), 120, 150, 4));
    return `<div class="ls-scene">${parts.join('')}</div>`;
  }

  private inventory(sim: Lemonade): string {
    const stores = sim.built.shed ? [sim.stand, sim.shed] : [sim.stand];
    const used = stores.reduce((s, x) => s + x.used, 0);
    const cells = stores.reduce((s, x) => s + x.cells, 0);

    // More room: the crate, and the bigger stand.
    const offers: string[] = [];
    if (!sim.built.shed) {
      offers.push(lw('ls-buy', sprite('storage_crate', 2), `<div style="flex:1"><b>Storage crate</b>${SHED_GRID.w}×${SHED_GRID.h} more cells</div>`, btn('build:shed', formatMoney(UPGRADES.shed.cost), sim.canBuild('shed'))));
    }
    if (!sim.built.stand) {
      offers.push(lw('ls-buy', sprite('stand_big', 1), `<div style="flex:1"><b>Bigger stand</b>${STANDS.big.grid.w}×${STANDS.big.grid.h} cells</div>`, btn('build:stand', formatMoney(UPGRADES.stand.cost), sim.canBuild('stand'))));
    }
    return lw(
      'lw-panel',
      `<div class="lw-banner"><span style="display:flex;align-items:center;gap:8px">${icon('crate', 2)}Inventory</span><small style="opacity:.8">${used} / ${cells}</small></div>`,
      this.grids(sim),
      ...offers,
    );
  }

  private grids(sim: Lemonade): string {
    const part = (name: string, store: Store): string => `<div class="ls-sub">${name}<span class="lh-dim">${store.used} / ${store.cells}</span></div>${gridHtml(sim, store)}`;
    return part('Stand', sim.stand) + (sim.built.shed ? part('Storage crate', sim.shed) : '');
  }

  private recipe(sim: Lemonade): string {
    const options = sim.recipes.map((r, i) => `<option value="${i}"${i === sim.brewing ? ' selected' : ''}>${escapeHtml(r.name)}</option>`).join('');
    return lw('lw-panel', lw('ls-recipe', bottle(sim.recipe, 3), `<select data-sel="brew" title="The recipe ${sim.kid.name} brews">${options}</select>`, btn('show:recipe', '✎ Recipes')));
  }

  /** The jug and the shelf of poured cups: what is being made, what waits for customers. */
  private production(sim: Lemonade): string {
    const b = sim.batch;
    const cups = cupsOf(sim.recipe);
    let status: string;
    if (b) status = `<b>${Math.ceil(b.minutesLeft)} min</b>`;
    else if (sim.output.spaceFor('cup') < cups) status = '<span class="lh-warn">Shelf full</span>';
    else {
      const missing = sim.missingForBatch();
      const short = ITEMS.filter((i) => missing[i] > 0).map((i) => count(missing[i], i));
      status = short.length > 0 ? `<span class="lh-dim">Needs ${short.join(', ')}</span>` : '<span class="lh-dim">Ready</span>';
    }
    const bar = b ? `<span class="lw-matchbar" style="display:block"><i style="width:${b.progress * 100}%"></i></span>` : '';
    const head = lw('lw-row', `<span class="ls-big">+${cups}</span>`, icon('cup', 2), '<span class="lh-grow"></span>', status);
    const shelf = `<div class="ls-sub">Cup shelf<span class="lh-dim">${sim.cups} / ${sim.output.cells}</span></div>${gridHtml(sim, sim.output, SHELF_CELL, 'ls-grid-shelf')}`;
    const offer = sim.built.shelf
      ? ''
      : lw('ls-buy', icon('cup', 3), `<div style="flex:1"><b>${UPGRADES.shelf.name}</b>${SHELF.big.w}×${SHELF.big.h} cups</div>`, btn('build:shelf', formatMoney(UPGRADES.shelf.cost), sim.canBuild('shelf')));
    return lw('lw-panel', lw('ls-prod', sprite(sim.built.jug ? 'pitcher_big' : 'pitcher', sim.built.jug ? 5 : 6), `<div>${head}${bar}${shelf}</div>`), offer);
  }

  private cards(sim: Lemonade): string {
    const hours = this.editHours
      ? `<div class="lw-row">${stepper('open', formatTime(sim.openAt))}</div><div class="lw-row">${stepper('close-at', formatTime(sim.closeAt))}</div>${lw('lw-row', '<span></span>', btn('s-hours', 'Done'))}`
      : lw('lw-row', `<b>${formatTime(sim.openAt)} – ${formatTime(sim.closeAt)}</b>`, btn('s-hours', '✎'));
    const price = lw('lw-row', stepper('price', `<b>${formatMoney(sim.price)}</b>`));
    const staff = lw('lw-row', `<span style="display:flex;align-items:center;gap:4px">${icon('person', 2)}<b>1 / 1</b></span>`, btn('hire', '+', false));
    return lw(
      'ls-cards',
      `<div class="ls-card"><h4>◷ Opening hours</h4>${hours}</div>`,
      `<div class="ls-card"><h4>${icon('coin', 2)}Price per cup</h4>${price}</div>`,
      `<div class="ls-card" title="Friends will be able to help later."><h4>${icon('person', 2)}Staff</h4>${staff}</div>`,
    );
  }

  private today(sim: Lemonade): string {
    const t = sim.today;
    const liked = t.sold > 0 ? t.liked / t.sold : null;
    const mood = liked === null ? '' : liked >= 0.7 ? '<span class="ls-smile">☺</span>' : liked >= 0.45 ? '<span class="ls-smile meh">•</span>' : '<span class="ls-smile sad">☹</span>';
    const bar = liked === null ? '<span class="lh-dim">–</span>' : `<span class="lw-matchbar" style="max-width:150px"><i style="width:${liked * 100}%"></i></span><b>${percent(liked)}</b>${mood}`;
    const lost = [
      t.missed > 0 ? `${t.missed}× sold out` : '',
      t.pricey > 0 ? `${t.pricey}× too pricey` : '',
      t.angry > 0 ? `${t.angry} left the line angry` : '',
      t.complaints.sour > 0 ? `${t.complaints.sour}× too sour` : '',
      t.complaints.sweet > 0 ? `${t.complaints.sweet}× too sweet` : '',
      t.complaints.light > 0 ? `${t.complaints.light}× too watery` : '',
    ].filter(Boolean);
    return lw(
      'lw-panel ls-today',
      `<div class="lw-banner">📈 Today</div>`,
      lw('lw-row', icon('cup', 2), '<span class="lh-grow">Sold</span>', `<b>${t.sold}</b>`),
      lw('lw-row', icon('coins', 2), '<span class="lh-grow">Sales</span>', `<b>${formatMoney(t.revenue)}</b>`),
      lw('lw-row', icon('coin', 2), '<span class="lh-grow">Tips</span>', `<b>${formatMoney(t.tips)}</b>`),
      lw('lw-row', '<span style="font-size:20px;color:#e8a81c">★</span>', '<span class="lh-grow">To people\'s taste</span>', bar),
      lost.length > 0 ? `<div class="lh-dim lh-warn" style="margin-top:4px">${lost.join(' · ')}</div>` : '',
    );
  }
}
