import { PREFERENCE, SKILL, TRAITS, type Trait } from '../play/balance';
import { STATS, type Stat, type Stats, minutesToGrow, skillFactor, wageFor } from '../play/Skills';
import type { Lemonade } from '../play/Lemonade';
import { ITEMS } from '../play/Storage';
import { type Candidate, TASKS, type Task, type Worker, activityOf } from '../play/Worker';
import { escapeHtml, formatMoney, percent } from './format';
import { icon } from './icons';
import { lw, sprite } from './panel';
import { portrait, workerPortrait } from './portraits';

type PeopleTab = 'team' | 'hire';
/** A kid's painted portrait, `size` pixels square; their sprite at `scale` if they have none. */
const face = (look: string, size: number, scale: number): string => {
  const name = workerPortrait(look);
  return name ? portrait(name, size) : sprite(`${look}_a`, scale);
};

const TABS: readonly [PeopleTab, string, string][] = [
  ['team', 'Team', 'person'],
  ['hire', 'Hire', 'coins'],
];

const TASK_TEXT: Record<Task, { name: string; icon: string }> = {
  sell: { name: 'Run the stand (selling)', icon: 'cup' },
  brew: { name: 'Brew lemonade', icon: 'flask' },
  supply: { name: 'Get supplies', icon: 'crate' },
};
const TASK_DOING: Record<Task, string> = { supply: 'fetching ingredients', brew: 'brewing', sell: 'selling' };
const TRAIT_TEXT: Record<Trait, { name: string; icon: string; effect: string; quote: string }> = {
  hardWorking: { name: 'Hard-working', icon: 'hammer', effect: `Gets tired ${percent(1 - TRAITS.hardWorking.tires)} slower`, quote: 'Never stops until the job is done.' },
  quickLearner: { name: 'Quick learner', icon: 'chart', effect: `Gets better ${percent(TRAITS.quickLearner.learns - 1)} faster`, quote: 'Picks up anything after seeing it once.' },
  cheerful: { name: 'Cheerful', icon: 'star', effect: 'Customers like the cups they sell more', quote: 'Their smile sells half the lemonade.' },
  dreamy: {
    name: 'Dreamy',
    icon: 'bulb',
    effect: `Works ${percent(1 - TRAITS.dreamy.pace)} slower, asks ${percent(1 - TRAITS.dreamy.wage)} less`,
    quote: 'Often found staring at the clouds.',
  },
};

/** What someone likes doing, and does not: a line with the effect on their speed. */
function preferences(p: { likes: Task | null; dislikes: Task | null }): string {
  const parts: string[] = [];
  if (p.likes) parts.push(`<span class="lp-like">♥ Loves ${TASK_DOING[p.likes]} <small>+${percent(PREFERENCE.liked - 1)}</small></span>`);
  if (p.dislikes) parts.push(`<span class="lp-dislike">✗ Dislikes ${TASK_DOING[p.dislikes]} <small>−${percent(1 - PREFERENCE.disliked)}</small></span>`);
  return parts.length > 0 ? `<div class="lp-prefs" title="Works and walks faster at what they love, slower at what they dislike.">${parts.join('')}</div>` : '';
}

const traitChip = (trait: Trait): string => `<div class="lp-trait" title="${TRAIT_TEXT[trait].effect}">${icon(TRAIT_TEXT[trait].icon, 2)}<b>${TRAIT_TEXT[trait].name}</b><small>${TRAIT_TEXT[trait].effect}</small></div>`;

/** Shown in the order the stand needs them: selling first. */
const TASK_ORDER: readonly Task[] = ['sell', 'brew', 'supply'];

const STAT_TEXT: Record<Stat, { name: string; icon: string; grows: string; quote: string }> = {
  charisma: { name: 'Charisma', icon: 'star', grows: 'Selling', quote: 'Never runs out of things to say to a customer.' },
  strength: { name: 'Strength', icon: 'arm', grows: 'Carrying', quote: 'Carries a full crate like it is nothing.' },
  craft: { name: 'Craftsmanship', icon: 'flask', grows: 'Brewing', quote: 'Can taste a good lemonade from a mile away.' },
  stamina: { name: 'Stamina', icon: 'heart', grows: 'Any work', quote: 'Still going strong when everyone else is tired.' },
};

