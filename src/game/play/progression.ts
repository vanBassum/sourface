import { UPGRADE_IDS, type UpgradeId } from './balance';
import type { Ledger } from './Ledger';
import type { Lemonade } from './Lemonade';
import progressionFile from './progression.yaml';

/** How far one objective is: `now` of `goal`. */
export interface Progress {
  now: number;
  goal: number;
}

const allDays = (sim: Lemonade): Ledger[] => [...sim.history, sim.today];

/** Cups sold since the start of the game. */
export const cupsSoldEver = (sim: Lemonade): number => allDays(sim).reduce((sum, l) => sum + l.sold, 0);

/** The numbers objectives in progression.yaml can ask for. */
const METRICS = {
  recipeChosen: (sim: Lemonade) => (sim.recipeChosen ? 1 : 0),
  collected: (sim: Lemonade) => sim.totals.collected,
  brewed: (sim: Lemonade) => sim.totals.brewed,
  bought: (sim: Lemonade) => sim.totals.bought,
  tipped: (sim: Lemonade) => sim.totals.tipped,
  recipesMade: (sim: Lemonade) => sim.totals.recipesMade,
  cupsSold: cupsSoldEver,
  chapterSold: (sim: Lemonade) => cupsSoldEver(sim) - sim.objectives.soldBeforeChapter,
  // Today only, so the player sees how close today is; reached once any day gets there (objectives stay reached).
  daySold: (sim: Lemonade) => sim.today.sold,
  dayPerfect: (sim: Lemonade) => sim.today.remarks.perfect,
} satisfies Record<string, (sim: Lemonade) => number>;
export type Metric = keyof typeof METRICS;

/** New things to do that come with a chapter, each with its menu (upgrades, bought in Develop, are in balance.ts). */
export const FEATURE_IDS = ['recipe', 'supplies', 'people'] as const;
export type Feature = (typeof FEATURE_IDS)[number];

/** Everything progression.yaml places in a chapter. */
export type UnlockId = UpgradeId | Feature;
const KNOWN_UNLOCKS: readonly UnlockId[] = [...UPGRADE_IDS, ...FEATURE_IDS];

export interface Unlockable {
  name: string;
  icon: string;
  text: string;
  /** Cents for an upgrade; null for a feature. */
  cost: number | null;
  /** The upgrade that must be built before this one can be bought; null if none. */
  requires: UpgradeId | null;
}

export interface Objective {
  text: string;
  metric: Metric;
  goal: number;
  progress(sim: Lemonade): Progress;
}

export interface Chapter {
  title: string;
  /** Empty only for the last chapter, while its objectives are not written yet. */
  objectives: readonly Objective[];
  /** Available from the moment the player reaches this chapter. */
  items: readonly UnlockId[];
}

const progression = readProgression(progressionFile);

export const CHAPTERS: readonly Chapter[] = progression.chapters;
export const UNLOCKABLES: Readonly<Record<UnlockId, Unlockable>> = progression.items;
/** The upgrades only; readProgression made sure each has a cost. */
export const UPGRADES = Object.fromEntries(UPGRADE_IDS.map((id) => [id, progression.items[id]])) as Readonly<Record<UpgradeId, Unlockable & { cost: number }>>;

export function isUpgrade(id: string): id is UpgradeId {
  return (UPGRADE_IDS as readonly string[]).includes(id);
}

/** The chapter (0-based) in which `id` becomes available. */
export function chapterOf(id: UnlockId): number {
  return CHAPTERS.findIndex((chapter) => chapter.items.includes(id));
}

// --- reading progression.yaml ---

