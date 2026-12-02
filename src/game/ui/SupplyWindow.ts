import { CARRY, LEMON_MINUTES, MARKET, MUM, STOCK } from '../play/balance';
import { BOUGHT, type Bought, type Lemonade, type Place, type StockLevel } from '../play/Lemonade';
import type { Stored } from '../play/Storage';
import { formatMoney } from './format';
import { ICON_HTML, ITEM_ICON, icon } from './icons';
import { lw, sprite } from './panel';

const NAME: Record<Stored, string> = { lemons: 'Lemons', sugar: 'Sugar', water: 'Water', cup: 'Lemonade' };
const ROWS: readonly Stored[] = ['lemons', 'sugar', 'water', 'cup'];
const LEVEL_NAME: Record<StockLevel, string> = { ok: 'On target', refill: 'Needs topping up', low: 'Too low' };
type Tab = 'stock' | 'shops' | 'free';
const TABS: readonly [Tab, string, string][] = [
  ['stock', 'Stock', 'crate'],
  ['shops', 'Shops', 'basket'],
  ['free', 'Free sources', 'lemon'],
];

export const SUPPLY_CSS = `
.ss-tabs { display: flex; gap: 6px; margin-left: 10px; }
.lh .ss-tabs button { height: 38px; padding: 0 14px; display: flex; align-items: center; gap: 8px; font-size: 16px; background: #f3dfb4; box-shadow: inset 0 -3px 0 #c9a66a; }
.lh .ss-tabs button.on { color: #3a2a1c; background: #f6c94a; box-shadow: inset 0 -3px 0 #d79e24, 0 0 0 2px #fbefd2; }
.ss-tabs .lh-icon { width: 20px; }
.ss-cols { display: grid; grid-template-columns: 170px minmax(0, 1fr) 290px; grid-template-rows: auto auto; gap: 10px; padding: 10px 12px 12px; }
.ss-cols > .ls-scene { grid-row: 1 / 3; min-height: 0; }
.ss-bottom { grid-column: 2 / 4; display: grid; grid-template-columns: 1.25fr 1fr 1fr; gap: 10px; }
.ss-bottom .lw-banner, .ss-cols .lw-banner { justify-content: flex-start; }
@media (max-width: 1000px) { .ss-cols { grid-template-columns: minmax(0, 1fr) 280px; } .ss-cols > .ls-scene { display: none; } .ss-bottom { grid-column: 1 / 3; } }
.ss-table { padding: 0; overflow: hidden; }
.ss-th, .ss-tr { display: grid; grid-template-columns: 1.15fr 1fr 118px 1.45fr 36px; align-items: center; gap: 8px; padding: 6px 10px; }
.ss-th { background: #6a462c; color: #fbefd2; font-size: 14px; font-weight: 800; }
.ss-tr { margin: 6px; padding: 6px 8px; background: #fff6df; border: 2px solid #ecd6a8; border-radius: 9px; cursor: pointer; }
.ss-tr:hover { background: #fff0c8; }
.ss-tr.on { background: #fbe9a8; border-color: #e0b040; box-shadow: 0 0 0 2px #f6c94a; }
.ss-item { display: flex; align-items: center; gap: 8px; font-size: 17px; font-weight: 800; }
.ss-item .lh-icon { width: 30px; }
.ss-have { text-align: center; font-weight: 800; font-size: 16px; }
.ss-have .lw-matchbar { display: block; height: 12px; margin-top: 2px; }
.ss-have .lw-matchbar.refill > i { background: linear-gradient(#f2d060, #d8a828); }
.ss-have .lw-matchbar.low > i { background: linear-gradient(#ee8a70, #c8483c); }
.ss-step { display: flex; align-items: center; gap: 4px; }
.ss-step .lh-value { min-width: 34px; padding: 1px 0; background: #fff; border: 2px solid #d9bf8c; border-radius: 6px; }
.ss-rule { display: flex; align-items: center; gap: 8px; padding: 3px 8px; background: #f6ecd2; border: 2px solid #e2cc98; border-radius: 8px; font-size: 13px; line-height: 1.2; }
.ss-rule b { display: block; font-size: 14px; }
.ss-rule .ss-dot { width: 18px; height: 18px; flex: none; border-radius: 50%; display: flex; align-items: center; justify-content: center; color: #fff; font-size: 11px; font-weight: 900; }
.ss-dot.auto { background: #5aa83a; } .ss-dot.off { background: #c8483c; } .ss-dot.free { background: #4a9be0; } .ss-dot.made { background: #e0a830; }
.lh .ss-edit { min-width: 32px; height: 32px; padding: 0; }
.ss-detail { display: flex; flex-direction: column; gap: 8px; }
.ss-head { display: flex; align-items: center; gap: 10px; }
.ss-head .lh-icon { width: 56px; }
.ss-head h3 { margin: 0 0 2px; font-size: 22px; }
.ss-facts .lw-row { margin: 1px 0; font-size: 14px; }
.ss-sub { padding: 8px; background: #fff6df; border: 2px solid #ecd6a8; border-radius: 9px; }
.ss-sub h4 { display: flex; align-items: center; justify-content: space-between; margin: 0 0 6px; font-size: 16px; }
.ss-sub .lw-row { justify-content: space-between; font-size: 14px; }
.lh .ss-switch { width: 50px; min-width: 0; height: 26px; padding: 0; border-radius: 13px; background: #c9b48c; box-shadow: inset 0 2px 0 rgba(0,0,0,0.15); position: relative; }
.lh .ss-switch::after { content: ''; position: absolute; top: 2px; left: 3px; width: 16px; height: 16px; border-radius: 50%; background: #fbefd2; border: 2px solid #4a2f1e; transition: left 0.15s; }
.lh .ss-switch.on { background: #5aa83a; }
.lh .ss-switch.on::after { left: 25px; }
.ss-market { display: grid; grid-template-columns: repeat(3, 1fr); gap: 6px; }
.ss-price { display: flex; flex-direction: column; align-items: center; gap: 2px; padding: 6px 4px; background: #fff6df; border: 2px solid #ecd6a8; border-radius: 9px; font-size: 13px; text-align: center; }
.ss-price .lh-icon { width: 24px; }
.ss-price b { font-size: 18px; }
.ss-tag { padding: 0 8px; border-radius: 6px; font-weight: 800; font-size: 12px; color: #fff; background: #9a8a70; }
.ss-tag.good { background: #5aa83a; } .ss-tag.bad { background: #c8483c; }
.ss-levels { display: flex; height: 14px; border: 2px solid #4a2f1e; border-radius: 7px; overflow: hidden; background: #e3cf9e; margin-bottom: 6px; }
.ss-levels i { display: block; height: 100%; }
.ss-lv { display: inline-flex; align-items: center; justify-content: center; width: 18px; height: 18px; border-radius: 50%; color: #fff; font-size: 11px; font-weight: 900; }
.ss-lv.ok { background: #5aa83a; } .ss-lv.refill { background: #e0a830; } .ss-lv.low { background: #c8483c; }
.ss-actions { display: flex; flex-direction: column; gap: 8px; }
.lh .ss-actions button { height: 40px; font-size: 16px; }
.lh .ss-actions button.go { background: #5aa83a; color: #fff; box-shadow: inset 0 -3px 0 #3d7a26; }
.ss-list .lw-row { padding: 6px 4px; border-bottom: 2px solid #ecd6a8; margin: 0; }
.ss-list .lw-row:last-child { border-bottom: 0; }
.ss-list .lh-icon { width: 22px; }
`;