/** What a stat at `level` does, compared with level 1: up to twice as good at the highest level. */
function effectOf(stat: Stat, level: number): string {
  const extra = `+${Math.round((skillFactor(level) - 1) * 100)}%`;
  switch (stat) {
    case 'charisma':
      return `${extra} tips<br>${extra} customer happiness`;
    case 'strength':
      return `${extra} carried in one go`;
    case 'craft':
      return `${extra} brewing speed`;
    case 'stamina':
      return `${extra} longer before tired`;
  }
}

const STRONG: Record<Stat, string> = {
  charisma: 'Chats easily with customers',
  strength: 'Strong enough to carry a full crate',
  craft: 'Has a feel for a good lemonade',
  stamina: 'Hardly ever gets tired',
};
const WEAK: Record<Stat, string> = {
  charisma: 'shy with strangers',
  strength: 'struggles with heavy loads',
  craft: 'has never made lemonade',
  stamina: 'runs out of steam quickly',
};

/** A line about a kid looking for work: what they are best at, and worst at. */
function describe(stats: Stats): string {
  const best = bestStat(stats);
  const worst = STATS.reduce((w, s) => (stats[s] < stats[w] ? s : w));
  if (Math.floor(stats[best]) === Math.floor(stats[worst])) return 'An all-rounder: good at nothing yet, bad at nothing either.';
  return `${STRONG[best]}, but ${WEAK[worst]}.`;
}

/** How experienced someone is, from their stats together. */
function levelName(stats: Stats): string {
  const average = STATS.reduce((sum, s) => sum + Math.floor(stats[s]), 0) / STATS.length;
  return average < SKILL.hireTiers[1][0] ? 'Beginner' : average < SKILL.hireTiers[2][0] ? 'Some experience' : 'Experienced';
}

/** The stat someone is best at: what a helper is known for. */
const bestStat = (stats: Stats): Stat => STATS.reduce((best, s) => (stats[s] > stats[best] ? s : best));

const C = { ink: '#3a2a1c', dark: '#6a462c', line: '#e8d3a0', card: '#fdf6e3', sheet: '#fbefd2' };

