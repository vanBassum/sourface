import { SKILL, type UpgradeId } from '../play/balance';
import type { Lemonade } from '../play/Lemonade';
import { CHAPTERS, type Chapter, type Feature, UNLOCKABLES, UPGRADES, type UnlockId, isUpgrade } from '../play/progression';
import { formatMoney } from './format';
import { ICON_HTML, icon } from './icons';
import { btn, lw, windowHead } from './panel';

export const DEVELOPMENT_CSS = `
.ld-rows { display: flex; flex-direction: column; gap: 10px; padding: 10px 12px 12px; }
.ld-row { padding: 8px 10px 10px; }
.ld-row.locked { opacity: 0.55; }
.ld-head { display: flex; align-items: center; gap: 8px; margin-bottom: 8px; font-weight: 800; }
.ld-head small { font-size: 11px; letter-spacing: 0.06em; text-transform: uppercase; opacity: 0.7; }
.ld-head .lh-icon { width: 14px; }
.ld-tiles { display: grid; grid-template-columns: repeat(auto-fill, minmax(180px, 1fr)); gap: 8px; }
.ld-tile { display: flex; flex-direction: column; gap: 4px; padding: 6px 8px 8px; background: #fff6df; border: 2px solid #d9bf8c; border-radius: 8px; }
.ld-tile.done { background: #e7f1d4; border-color: #9cc070; }
.ld-name { display: flex; align-items: center; gap: 8px; font-weight: 800; line-height: 1.15; }
.ld-name .lh-icon { width: 24px; }
.ld-text { flex: 1; font-size: 12px; font-weight: 600; opacity: 0.75; line-height: 1.3; white-space: normal; }
.ld-tile > button, .ld-tile > .ld-state { align-self: flex-start; }
.ld-state { font-weight: 800; font-size: 13px; color: #4f8a36; }
.ld-cheats { display: flex; align-items: center; flex-wrap: wrap; gap: 6px; padding: 6px 10px; background: #f4d4c8; border-color: #b03a2e; }
.ld-cheats b { margin-right: 4px; color: #b03a2e; }
.ld-buy { display: flex; gap: 6px; align-self: flex-start; }
.ld-buy .ld-free { background: #f4d4c8; box-shadow: inset 0 -3px 0 #dba08c; }
`;

/** Cheats for testing: only in the dev server, never in a build for players. */
const CHEATS = import.meta.env.DEV;

/** The menu each feature brings. */
const MENU: Record<Feature, { action: string; label: string }> = {
  recipe: { action: 'show:recipe', label: 'Open Recipe' },
  supplies: { action: 'show:market', label: 'Open Supplies' },
  people: { action: 'show:people', label: 'Open People' },
};

/**
 * Everything the player can develop, one row per chapter of progression.yaml. Reaching a chapter opens its whole row;
 * upgrades are bought here and nowhere else.
 */
export class DevelopmentWindow {
  /** A cheat button of this window; returns false if it was not one. */
  act(sim: Lemonade, name: string, arg: string): boolean {
    if (!CHEATS) return false;
    if (name === 'cheat-chapter') sim.jumpToChapter(Number(arg));
    else if (name === 'cheat-build' && isUpgrade(arg)) sim.buildFree(arg);
    else return false;
    return true;
  }

  html(sim: Lemonade): string {
    const head = windowHead(icon('hammer', 3), 'Development');
    const rows = CHAPTERS.map((chapter, i) => this.row(sim, chapter, i)).join('');
    return head + `<div class="ld-rows">${CHEATS ? this.cheats(sim) : ''}${rows}</div>`;
  }

  private cheats(sim: Lemonade): string {
    const chapters = CHAPTERS.map((c, i) => `<button data-a="cheat-chapter:${i}" title="${c.title}"${i === sim.objectives.chapter ? ' class="on"' : ''}>C${i + 1}</button>`);
    return lw('lw-panel ld-cheats', '<b>Cheats</b><span>Go to chapter</span>', ...chapters);
  }

  private row(sim: Lemonade, chapter: Chapter, index: number): string {
    const reached = index <= sim.objectives.chapter;
    const state = reached ? '' : `${ICON_HTML.lock}<span class="lh-dim">Finish chapter ${index}: ${CHAPTERS[index - 1].title}</span>`;
    const head = lw('ld-head', `<small>Chapter ${index + 1}</small>`, `<span class="lh-grow">${chapter.title}</span>`, state);
    const tiles = chapter.items.map((id) => this.tile(sim, id, reached)).join('');
    const body = tiles ? lw('ld-tiles', tiles) : '<span class="lh-dim">Nothing to develop yet: sell, and see what holds you back.</span>';
    return lw(`lw-panel ld-row${reached ? '' : ' locked'}`, head, body);
  }

  private tile(sim: Lemonade, id: UnlockId, reached: boolean): string {
    const item = UNLOCKABLES[id];
    const done = isUpgrade(id) ? sim.built[id] : reached;
    const action = isUpgrade(id) ? this.upgradeAction(sim, id, reached) : this.featureAction(id, reached);
    return lw(`ld-tile${done ? ' done' : ''}`, lw('ld-name', icon(item.icon, 2), item.name), `<span class="ld-text">${item.text}</span>`, action);
  }

  private upgradeAction(sim: Lemonade, id: UpgradeId, reached: boolean): string {
    if (sim.built[id]) return id === 'finances' ? btn('show:finances', 'Open Insights') : '<span class="ld-state">Owned ✓</span>';
    const { cost, requires } = UPGRADES[id];
    const buy =
      requires && !sim.built[requires]
        ? `<span class="lh-dim">Needs the ${UPGRADES[requires].name.toLowerCase()} first</span>`
        : btn(`build:${id}`, `Buy · ${formatMoney(cost)}`, reached && sim.canBuild(id));
    if (!CHEATS) return buy;
    return lw('ld-buy', buy, `<button class="ld-free" data-a="cheat-build:${id}" title="Cheat: build it for free">Free</button>`);
  }

  /** A feature comes free with its chapter. Hiring is not bought here either: it costs a wage every day, so it lives in the People menu. */
  private featureAction(id: Feature, reached: boolean): string {
    if (!reached) return id === 'people' ? `<span class="lh-dim">about ${formatMoney(SKILL.baseWage)} an hour per employee</span>` : '';
    return btn(MENU[id].action, MENU[id].label);
  }
}