const btn = (action: string, label: string, enabled = true, cls = ''): string =>
  `<button data-a="${action}"${cls ? ` class="${cls}"` : ''}${enabled ? '' : ' disabled'}>${label}</button>`;
const stepper = (action: string, value: string): string => `<span class="ss-step">${btn(`${action}:-1`, '−')}<span class="lh-value">${value}</span>${btn(`${action}:1`, '+')}</span>`;

/** Stock and buying: what there is of everything, the targets, how things are bought, the shops and the free sources. */
export class SupplyWindow {
  private tab: Tab = 'stock';
  private picked: Stored = 'lemons';

  /** A button of this window (`ss-...` and the targets); returns false if it was not one. */
  act(sim: Lemonade, name: string, arg: string, n: number): boolean {
    const item = arg as Bought;
    switch (name) {
      case 'ss-tab':
        this.tab = arg as Tab;
        return true;
      case 'ss-pick':
        this.picked = arg as Stored;
        return true;
      case 'goal':
        sim.changeGoal(arg as Stored, n);
        return true;
      case 'ss-auto':
        sim.setRule(item, { auto: !sim.rules[item].auto });
        return true;
      case 'ss-below':
        sim.setRule(item, { below: sim.rules[item].below + n });
        return true;
      case 'ss-max':
        sim.setRule(item, { maxPrice: sim.rules[item].maxPrice + n * STOCK.priceStep });
        return true;
      case 'ss-buynow':
        sim.buyNow();
        return true;
      case 'ss-reset':
        if (window.confirm('Set all targets and buying rules back to how they started?')) sim.resetStock();
        return true;
      default:
        return false;
    }
  }