export const PEOPLE_CSS = `
.lh-win.lh-wide:has(.lp-sheet) { width: min(1320px, calc(100vw - 32px)); }
.lp-tabs { display: flex; gap: 10px; margin-left: 8px; }
.lh .lp-tabs button { height: 46px; display: flex; align-items: center; gap: 10px; padding: 0 26px; font-size: 20px; color: ${C.ink}; background: #f6e2b4; border: 3px solid #4a2f1e; border-radius: 10px; box-shadow: inset 0 -4px 0 #d9bf8c, 0 3px 0 #2e1d12; }
.lh .lp-tabs button.on { color: ${C.ink}; background: #f6c94a; box-shadow: inset 0 -4px 0 #d79e24, 0 3px 0 #2e1d12; }
.lh .lp-tabs button:disabled { opacity: 0.55; }
.lp-tabs .lh-icon { width: 22px; }
.lw-head .lp-close { width: 40px; height: 40px; font-size: 22px; }
.lp-sheet { display: grid; grid-template-columns: 270px minmax(0, 1fr); margin: 12px 14px 14px; background: ${C.sheet}; border: 3px solid #4a2f1e; border-radius: 12px; box-shadow: inset 0 0 0 3px #f6dfae; overflow: hidden; }
@media (max-width: 1000px) { .lp-sheet { grid-template-columns: minmax(0, 1fr); } }
.lp-left { padding: 12px; border-right: 3px solid ${C.line}; }
.lp-right { padding: 12px; display: grid; grid-template-columns: minmax(0, 1fr) 320px; gap: 12px; align-content: start; }
@media (max-width: 1250px) { .lp-right { grid-template-columns: minmax(0, 1fr); } }
.lp-right > .lp-top { grid-column: 1 / -1; }
.lp-stack { display: flex; flex-direction: column; gap: 12px; min-width: 0; }
.lp-sec { background: ${C.card}; border: 2px solid ${C.line}; border-radius: 10px; padding: 0 12px 10px; }
.lp-sec > h4 { display: flex; align-items: center; gap: 10px; margin: 4px -8px 8px; padding: 6px 14px; background: ${C.dark}; color: #fbefd2; font-size: 21px; font-weight: 800;
  border-radius: 7px; text-shadow: 0 2px 0 #2e1d12; box-shadow: inset 0 -3px 0 #4a2f1e; }
.lp-sec > h4 .lh-icon { width: 24px; }
.lp-sec.plain > h4 { background: none; color: ${C.ink}; text-shadow: none; box-shadow: none; padding: 4px 6px 0; margin-bottom: 4px; }
.lp-team { display: flex; flex-direction: column; gap: 10px; margin-top: 10px; }
.lp-left > h4 { margin: 0; padding: 8px 14px; background: ${C.dark}; color: #fbefd2; font-size: 21px; font-weight: 800; border-radius: 8px; text-shadow: 0 2px 0 #2e1d12; box-shadow: inset 0 -3px 0 #4a2f1e; }
.lh .lp-member { height: auto; display: flex; align-items: center; gap: 14px; padding: 8px 12px; text-align: left; color: ${C.ink}; background: ${C.card}; border: 3px solid ${C.line}; border-radius: 10px; box-shadow: none; }
.lh .lp-member:hover { background: #fdeec4; }
.lh .lp-member.on { color: ${C.ink}; background: #f8d25c; border-color: #d79e24; box-shadow: inset 0 -3px 0 #e2b23a; }
.lp-member b { display: flex; align-items: center; gap: 8px; font-size: 22px; }
.lp-member b .lh-icon { width: 22px; }
.lp-member small { font-size: 17px; font-weight: 600; opacity: 0.85; }
.lh .lp-open { height: auto; min-height: 70px; display: flex; align-items: center; gap: 14px; padding: 8px 14px; text-align: left; font-size: 16px; font-weight: 600; color: ${C.ink};
  background: #efe3c4; border: 3px solid #e2d2a8; border-radius: 10px; box-shadow: none; opacity: 0.85; }
.lh .lp-open:hover { opacity: 1; }
.lp-top { display: flex; align-items: center; gap: 22px; padding: 0 4px 4px; }
.lp-name { flex: 1; min-width: 0; }
.lp-name b { display: flex; align-items: center; gap: 10px; font-size: 38px; line-height: 1.05; }
.lp-name b .lh-icon { width: 34px; }
.lp-name > div { font-size: 20px; font-weight: 600; opacity: 0.85; }
.lp-name > q { display: block; margin-top: 6px; font-size: 19px; font-style: italic; font-weight: 600; opacity: 0.85; quotes: '"' '"'; }
.lp-wage { position: relative; flex: none; display: flex; align-items: center; gap: 18px; min-width: 330px; padding: 16px 22px; background: ${C.card}; border: 3px solid ${C.line}; border-radius: 12px; }
.lp-wage > .lh-icon:first-child { width: 56px; }
.lp-wage small { display: block; font-size: 21px; font-weight: 600; }
.lp-wage b { font-size: 34px; }
.lp-wage span { font-size: 24px; font-weight: 600; }
.lp-wage em { display: block; font-style: normal; font-size: 14px; font-weight: 600; opacity: 0.75; }
.lp-wage .lp-i { position: absolute; top: 12px; right: 12px; width: 22px; opacity: 0.8; }
.lp-stats { display: grid; grid-template-columns: 36px auto auto minmax(90px, 1fr) auto; align-items: center; column-gap: 12px; }
.lp-stats > * { padding: 9px 0; border-bottom: 2px solid ${C.line}; }
.lp-stats > :nth-last-child(-n+5) { border-bottom: 0; }
.lp-stats .lh-icon { width: 34px; }
.lp-stats b { font-size: 22px; }
.lp-stats .lp-lv { font-size: 20px; white-space: nowrap; }
.lp-stats .lw-matchbar { display: block; flex: none; height: 20px; border-width: 3px; border-radius: 10px; }
.lp-stats small { font-size: 15px; font-weight: 600; line-height: 1.25; white-space: nowrap; }
.lp-doing { display: flex; align-items: center; gap: 12px; padding: 2px 4px 2px; font-size: 22px; font-weight: 800; }
.lp-doing .lh-icon { width: 28px; }
.lp-doing small { margin-left: auto; font-size: 16px; font-weight: 600; opacity: 0.8; }
.lp-sub { margin: 10px 2px 8px; font-size: 21px; font-weight: 800; }
.lp-tasks { display: flex; flex-direction: column; gap: 8px; }
.lh .lp-task { height: auto; display: flex; align-items: center; gap: 16px; padding: 8px 12px; text-align: left; font-size: 20px; font-weight: 600; color: ${C.ink}; background: ${C.card}; border: 2px solid ${C.line}; border-radius: 9px; box-shadow: none; }
.lh .lp-task:hover { background: #fdeec4; }
.lh .lp-task.on { color: ${C.ink}; background: ${C.card}; box-shadow: none; }
.lp-task > span:nth-child(3) { flex: 1; }
.lp-task .lh-icon { width: 26px; }
.lp-task .lp-grip { width: 14px; opacity: 0.8; }
.lp-check { display: inline-flex; align-items: center; justify-content: center; width: 28px; height: 28px; font-size: 20px; font-weight: 800; background: #fff; border: 3px solid #8a6a44; border-radius: 6px; }
.lp-task.on .lp-check { background: #f6c94a; border-color: #4a2f1e; }
.lp-sec p { margin: 2px 4px 8px; font-size: 18px; font-weight: 600; line-height: 1.3; }
.lp-map { display: grid; grid-template-columns: 28px auto minmax(0, 1fr); align-items: center; column-gap: 10px; padding: 0 4px; }
.lp-map > * { padding: 6px 0; border-bottom: 2px solid ${C.line}; }
.lp-map > :nth-last-child(-n+3) { border-bottom: 0; }
.lp-map .lh-icon { width: 26px; }
.lp-map > * { white-space: nowrap; }
.lp-map small { font-size: 13px; opacity: 0.75; }
.lp-map b { font-size: 17px; }
.lp-map span { font-size: 17px; font-weight: 600; }
.lp-sec.plain p { font-size: 16px; }
.lp-hiring { grid-template-columns: minmax(0, 1fr); }
.lp-cands { display: grid; grid-template-columns: repeat(auto-fit, minmax(240px, 1fr)); gap: 12px; }
.lp-cand { display: flex; flex-direction: column; gap: 8px; padding: 12px; background: #fff9ea; border: 3px solid ${C.line}; border-radius: 12px; }
.lp-cand-head { display: flex; align-items: center; gap: 12px; }
.lp-cand-head b { display: block; font-size: 26px; }
.lp-cand-head small { font-size: 15px; font-weight: 700; opacity: 0.75; }
.lp-cand .lp-desc { flex: 1; margin: 0; font-size: 16px; font-style: italic; }
.lp-mini { display: grid; grid-template-columns: 22px auto 30px minmax(50px, 1fr); align-items: center; gap: 4px 8px; font-size: 15px; font-weight: 600; }
.lp-mini .lh-icon { width: 20px; }
.lp-mini b { text-align: right; }
.lp-mini .lw-matchbar { flex: none; height: 12px; }
.lp-ask { font-size: 17px; font-weight: 600; }
.lp-ask b { font-size: 26px; }
.lp-ask small { display: block; font-size: 13px; opacity: 0.75; }
.lp-trait { display: grid; grid-template-columns: auto 1fr; align-items: center; column-gap: 8px; padding: 6px 10px; background: #eef6dc; border: 2px solid #b9d89a; border-radius: 9px; }
.lp-trait .lh-icon { grid-row: span 2; width: 24px; }
.lp-trait b { font-size: 17px; }
.lp-trait small { font-size: 14px; font-weight: 600; opacity: 0.8; }
.lp-prefs { display: flex; flex-direction: column; gap: 2px; margin-top: 6px; font-size: 15px; font-weight: 700; }
.lp-prefs small { font-weight: 600; opacity: 0.75; }
.lp-like { color: #3f8f4a; }
.lp-dislike { color: #b8483c; }
.lp-task .lp-like, .lp-task .lp-dislike { font-size: 20px; font-weight: 800; }
.lh .lp-hire-btn { margin-top: 14px; height: 50px; padding: 0 22px; font-size: 20px; box-shadow: inset 0 -4px 0 #d79e24, 0 3px 0 #2e1d12; }
`;

