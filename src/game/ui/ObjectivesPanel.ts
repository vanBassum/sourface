import type { Lemonade } from '../play/Lemonade';
import type { ObjectiveEvent } from '../play/Objectives';
import { type Progress, UNLOCKABLES, type UnlockId } from '../play/progression';
import { ICON_HTML, icon } from './icons';

export const OBJECTIVES_CSS = `
.lh-goals { top: 12px; right: 12px; width: 230px; padding: 8px 12px 10px; }
.lg-head { cursor: pointer; }
.lg-top { display: flex; align-items: center; gap: 6px; font-size: 11px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; opacity: 0.75; }
.lg-top > span:first-child { flex: 1; }
.lg-top > i { font-style: normal; font-size: 9px; }
.lg-title { margin: 2px 0 5px; font-size: 16px; font-weight: 800; line-height: 1.2; }
.lg-bar { height: 6px; background: #e3cf9e; border-radius: 3px; overflow: hidden; }
.lg-bar > i { display: block; height: 100%; background: #7aa33e; }
.lg-list { margin: 8px 0 0; padding: 8px 0 0; border-top: 2px solid #e3cf9e; list-style: none; }
.lg-list li { display: flex; align-items: center; gap: 7px; padding: 2px 4px; margin: 0 -4px; border-radius: 6px; font-size: 13px; }
.lg-list li > span:nth-child(2) { flex: 1; }
.lg-list li small { font-size: 11px; opacity: 0.7; white-space: nowrap; }
.lg-list li.done { opacity: 0.4; }
.lg-list li.done > span:nth-child(2) { text-decoration: line-through; }
.lg-dot { width: 12px; height: 12px; flex: none; border-radius: 50%; background: #a88458; }
.lg-list li.done .lg-dot { display: flex; align-items: center; justify-content: center; background: #4f8a36; color: #fff; font-size: 9px; font-weight: 900; }
.lg-unlock { display: flex; align-items: center; gap: 8px; margin-top: 8px; padding-top: 8px; border-top: 2px solid #e3cf9e; }
.lg-unlock > div { flex: 1; line-height: 1.2; }
.lg-unlock small { display: block; font-size: 10px; font-weight: 800; letter-spacing: 0.06em; text-transform: uppercase; opacity: 0.65; }
.lg-unlock b { font-size: 14px; }
.lg-unlock > .lh-icon { width: 12px; opacity: 0.6; }
.lg-tile { display: flex; align-items: center; justify-content: center; width: 34px; height: 34px; flex: none; background: #f1dcae; border: 2px solid #d9bf8c; border-radius: 8px; }
.lg-tile .lh-icon { width: 24px; }
.lh-cheer { top: 26%; left: 50%; transform: translate(-50%, -50%); padding: 14px 26px 16px; text-align: center; pointer-events: none; transition: opacity 0.6s; }
.lh-cheer.show { pointer-events: auto; animation: lg-pop 0.5s cubic-bezier(0.3, 1.6, 0.5, 1); }
.lh-cheer button { margin-top: 12px; height: 34px; padding: 0 22px; }
.lh-cheer small { display: block; font-size: 12px; font-weight: 800; letter-spacing: 0.08em; text-transform: uppercase; opacity: 0.7; }
.lh-cheer h2 { margin: 2px 0 10px; font-size: 24px; }
.lh-cheer .lg-tile { width: 56px; height: 56px; margin: 0 auto 6px; }
.lh-cheer .lg-tile .lh-icon { width: 40px; }
.lh-cheer p { margin: 2px 0 0; max-width: 300px; font-size: 13px; opacity: 0.8; }
@keyframes lg-pop { from { transform: translate(-50%, -50%) scale(0.6); opacity: 0; } to { transform: translate(-50%, -50%) scale(1); opacity: 1; } }
`;

