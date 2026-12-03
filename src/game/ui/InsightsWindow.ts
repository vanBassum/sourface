import { type Ledger, profit, spent } from '../play/Ledger';
import type { Lemonade } from '../play/Lemonade';
import { formatMoney, percent } from './format';
import { icon } from './icons';
import { lw, windowHead } from './panel';

/** The tabs of the window; more insight (customers, recipes) comes later as tabs of its own. */
type InsightTab = 'finances';
const TABS: readonly [InsightTab, string, string][] = [['finances', 'Finances', 'coins']];

const CHART_HEIGHT = 130;
const COST_COLOR = { building: '#a77bd0', supplies: '#f4cf3a', wages: '#4a9be0', stolen: '#e8709a' } as const;

export const INSIGHTS_CSS = `
.li-tabs { display: flex; gap: 8px; padding: 8px 12px 0; }
.li-tabs button { height: 34px; display: flex; align-items: center; gap: 6px; padding: 0 14px; font-size: 16px; background: #f6e2b4; box-shadow: inset 0 -3px 0 #d9bf8c; }
.li-tabs button.on { background: #f6c94a; color: inherit; box-shadow: inset 0 -3px 0 #d79e24; }
.li-body { display: flex; flex-direction: column; gap: 10px; margin: 8px 12px 12px; }
.li-stats { display: grid; grid-template-columns: repeat(4, minmax(0, 1fr)); gap: 10px; }
.li-stat { display: flex; align-items: center; gap: 12px; padding: 8px 12px; }
.li-stat .lh-icon { width: 34px; }
.li-stat small { display: block; font-size: 13px; opacity: 0.75; }
.li-stat b { font-size: 24px; line-height: 1.1; }
.li-good { color: #3d7a26; }
.li-bad { color: #b03a2e; }
.li-two { display: grid; grid-template-columns: minmax(0, 1.4fr) minmax(0, 1fr); gap: 10px; }
.li-two .lw-banner { font-size: 17px; }
.li-legend { display: flex; gap: 12px; font-size: 13px; font-weight: 600; }
.li-legend i { display: inline-block; width: 11px; height: 11px; margin-right: 4px; border-radius: 2px; vertical-align: -1px; }
.li-chart { display: flex; gap: 8px; align-items: stretch; padding: 4px 4px 0; }
.lh .li-day { flex: 1; height: auto; min-width: 0; padding: 2px 0; display: flex; flex-direction: column; align-items: center; background: none; border: 2px solid transparent; border-radius: 6px; box-shadow: none; }
.lh .li-day:hover { background: #f6e2b4; }
.lh .li-day.on { background: #f6e2b4; border-color: #d9bf8c; color: inherit; }
.li-up, .li-down { width: 70%; display: flex; flex-direction: column; }
.li-up { justify-content: flex-end; border-bottom: 2px solid #4a2f1e; }
.li-up > i, .li-down > i { display: block; border-radius: 2px; }
.li-up > i { background: #5aa83a; }
.li-down > i { background: #e0705a; }
.li-day small { margin-top: 3px; font-size: 12px; font-weight: 600; opacity: 0.75; }
.li-day.on small { font-weight: 800; opacity: 1; }
.li-line { display: flex; align-items: center; gap: 8px; padding: 4px 2px; border-bottom: 2px solid #ecd6a8; }
.li-line > span:nth-child(2) { flex: 1; }
.li-sign { display: inline-flex; align-items: center; justify-content: center; width: 20px; height: 20px; border-radius: 50%; color: #fff; font-weight: 800; font-size: 15px; line-height: 1; }
.li-sign.plus { background: #5aa83a; border: 2px solid #2e5a1e; }
.li-sign.minus { background: #c8483c; border: 2px solid #7a2a1e; }
.li-total { display: flex; justify-content: space-between; margin-top: 6px; padding: 4px 10px; font-size: 19px; font-weight: 800; background: #e2efc4; border: 2px solid #b6cf88; border-radius: 7px; }
.li-total.loss { background: #f4d4c8; border-color: #dba08c; }
.li-two table { width: 100%; border-collapse: collapse; font-size: 14px; }
.li-two td, .li-two th { padding: 3px 6px; text-align: right; border-bottom: 2px solid #ecd6a8; }
.li-two td:first-child, .li-two th:first-child { text-align: left; }
.li-two tr:last-child td { border-bottom: 0; }
.li-two th { font-size: 13px; }
.li-costs { display: flex; align-items: center; gap: 16px; padding: 6px 4px; }
.li-donut { flex: none; width: 140px; height: 140px; border-radius: 50%; display: flex; align-items: center; justify-content: center; border: 3px solid #4a2f1e; }
.li-donut > div { width: 84px; height: 84px; border-radius: 50%; background: #fbefd2; border: 3px solid #4a2f1e; display: flex; flex-direction: column; align-items: center; justify-content: center; }
.li-donut b { font-size: 17px; }
.li-donut small { font-size: 11px; opacity: 0.75; }
.li-costs .li-line { flex: none; }
.li-costs > div:last-child { flex: 1; }
.li-swatch { width: 16px; height: 16px; border-radius: 4px; border: 2px solid #4a2f1e; }
@media (max-width: 900px) { .li-two, .li-stats { grid-template-columns: minmax(0, 1fr); } }
`;