const hours = (minutes: number): string => `${(minutes / 60).toFixed(1)} h`;
const section = (title: string, ...body: string[]): string => lw('lp-sec', `<h4>${title}</h4>`, ...body);

/** The team: who works at the stand, what they are good at, what each does and may do; and hiring. */
export class PeopleWindow {
  private tab: PeopleTab = 'team';
  /** Index in `sim.workers` of the worker shown. */
  private picked = 0;
  /** How many workers there were when the window was last drawn: one more means someone was just hired. */
  private shownWorkers = 0;

  /** A button of this window (`p-tab:...`, `p-pick:...`); returns false if it was not one. */
  act(name: string, arg: string): boolean {
    if (name === 'p-tab') this.tab = arg as PeopleTab;
    else if (name === 'p-pick') {
      this.picked = Number(arg);
      this.tab = 'team';
    } else return false;
    return true;
  }

  html(sim: Lemonade): string {
    if (this.picked >= sim.workers.length) this.picked = 0;
    // Just hired: show the newcomer.
    if (this.tab === 'hire' && sim.workers.length > this.shownWorkers && this.shownWorkers > 0) {
      this.tab = 'team';
      this.picked = sim.workers.length - 1;
    }
    this.shownWorkers = sim.workers.length;
    const tabs = TABS.map(
      ([id, name, ic]) => `<button data-a="p-tab:${id}"${id === this.tab ? ' class="on"' : ''}>${icon(ic, 2)}${name}</button>`,
    ).join('');
    const head = `<div class="lw-head"><span class="lw-plate">${icon('person', 3)}People</span><div class="lp-tabs">${tabs}</div><span class="lh-grow"></span><button class="lh-close lp-close" data-a="close">×</button></div>`;
    const right = this.tab === 'hire' ? this.hire(sim) : this.member(sim, sim.workers[this.picked], this.picked);
    return head + lw('lp-sheet', this.team(sim), right);
  }