/** "A", "A and B", "A, B and C". */
function names(ids: readonly UnlockId[]): string {
  const list = ids.map((id) => UNLOCKABLES[id].name);
  return list.length < 2 ? (list[0] ?? '') : `${list.slice(0, -1).join(', ')} and ${list[list.length - 1]}`;
}

function progressText(p: Progress): string {
  if (p.goal === 1) return '';
  return `${Math.min(p.now, p.goal)}/${p.goal}`;
}

/** The objectives of the current chapter, top right; a click on the head folds it up to title and progress. */
export class ObjectivesPanel {
  collapsed = false;

  html(sim: Lemonade): string {
    const goals = sim.objectives;
    const chapter = goals.current;
    if (!chapter) return `<div class="lg-top"><span>Objectives</span></div><div class="lg-title">Every chapter done!</div><div class="lh-dim">More chapters are on the way.</div>`;
    if (chapter.objectives.length === 0) {
      return `<div class="lg-top"><span>Chapter ${goals.chapter + 1}</span></div><div class="lg-title">${chapter.title}</div><div class="lh-dim">More objectives are on the way.</div>`;
    }

    const done = goals.done.size;
    const total = chapter.objectives.length;
    const head = [
      '<div class="lg-head" data-goals="toggle">',
      `<div class="lg-top"><span>Chapter ${goals.chapter + 1}</span><span>${done}/${total}</span><i>${this.collapsed ? '▼' : '▲'}</i></div>`,
      `<div class="lg-title">${chapter.title}</div>`,
      `<div class="lg-bar"><i style="width:${Math.round((done / total) * 100)}%"></i></div>`,
      '</div>',
    ].join('');
    if (this.collapsed) return head;

    const items = chapter.objectives
      .map((objective, i) =>
        goals.done.has(i)
          ? `<li class="done" data-i="${i}"><span class="lg-dot">✓</span><span>${objective.text}</span></li>`
          : `<li data-i="${i}"><span class="lg-dot"></span><span>${objective.text}</span><small>${progressText(objective.progress(sim))}</small></li>`,
      )
      .join('');
    const rewards = goals.next?.items ?? [];
    if (rewards.length === 0) return `${head}<ul class="lg-list">${items}</ul>`;
    const first = UNLOCKABLES[rewards[0]];
    const unlock = `<div class="lg-unlock" title="${first.text}"><span class="lg-tile">${ICON_HTML[first.icon]}</span><div><small>${goals.complete ? 'Unlocked tonight' : 'Next unlock'}</small><b>${names(rewards)}</b></div>${ICON_HTML.lock}</div>`;
    return `${head}<ul class="lg-list">${items}</ul>${unlock}`;
  }

  /** Flashes the row of an objective that was just reached (after the panel shows it as done). */
  flash(root: HTMLElement, index: number): void {
    root.querySelector(`[data-i="${index}"]`)?.animate(
      [
        { opacity: 1, background: '#f6c94a', transform: 'scale(1.06)' },
        { opacity: 1, background: '#f6c94a', transform: 'scale(1)', offset: 0.4 },
        { opacity: 0.4, background: 'transparent' },
      ],
      { duration: 1400, easing: 'ease-out' },
    );
  }

  /** The big message for a finished chapter. */
  chapterHtml(event: Extract<ObjectiveEvent, { kind: 'chapter' }>): string {
    const heading = [`<small>Chapter ${event.chapter + 1} complete</small>`, `<h2>★ ${event.title} ★</h2>`];
    const ok = '<button data-cheer="ok">Continue ▶</button>';
    if (event.items.length === 0) return [...heading, ok].join('');
    const first = UNLOCKABLES[event.items[0]];
    // The first item is what the chapter is about (see progression.yaml): it gets its explanation.
    const explanation = `<p>${first.text}</p>`;
    return [...heading, `<div class="lg-tile">${icon(first.icon, 4)}</div>`, `<b>Unlocked: ${names(event.items)}</b>`, explanation, ok].join('');
  }
}