const dayName = (sim: Lemonade, l: Ledger): string => (l === sim.today ? 'Today' : `Day ${l.day}`);
const signed = (cents: number): string => `<span class="${cents < 0 ? 'li-bad' : 'li-good'}">${formatMoney(cents)}</span>`;

/** Insight into how the business goes: for now its money, as the Finances tab. */
export class InsightsWindow {
  private tab: InsightTab = 'finances';
  /** The day whose breakdown is shown, picked by clicking its bar; null for today. */
  private day: number | null = null;

  /** A button of this window (`i-tab:...`, `i-day:...`); returns false if it was not one. */
  act(name: string, arg: string): boolean {
    if (name === 'i-tab') this.tab = TABS.find(([id]) => id === arg)?.[0] ?? this.tab;
    else if (name === 'i-day') this.day = Number(arg);
    else return false;
    return true;
  }

  html(sim: Lemonade): string {
    const head = windowHead(icon('coins', 3), 'Insights');
    const tabs = TABS.map(([id, name, ic]) => `<button data-a="i-tab:${id}"${id === this.tab ? ' class="on"' : ''}>${icon(ic, 2)}${name}</button>`).join('');
    return head + `<div class="li-tabs">${tabs}</div>` + lw('li-body', ...this.finances(sim));
  }

  private finances(sim: Lemonade): string[] {
    const days = [...sim.history.slice(-6), sim.today];
    const shown = days.find((l) => l.day === this.day) ?? sim.today;
    return [this.stats(sim), lw('li-two', this.chart(sim, days, shown), this.breakdown(sim, shown)), lw('li-two', this.table(sim, days), this.costs(days))];
  }

  private stats(sim: Lemonade): string {
    const t = sim.today;
    const stat = (ic: string, label: string, value: string): string => lw('lw-panel li-stat', icon(ic, 3), `<div><small>${label}</small><b>${value}</b></div>`);
    return lw(
      'li-stats',
      stat('coins', 'Cash', formatMoney(sim.money)),
      stat('coin', 'Today (profit)', signed(profit(t))),
      stat('cup', 'Cups sold today', String(t.sold)),
      stat('medal', 'Tips on sales', t.revenue > 0 ? percent(t.tips / t.revenue) : '—'),
    );
  }

  /** Profit per day as bars above (profit) or below (loss) a zero line. */
  private chart(sim: Lemonade, days: Ledger[], shown: Ledger): string {
    const most = Math.max(1, ...days.map((l) => profit(l)));
    const worst = Math.max(0, ...days.map((l) => -profit(l)));
    const scale = CHART_HEIGHT / (most + worst);
    const bars = days.map((l) => {
      const p = profit(l);
      const up = p > 0 ? `<i style="height:${Math.max(2, p * scale)}px"></i>` : '';
      const down = p < 0 ? `<i style="height:${Math.max(2, -p * scale)}px"></i>` : '';
      return `<button class="li-day${l === shown ? ' on' : ''}" data-a="i-day:${l.day}" title="${dayName(sim, l)}: ${formatMoney(p)}"><div class="li-up" style="height:${most * scale}px">${up}</div><div class="li-down" style="height:${worst * scale}px">${down}</div><small>${dayName(sim, l)}</small></button>`;
    });
    const legend = '<span class="li-legend"><span><i style="background:#5aa83a"></i>Profit</span><span><i style="background:#e0705a"></i>Loss</span></span>';
    return lw('lw-panel', `<div class="lw-banner"><span>Profit per day</span>${legend}</div>`, lw('li-chart', ...bars));
  }