  private team(sim: Lemonade): string {
    const members = sim.workers.map((w, i) => {
      const crown = w === sim.kid ? icon('crown', 2) : '';
      return `<button class="lp-member${this.tab === 'team' && i === this.picked ? ' on' : ''}" data-a="p-pick:${i}">${face(w.look, 64, 4)}<span><b>${w.name}${crown}</b><small>${this.role(sim, w)}</small></span></button>`;
    });
    const more = `<button class="lp-open" data-a="p-tab:hire">${icon('person', 3)}<span>Another helper?<br>see Hire</span></button>`;
    return lw('lp-left', `<h4>Your team (${sim.workers.length})</h4>`, lw('lp-team', ...members, more));
  }

  private role(sim: Lemonade, w: Worker): string {
    return w === sim.kid ? 'Owner · Age 9' : w.trait ? `Helper · ${TRAIT_TEXT[w.trait].name}` : 'Helper';
  }

  private quote(sim: Lemonade, w: Worker): string {
    if (w === sim.kid) return `The mastermind behind ${escapeHtml(sim.villageName)}'s finest lemonade!`;
    return w.trait ? TRAIT_TEXT[w.trait].quote : STAT_TEXT[bestStat(w.stats)].quote;
  }

  private member(sim: Lemonade, w: Worker, index: number): string {
    return lw('lp-right', this.top(sim, w), lw('lp-stack', this.statsSection(w.stats), this.job(sim, w, index)), lw('lp-stack', this.growth(), this.leveling()));
  }

  private top(sim: Lemonade, w: Worker): string {
    const owner = w === sim.kid;
    const wage = owner
      ? `<div><small>Wage</small><b>none</b><em>owns the business</em></div>`
      : `<div><small>Wage</small><b>${formatMoney(sim.wageOf(w))}</b> <span>/ hour</span><em>${formatMoney(sim.wageToday(w))} earned today (${hours(w.onClock)} open)</em></div>`;
    return lw(
      'lp-top',
      face(w.look, 120, 8),
      `<div class="lp-name"><b>${w.name}${owner ? icon('crown', 3) : ''}</b><div>${this.role(sim, w)}</div><q>${this.quote(sim, w)}</q></div>`,
      `<div class="lp-wage" title="Paid for every hour the stand is open, at bedtime. Better helpers ask more.">${icon('coins', 5)}${wage}${icon('info', 2).replace('lh-icon', 'lh-icon lp-i')}</div>`,
    );
  }

  private statsSection(stats: Stats): string {
    return section('Stats', lw('lp-stats', ...STATS.flatMap((s) => this.statCells(stats, s))));
  }

  /** One stat as a row: its level, how far it is (as the bar), and what it does. */
  private statCells(stats: Stats, s: Stat): string[] {
    const level = Math.floor(stats[s]);
    const toNext = Math.round((stats[s] - level) * 100);
    const t = STAT_TEXT[s];
    return [
      icon(t.icon, 3),
      `<b>${t.name}</b>`,
      `<b class="lp-lv">Lv ${level}</b>`,
      `<span><span class="lw-matchbar" title="${level >= SKILL.max ? 'Highest level' : `${toNext}% to level ${level + 1}`}"><i style="width:${(stats[s] / SKILL.max) * 100}%"></i></span></span>`,
      `<small>${effectOf(s, level)}</small>`,
    ];
  }