  html(sim: Lemonade): string {
    const tabs = TABS.map(([id, label, ic]) => btn(`ss-tab:${id}`, `${ICON_HTML[ic]}${label}`, true, this.tab === id ? 'on' : '')).join('');
    const head = `<div class="lw-head"><span class="lw-plate">${icon('crate', 3)}Stock &amp; Buying</span><span class="ss-tabs">${tabs}</span><span class="lh-grow"></span><button class="lh-close" data-a="close">×</button></div>`;
    if (this.tab === 'shops') return head + `<div class="ss-cols">${this.scene()}${lw('lw-panel', this.shops(sim))}${lw('lw-panel', this.room(sim))}</div>`;
    if (this.tab === 'free') return head + `<div class="ss-cols">${this.scene()}${lw('lw-panel', this.free(sim))}${lw('lw-panel', this.freeHelp(sim))}</div>`;
    return head + `<div class="ss-cols">${this.scene()}${this.table(sim)}${this.detail(sim)}<div class="ss-bottom">${this.market(sim)}${this.status(sim)}${this.actions(sim)}</div></div>`;
  }

  /** A little storeroom, drawn with the game's sprites. */
  private scene(): string {
    const at = (html: string, left: number, bottom: number, z = 0): string => html.replace('style="', `style="left:${left}px;bottom:${bottom}px;z-index:${z};`);
    const parts = [
      at(sprite('lamp', 4), 120, 210, 1),
      at(sprite('storage_crate', 3), 4, 230, 1),
      at(sprite('barrel', 4), 10, 150, 2),
      at(sprite('crate', 4), 70, 150, 2),
      at(sprite('carry_basket', 5), 76, 214, 3),
      at(sprite('crate', 4), 40, 60, 2),
      at(sprite('sugar_bag', 5), 6, 62, 3),
      at(sprite('water_bucket', 5), 106, 60, 3),
      at(sprite('carry_sack', 5), 96, 120, 3),
      at(sprite('flowers_purple', 4), 4, 4, 3),
      at(sprite('flowers_yellow', 4), 100, 6, 3),
    ];
    return `<div class="ls-scene">${parts.join('')}</div>`;
  }