  private breakdown(sim: Lemonade, t: Ledger): string {
    const line = (plus: boolean, name: string, cents: number): string =>
      lw('li-line', `<span class="li-sign ${plus ? 'plus' : 'minus'}">${plus ? '+' : '−'}</span>`, `<span>${name}</span>`, `<b${!plus && cents > 0 ? ' class="li-bad"' : ''}>${formatMoney(plus ? cents : -cents)}</b>`);
    const p = profit(t);
    return lw(
      'lw-panel',
      `<div class="lw-banner"><span>${t === sim.today ? "Today's breakdown" : `Breakdown of day ${t.day}`}</span></div>`,
      line(true, 'Sales', t.revenue),
      line(true, 'Tips', t.tips),
      line(false, 'Ingredients', t.supplies),
      line(false, 'Building', t.building),
      line(false, 'Wages', t.wages),
      t.stolen > 0 ? line(false, 'Stolen', t.stolen) : '',
      `<div class="li-total${p < 0 ? ' loss' : ''}"><span>Profit</span>${signed(p)}</div>`,
    );
  }

  private table(sim: Lemonade, days: Ledger[]): string {
    const rows = days
      .slice()
      .reverse()
      .map((l) => `<tr><td>${dayName(sim, l)}</td><td>${l.sold}</td><td>${formatMoney(l.revenue + l.tips)}</td><td>${formatMoney(-spent(l))}</td><td><b>${signed(profit(l))}</b></td></tr>`)
      .join('');
    return lw(
      'lw-panel',
      `<div class="lw-banner"><span>Last ${days.length} days</span></div>`,
      `<table><tr><th>Day</th><th>Cups</th><th>Income</th><th>Costs</th><th>Profit</th></tr>${rows}</table>`,
    );
  }

  /** What the money went to over these days, as a ring and a list. */
  private costs(days: Ledger[]): string {
    const sum = (f: (l: Ledger) => number): number => days.reduce((s, l) => s + f(l), 0);
    const stolen = sum((l) => l.stolen);
    const parts: [string, number, string][] = [
      ['Building', sum((l) => l.building), COST_COLOR.building],
      ['Ingredients', sum((l) => l.supplies), COST_COLOR.supplies],
      ['Wages', sum((l) => l.wages), COST_COLOR.wages],
      ...(stolen > 0 ? [['Stolen', stolen, COST_COLOR.stolen] as [string, number, string]] : []),
    ];
    const total = parts.reduce((s, [, c]) => s + c, 0);
    let from = 0;
    const stops = parts.map(([, cents, color]) => {
      const to = from + (total > 0 ? (cents / total) * 100 : 0);
      const stop = `${color} ${from}% ${to}%`;
      from = to;
      return stop;
    });
    const ring = total > 0 ? `conic-gradient(${stops.join(', ')})` : '#e3cf9e';
    const list = parts.map(([name, cents, color]) =>
      lw('li-line', `<span class="li-swatch" style="background:${color}"></span>`, `<b>${name}</b>`, `<span class="lh-dim">${total > 0 ? percent(cents / total) : '—'}</span>`, `<span>${formatMoney(cents)}</span>`),
    );
    return lw(
      'lw-panel',
      `<div class="lw-banner"><span>Costs (last ${days.length} days)</span></div>`,
      lw('li-costs', `<div class="li-donut" style="background:${ring}"><div><b>${formatMoney(total)}</b><small>total costs</small></div></div>`, lw('', ...list)),
    );
  }
}
