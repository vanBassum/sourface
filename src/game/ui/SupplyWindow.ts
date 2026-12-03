import { BOUGHT, type Bought, type Lemonade } from '../play/Lemonade';
import { formatMoney } from './format';
import { ITEM_ICON, icon } from './icons';
import { lw, sprite } from './panel';

const NAME: Record<Bought, string> = { lemons: 'Lemons', sugar: 'Sugar' };

export const SUPPLY_CSS = `
.lh-win.lh-wide:has(.ss-cols) { width: min(760px, calc(100vw - 32px)); }
.ss-cols { display: grid; grid-template-columns: 180px minmax(0, 1fr); gap: 10px; padding: 10px 12px 0; }
@media (max-width: 700px) { .ss-cols { grid-template-columns: minmax(0, 1fr); } .ss-scene { display: none; } }
.ss-scene { position: relative; min-height: 210px; border: 3px solid #4a2f1e; border-radius: 10px; overflow: hidden;
  background: linear-gradient(#f3e2b4 0 55%, #c9a66a 55% 100%); box-shadow: inset 0 0 0 2px rgba(255,255,255,0.25); }
.ss-scene > * { position: absolute; }
.ss-table { padding: 0 0 4px; display: grid; grid-template-columns: minmax(110px, 1.2fr) minmax(110px, 1.4fr) auto minmax(80px, auto); align-items: center; align-content: start; }
.ss-table > .lw-banner { grid-column: 1 / -1; display: grid; grid-template-columns: subgrid; margin: 0 0 2px; padding: 0; font-size: 15px; }
.ss-table > .lw-banner > span, .ss-table > span { padding: 8px 10px; }
.ss-table > .lw-banner > span:nth-child(3) { text-align: center; }
.ss-table > .lw-banner > span:nth-child(4) { text-align: right; }
.ss-table > span { border-bottom: 2px solid #ecd6a8; }
.ss-table > span:nth-last-child(-n+4) { border-bottom: 0; }
.ss-item { display: flex; align-items: center; gap: 8px; font-size: 17px; font-weight: 800; }
.ss-item .lh-icon { width: 26px; }
.ss-have { display: flex; flex-direction: column; gap: 3px; font-weight: 800; }
.ss-have .lw-matchbar { flex: none; height: 14px; }
.ss-have .lw-matchbar.low > i { background: linear-gradient(#f07a5a, #c8483c); }
.ss-step { display: flex; align-items: center; justify-content: center; gap: 4px; }
.ss-step b { min-width: 34px; height: 26px; line-height: 22px; text-align: center; font-size: 16px; background: #fff6df; border: 2px solid #d9bf8c; border-radius: 6px; }
.ss-price { display: flex; align-items: center; justify-content: flex-end; gap: 6px; font-size: 17px; font-weight: 800; }
.ss-price .lh-icon { width: 20px; }
.ss-auto { display: flex; align-items: center; gap: 14px; margin: 10px 12px 12px; }
.ss-auto > div { flex: 1; }
.ss-auto b { display: block; font-size: 17px; }
.ss-check { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; border-radius: 50%; color: #fff; font-size: 17px; font-weight: 800;
  background: #5aa83a; border: 2px solid #2e5a1e; flex: none; }
`;

const btn = (action: string, label: string, enabled: boolean): string => `<button data-a="${action}"${enabled ? '' : ' disabled'}>${label}</button>`;

/** The ingredients the player buys so far, one after the other as they come (see `Lemonade.buys`). */
const boughtNow = (sim: Lemonade): Bought[] => BOUGHT.filter((item) => sim.buys(item));

/**
 * Stock and buying: per ingredient the player buys, how much there is and how much they want to have. The kid goes
 * shopping on their own (see `Lemonade.wantsToBuy`); finer control can come later as an upgrade.
 */
export class SupplyWindow {
  /** A button of this window; returns false if it was not one. */
  act(sim: Lemonade, name: string, arg: string, n: number): boolean {
    if (name !== 'goal') return false;
    sim.changeGoal(arg as Bought, n);
    return true;
  }

  html(sim: Lemonade): string {
    const head = `<div class="lw-head"><span class="lw-plate">${icon('crate', 3)}Supplies</span><span class="lh-grow"></span><button class="lh-close" data-a="close">×</button></div>`;
    const auto = lw(
      'lw-panel ss-auto',
      sprite('cart', 2),
      `<div><b>Automatic restock</b><span class="lh-dim">${sim.kid.name} buys supplies when they run low and keeps them at your desired stock. A desired stock of 0 means none is bought.</span></div>`,
      '<span class="ss-check">✓</span>',
    );
    return head + lw('ss-cols', this.scene(), this.table(sim)) + auto;
  }

  /** A corner of the storeroom, drawn with the game's own sprites. */
  private scene(): string {
    const at = (html: string, left: number, bottom: number, z = 0): string => html.replace('style="', `style="left:${left}px;bottom:${bottom}px;z-index:${z};`);
    return lw(
      'ss-scene',
      at(sprite('bush_0', 4), -18, 150),
      at(sprite('crate_stack', 4), 30, 30, 1),
      at(sprite('barrel', 4), 4, 10, 2),
      at(sprite('lemon', 4), 64, 68, 3),
      at(sprite('lemon', 4), 78, 64, 3),
      at(sprite('lemon', 4), 72, 76, 3),
      at(sprite('sugar_bag', 5), 128, 10, 3),
      at(sprite('water_bucket', 5), 96, 8, 3),
    );
  }

  private table(sim: Lemonade): string {
    const banner = lw('lw-banner', ...['Item', 'In stock', 'Desired stock', 'Market price'].map((t) => `<span>${t}</span>`));
    const cells = boughtNow(sim).flatMap((item) => {
      const have = sim.owned(item);
      const goal = sim.goal[item];
      const full = goal > 0 ? Math.min(1, have / goal) : 1;
      const left = sim.market?.[item] ?? 0;
      return [
        `<span class="ss-item">${icon(ITEM_ICON[item], 3)}${NAME[item]}</span>`,
        `<span class="ss-have">${have} / ${goal}<span class="lw-matchbar${full < 0.5 ? ' low' : ''}"><i style="width:${full * 100}%"></i></span></span>`,
        `<span class="ss-step">${btn(`goal:${item}:-1`, '−', goal > 0)}<b>${goal}</b>${btn(`goal:${item}:1`, '+', true)}</span>`,
        `<span class="ss-price" title="${left} left at the market today">${icon('coins', 2)}${formatMoney(sim.priceOf(item))}</span>`,
      ];
    });
    return lw('lw-panel ss-table', banner, ...cells);
  }
}