  private job(sim: Lemonade, w: Worker, index: number): string {
    const doing = activityOf(w, w === sim.kid).text || w.note || 'Nothing to do';
    const carried = ITEMS.filter((i) => w.carry[i] > 0).map((i) => `${w.carry[i]} ${i}`).join(', ');
    const feeling = (t: Task): string => (t === w.likes ? '<span class="lp-like">♥</span>' : t === w.dislikes ? '<span class="lp-dislike">✗</span>' : '');
    const tasks = TASK_ORDER.map(
      (t) =>
        `<button class="lp-task${w.tasks[t] ? ' on' : ''}" data-a="task:${index}:${t}"><span class="lp-check">${w.tasks[t] ? '✓' : ''}</span>${icon(TASK_TEXT[t].icon, 2)}<span>${TASK_TEXT[t].name}</span>${feeling(t)}${icon('grip', 2).replace('lh-icon', 'lh-icon lp-grip')}</button>`,
    );
    const personality = w.trait ? `<div class="lp-sub">Personality</div>${traitChip(w.trait)}${preferences(w)}` : '';
    const nobody = TASKS.filter((t) => !sim.workers.some((x) => x.tasks[t]));
    const warn = nobody.length > 0 ? `<div class="lh-warn" style="margin-top:8px">Nobody is ${nobody.map((t) => TASK_DOING[t]).join(' or ')}.</div>` : '';
    return section(
      'Current job',
      `<div class="lp-doing">${icon('cup', 3)}${doing}${carried ? `<small>Carrying ${carried}</small>` : ''}</div>`,
      '<div class="lp-sub">Tasks</div>',
      lw('lp-tasks', ...tasks),
      warn,
      personality,
    );
  }

  /** Which work makes which stat grow. */
  private growth(): string {
    const rows = STATS.flatMap((s) => [icon(STAT_TEXT[s].icon, 3), `<b>${STAT_TEXT[s].grows}</b>`, `<span>→ ${STAT_TEXT[s].name}${s === 'stamina' ? ' <small>(slower)</small>' : ''}</span>`]);
    return section(`${icon('chart', 2)}Growth`, '<p>Stats improve by doing the matching work:</p>', lw('lp-map', ...rows));
  }

  private leveling(): string {
    const first = minutesToGrow(SKILL.min);
    const last = minutesToGrow(SKILL.max - 1);
    return lw(
      'lp-sec plain',
      `<h4>${icon('info', 2)}Leveling</h4>`,
      `<p>Levels go from ${SKILL.min} to ${SKILL.max}; at ${SKILL.max} a stat makes them twice as good. The first level takes about ${Math.round(first)} minutes of the matching work, the last about ${(last / 60).toFixed(1)} hours.</p>`,
    );
  }

  /** Hiring, one helper at a time (only while there is room): the kids looking for work today, side by side. */
  private hire(sim: Lemonade): string {
    const cards = sim.candidates.map((c, i) => this.candidateCard(sim, c, i));
    return lw(
      'lp-right lp-hiring',
      section(
        'Looking for work today',
        `<p>Each fetches, brews or sells next to ${sim.kid.name}: you choose. Better kids ask a higher wage, but the best is not always the best fit: each has their own trait, and works faster at what they love. They are paid every night for the hours the stand was open; if there is not enough money, they quit. Others come looking tomorrow.</p>`,
        lw('lp-cands', ...cards),
      ),
    );
  }

  private candidateCard(sim: Lemonade, c: Candidate, index: number): string {
    const wage = wageFor(c.stats, c.trait);
    const rows = STATS.flatMap((s) => [
      icon(STAT_TEXT[s].icon, 2),
      `<span>${STAT_TEXT[s].name}</span>`,
      `<b>${Math.floor(c.stats[s])}</b>`,
      `<span class="lw-matchbar"><i style="width:${(c.stats[s] / SKILL.max) * 100}%"></i></span>`,
    ]);
    return lw(
      'lp-cand',
      lw('lp-cand-head', face(c.look, 88, 6), `<div><b>${c.name}</b><small>${levelName(c.stats)}</small></div>`),
      `<p class="lp-desc">${describe(c.stats)}</p>`,
      lw('lp-mini', ...rows),
      traitChip(c.trait),
      preferences(c),
      `<div class="lp-ask"><b>${formatMoney(wage)}</b> / hour <small>${formatMoney(sim.dayWage(wage))} a day at today's hours</small></div>`,
      `<button class="lp-hire-btn" data-a="hire:${index}"${sim.canHire(index) ? '' : ' disabled'}>${icon('person', 2)} Hire ${c.name}</button>`,
    );
  }
}