  private rule(sim: Lemonade, item: Stored): string {
    if (item === 'water') return `<span class="ss-rule"><span class="ss-dot free">~</span><span><b>Free</b>from the wells</span></span>`;
    if (item === 'cup') return `<span class="ss-rule"><span class="ss-dot made">✓</span><span><b>Brewed</b>by ${sim.kid.name}</span></span>`;
    const r = sim.rules[item];
    if (sim.orders.has(item)) return `<span class="ss-rule"><span class="ss-dot auto">!</span><span><b>Buying now</b>up to ${sim.goal[item]}</span></span>`;
    return r.auto
      ? `<span class="ss-rule"><span class="ss-dot auto">✓</span><span><b>Automatic</b>≤ ${r.below} · max ${formatMoney(r.maxPrice)}</span></span>`
      : `<span class="ss-rule"><span class="ss-dot off">Ⅱ</span><span><b>Don't buy</b>${item === 'lemons' ? 'trees only' : "mum's free sugar"}</span></span>`;
  }

  private table(sim: Lemonade): string {
    const rows = ROWS.map((item) => {
      const have = sim.stocked(item);
      const goal = sim.goal[item];
      const lv = sim.level(item);
      return `<div class="ss-tr${item === this.picked ? ' on' : ''}" data-pick="${item}">
        <span class="ss-item">${item === 'cup' ? icon('bottle', 3, { L: '#f4cf3a', D: '#d49a1c' }) : icon(ITEM_ICON[item], 3)}${NAME[item]}</span>
        <span class="ss-have">${have} / ${goal}<span class="lw-matchbar ${lv}"><i style="width:${goal > 0 ? Math.min(1, have / goal) * 100 : 100}%"></i></span></span>
        ${stepper(`goal:${item}`, String(goal))}
        ${this.rule(sim, item)}
        ${btn(`ss-pick:${item}`, '✎', true, 'ss-edit')}
      </div>`;
    }).join('');
    return `<div class="lw-panel ss-table"><div class="ss-th"><span>Item</span><span style="text-align:center">In stock</span><span style="text-align:center">Target</span><span>Buying</span><span></span></div>${rows}</div>`;
  }

  private detail(sim: Lemonade): string {
    const item = this.picked;
    const ic = item === 'cup' ? icon('bottle', 6, { L: '#f4cf3a', D: '#d49a1c' }) : icon(ITEM_ICON[item], 6);
    const ruleText = item === 'water' ? 'Free (wells)' : item === 'cup' ? `Brewed by ${sim.kid.name}` : sim.rules[item].auto ? 'Automatic' : "Don't buy";
    const facts = lw(
      'ss-facts',
      lw('lw-row', icon('crate', 2), 'In stock:', `<b>${sim.stocked(item)} / ${sim.goal[item]}</b>`),
      lw('lw-row', '<span style="color:#c8483c">◎</span>', 'Target:', `<b>${sim.goal[item]}</b>`),
      lw('lw-row', icon('basket', 2), 'Buying:', `<b>${ruleText}</b>`),
    );
    const head = lw('ss-head', ic, `<div><h3>${NAME[item]}</h3>${facts}</div>`);
    let sub: string;
    if (item === 'lemons' || item === 'sugar') {
      const r = sim.rules[item];
      const short = Math.max(0, sim.goal[item] - sim.owned(item));
      sub = lw(
        'ss-sub',
        `<h4>Buying rule (${NAME[item]})${btn(`ss-auto:${item}`, '', true, `ss-switch${r.auto ? ' on' : ''}`)}</h4>`,
        lw('lw-row', 'Buy when stock ≤', stepper(`ss-below:${item}`, String(r.below))),
        lw('lw-row', 'Highest price', stepper(`ss-max:${item}`, formatMoney(r.maxPrice))),
        lw('lw-row', 'Buys', `<b>up to the target${short > 0 ? ` (${short} now)` : ''}</b>`),
        `<div class="lh-dim">${r.auto ? `${sim.kid.name} goes shopping once there are ${r.below} or fewer, if a shop sells them for at most ${formatMoney(r.maxPrice)}.` : `Switch it on and ${sim.kid.name} keeps them in stock without being asked.`}</div>`,
      );
    } else if (item === 'water') {
      const wells = [sim.yardWell, sim.squareWell].filter((w) => w !== null);
      sub = lw('ss-sub', '<h4>From the wells</h4>', ...wells.map((w, i) => lw('lw-row', i === 0 ? 'Yard well' : 'Village well', `<b>${w.water} / ${w.capacity}</b>`)),
        `<div class="lh-dim">Water is never bought: ${sim.kid.name} draws it, up to the target, a bucket at a time.</div>`);
    } else {
      sub = lw('ss-sub', '<h4>Cups on the stand</h4>', lw('lw-row', 'Ready now', `<b>${sim.cups}</b>`),
        `<div class="lh-dim">${sim.kid.name} brews until ${sim.goal.cup} cups are ready. Fewer means less waiting around with full cups; more means fewer customers find it sold out.</div>`);
    }
    return lw('lw-panel ss-detail', head, sub);
  }