/** Thrown at startup for a progression.yaml the game cannot play; the message says where the problem is. */
function fail(where: string, problem: string): never {
  throw new Error(`progression.yaml, ${where}: ${problem}`);
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function text(value: unknown, where: string): string {
  if (typeof value !== 'string' || value.trim() === '') fail(where, 'expected text');
  return value;
}

function positive(value: unknown, where: string): number {
  if (typeof value !== 'number' || !(value > 0)) fail(where, 'expected a number above 0');
  return value;
}

function unlockId(value: unknown, where: string): UnlockId {
  const id = text(value, where);
  if (!(KNOWN_UNLOCKS as readonly string[]).includes(id)) fail(where, `unknown "${id}"; the game knows ${KNOWN_UNLOCKS.join(', ')}`);
  return id as UnlockId;
}

function requiredUpgrade(value: unknown, where: string): UpgradeId {
  const id = unlockId(value, where);
  if (!isUpgrade(id)) fail(where, `only an upgrade can be required, not "${id}"`);
  return id;
}

function readProgression(file: unknown): { chapters: Chapter[]; items: Record<UnlockId, Unlockable> } {
  if (!isRecord(file)) fail('top', 'expected `version`, `chapters` and `items`');
  if (file.version !== 2) fail('version', `expected 2, found ${String(file.version)}`);
  if (!isRecord(file.items)) fail('items', 'expected a map of item id to name, icon, text (and cost for upgrades)');
  if (!Array.isArray(file.chapters) || file.chapters.length === 0) fail('chapters', 'expected a list');

  const items = {} as Record<UnlockId, Unlockable>;
  for (const [key, info] of Object.entries(file.items)) {
    const id = unlockId(key, `items ${key}`);
    const where = `item ${id}`;
    if (!isRecord(info)) fail(where, 'expected name, icon and text');
    if (isUpgrade(id) !== (info.cost !== undefined)) fail(`${where} cost`, isUpgrade(id) ? 'an upgrade needs a cost in cents' : 'only upgrades have a cost');
    items[id] = {
      name: text(info.name, `${where} name`),
      icon: text(info.icon, `${where} icon`),
      text: text(info.text, `${where} text`),
      cost: info.cost === undefined ? null : positive(info.cost, `${where} cost`),
      requires: info.requires === undefined ? null : requiredUpgrade(info.requires, `${where} requires`),
    };
  }
  for (const id of KNOWN_UNLOCKS) if (!(id in items)) fail('items', `the game has "${id}" but the file does not describe it`);

  const list: unknown[] = file.chapters;
  const chapters = list.map((chapter, i) => readChapter(chapter, `chapter ${i + 1}`, i === list.length - 1));
  for (const id of KNOWN_UNLOCKS) {
    const count = chapters.filter((c) => c.items.includes(id)).length;
    if (count !== 1) fail('chapters', `"${id}" must be in exactly one chapter's items, found in ${count}`);
  }
  const chapterIndex = (id: UnlockId): number => chapters.findIndex((c) => c.items.includes(id));
  for (const id of KNOWN_UNLOCKS) {
    const required = items[id].requires;
    if (required && chapterIndex(required) > chapterIndex(id)) fail(`item ${id} requires`, `"${required}" comes in a later chapter`);
  }
  return { chapters, items };
}

function readChapter(chapter: unknown, where: string, last: boolean): Chapter {
  if (!isRecord(chapter)) fail(where, 'expected title, objectives and items');
  if (!Array.isArray(chapter.objectives)) fail(`${where} objectives`, 'expected a list');
  if (chapter.objectives.length === 0 && !last) fail(`${where} objectives`, 'only the last chapter may have none: the player could never leave it');
  if (!Array.isArray(chapter.items)) fail(`${where} items`, 'expected a list, [] for none');

  const objectives = chapter.objectives.map((objective: unknown, i: number): Objective => {
    const at = `${where} objective ${i + 1}`;
    if (!isRecord(objective)) fail(at, 'expected text, metric and goal');
    const metric = text(objective.metric, `${at} metric`);
    if (!(metric in METRICS)) fail(`${at} metric`, `unknown "${metric}"; known: ${Object.keys(METRICS).join(', ')}`);
    const goal = positive(objective.goal, `${at} goal`);
    const measure = METRICS[metric as Metric];
    return { text: text(objective.text, `${at} text`), metric: metric as Metric, goal, progress: (sim) => ({ now: measure(sim), goal }) };
  });
  const items = chapter.items.map((id: unknown, i: number) => unlockId(id, `${where} items ${i + 1}`));
  return { title: text(chapter.title, `${where} title`), objectives, items };
}