  private market(sim: Lemonade): string {
    const price = (item: Bought): string => {
      const shop = sim.shopFor(item);
      if (!shop) return `<span class="ss-tag">sold out</span>`;
      const p = sim.priceOf(shop, item);
      const usual = MARKET.price[item];
      const diff = Math.round(((p - usual) / usual) * 100);
      const tag = diff === 0 ? 'usual' : `${diff > 0 ? '+' : ''}${diff}%`;
      return `<b>${formatMoney(p)}</b><span class="ss-tag ${diff < 0 ? 'good' : diff > 0 ? 'bad' : ''}" title="${shop === 'mum' ? 'Mum sells it dearer' : 'At the market stall'}">${tag}</span><span class="lh-dim">${shop === 'mum' ? 'at mum' : 'market'}</span>`;
    };
    return lw(
      'lw-panel',
      `<div class="lw-banner">${icon('basket', 2)} Market today</div>`,
      lw(
        'ss-market',
        lw('ss-price', icon('lemon', 3), 'Lemons', price('lemons')),
        lw('ss-price', icon('sugar', 3), 'Sugar', price('sugar')),
        lw('ss-price', icon('water', 3), 'Water', '<b>$0.00</b><span class="ss-tag">free</span><span class="lh-dim">wells</span>'),
      ),
    );
  }

  private status(sim: Lemonade): string {
    const count: Record<StockLevel, number> = { ok: 0, refill: 0, low: 0 };
    for (const item of ROWS) count[sim.level(item)]++;
    const color: Record<StockLevel, string> = { ok: '#5aa83a', refill: '#e0a830', low: '#c8483c' };
    const bar = (['ok', 'refill', 'low'] as const).map((l) => `<i style="width:${(count[l] / ROWS.length) * 100}%;background:${color[l]}"></i>`).join('');
    const line = (l: StockLevel, mark: string): string => lw('lw-row', `<span class="ss-lv ${l}">${mark}</span>`, `<span class="lh-grow">${LEVEL_NAME[l]}</span>`, `<b>${count[l]} ${count[l] === 1 ? 'item' : 'items'}</b>`);
    return lw('lw-panel', `<div class="lw-banner">${icon('crate', 2)} Stock status</div>`, `<div class="ss-levels">${bar}</div>`, line('ok', '✓'), line('refill', '!'), line('low', '!'));
  }

  private actions(sim: Lemonade): string {
    const buyable = sim.buyable.filter((i) => !sim.orders.has(i));
    const pending = sim.orders.size > 0;
    const label = buyable.length > 0 ? `🛒 Buy now (${buyable.length} ${buyable.length === 1 ? 'item' : 'items'})` : pending ? '🛒 On the shopping list' : '🛒 Nothing to buy';
    return lw(
      'lw-panel',
      '<div class="lw-banner">⚡ Quick actions</div>',
      lw('ss-actions', btn('ss-buynow', label, buyable.length > 0, 'go'), btn('ss-reset', '↻ Reset targets and rules')),
    );
  }

  private shops(sim: Lemonade): string {
    const far = sim.distanceTo('market');
    const rows: string[] = [];
    if (sim.market && far !== undefined) {
      rows.push(lw('lw-row', icon('basket', 2), `<span class="lh-grow"><b>Market stall</b> <span class="lh-dim">${far} steps</span></span>`));
      for (const item of BOUGHT) rows.push(lw('lw-row', icon(ITEM_ICON[item], 2), `<span class="lh-grow">${NAME[item]}</span>`, `<b>${formatMoney(MARKET.price[item])}</b>`, `<span class="lh-dim">${sim.market[item]} left today</span>`));
    } else {
      rows.push(lw('lw-row', icon('basket', 2), '<span class="lh-grow"><b>Market stall</b></span>', '<span class="lh-dim">none in this village</span>'));
    }
    rows.push(lw('lw-row', icon('person', 2), `<span class="lh-grow"><b>Mum</b> <span class="lh-dim">${sim.distanceTo('home') ?? 0} steps</span></span>`));
    rows.push(lw('lw-row', icon('sugar', 2), '<span class="lh-grow">Sugar</span>', `<b>${formatMoney(MUM.price)}</b>`, `<span class="lh-dim">${sim.mumForSale} left today</span>`));
    return `<div class="lw-banner">${icon('basket', 2)} Shops</div><div class="ss-list">${rows.join('')}</div><div class="lh-dim" style="margin-top:6px">${sim.kid.name} buys at the market while it has some, otherwise sugar from mum. Shops restock every night.</div>`;
  }

  private room(sim: Lemonade): string {
    const space = (item: Bought): number => sim.stand.spaceFor(item) + (sim.built.shed ? sim.shed.spaceFor(item) : 0);
    return [
      `<div class="lw-banner">${icon('crate', 2)} Room for shopping</div>`,
      `<div class="ss-list">${lw('lw-row', icon('lemon', 2), '<span class="lh-grow">Lemons</span>', `<b>${space('lemons')}</b>`)}${lw('lw-row', icon('sugar', 2), '<span class="lh-grow">Sugar</span>', `<b>${space('sugar')}</b>`)}</div>`,
      `<div class="lh-dim" style="margin-top:6px">One trip carries a crate of ${CARRY.crate}. More room: a storage crate or a bigger stand (Build).</div>`,
    ].join('');
  }

  private free(sim: Lemonade): string {
    const far = (p: Place): string => {
      const d = sim.distanceTo(p);
      return d === undefined ? '' : `<span class="lh-dim">${d} steps</span>`;
    };
    const rows: string[] = [];
    sim.trees.forEach((t, i) => {
      const what = t.growing > 0 ? `<span class="lh-dim">growing, ${Math.ceil(t.growing / 60)}h to go</span>` : `<b>${t.ripe}/${t.capacity} ripe</b>`;
      rows.push(lw('lw-row', icon('lemon', 2), `<span class="lh-grow">${i === 0 ? 'Lemon tree' : 'Young lemon tree'}</span>`, what, far(i === 0 ? 'tree0' : 'tree1')));
    });
    rows.push(lw('lw-row', icon('water', 2), '<span class="lh-grow">Yard well</span>', `<b>${sim.yardWell.water}/${sim.yardWell.capacity}</b>`, far('yardWell')));
    if (sim.squareWell) rows.push(lw('lw-row', icon('water', 2), '<span class="lh-grow">Village well</span>', `<b>${sim.squareWell.water}/${sim.squareWell.capacity}</b>`, far('squareWell')));
    rows.push(lw('lw-row', icon('sugar', 2), `<span class="lh-grow">Mum's free sugar</span>`, `<b>${sim.mumFree}/${MUM.free}</b>`, far('home')));
    return `<div class="lw-banner">${icon('lemon', 2)} Free sources</div><div class="ss-list">${rows.join('')}</div>`;
  }

  private freeHelp(sim: Lemonade): string {
    return `<div class="lw-banner">How they refill</div><div class="lh-dim" style="font-size:14px">Trees ripen a lemon every ${LEMON_MINUTES} minutes of daylight. Wells fill up slowly again. Mum puts out ${MUM.free} bags of sugar every morning. ${sim.kid.name} takes from them up to the targets, nearest first.</div>`;
  }
}
