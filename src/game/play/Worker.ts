import type { Cell } from '../world/local/village';
import type { Trait } from './balance';
import type { Stat, Stats } from './Skills';
import { ITEMS, type Item, type Stock, emptyStock, stockTotal } from './Storage';
import type { Walker } from './walking';

/** Places the workers walk to. `home` is the front door. */
export type Place = 'home' | 'stand' | 'shed' | 'tree0' | 'tree1' | 'well' | 'yardWell' | 'market';
/** The places that are lemon trees, in the order of `Lemonade.trees`. */
export const TREE_PLACES: readonly Place[] = ['tree0', 'tree1'];
/** Where things are bought: so far only the market stall. */
export type Shop = 'market';

/**
 * One piece of a job: walk to `place`, then work there.
 * gather: pick up `item` (up to `want`) from the place; buy: shop for the shopping list at `shop`; sell: sell the lemons
 * carried to the market stall;
 * drop: put what is carried into the place's store (home: it leaves the business); serve: sell a cup to `customer` (an
 * index into the villagers);
 * wait / rest / sleep last until there is something better.
 */
export type Step =
  | GatherStep
  | { kind: 'buy'; place: Place; shop: Shop }
  | { kind: 'sell'; place: 'market' }
  | { kind: 'drop'; place: 'stand' | 'shed' | 'home' }
  | { kind: 'serve'; place: 'stand'; customer: number }
  | { kind: 'brew' | 'wait'; place: 'stand' }
  | { kind: 'rest' | 'sleep'; place: 'home' };
export type GatherStep = { kind: 'gather'; place: Place; item: Item; want: number };
export type StepKind = Step['kind'];

/** The kinds of work the player hands out: fetching and buying ingredients, brewing, serving customers. */
export type Task = 'supply' | 'brew' | 'sell';
export const TASKS: readonly Task[] = ['supply', 'brew', 'sell'];
/** The task a step is part of; resting and sleeping are no work. */
export const TASK_OF: Record<StepKind, Task | null> = { gather: 'supply', buy: 'supply', sell: 'supply', drop: 'supply', brew: 'brew', serve: 'sell', wait: 'sell', rest: null, sleep: null };

/** Someone working for the business: the kid who owns it, or an employee. */
export interface Worker extends Walker {
  name: string;
  /** Sprite, without the walk-cycle suffix. */
  look: string;
  /** Null for Sam. */
  trait: Trait | null;
  /** The task they like doing, and the one they do not (null: no preference). */
  likes: Task | null;
  dislikes: Task | null;
  /** Cell in front of the door of the house they sleep in. */
  home: number;
  /** What the player lets them do. */
  tasks: Record<Task, boolean>;
  /** What they are good at; grows by doing the work. Their wage follows it (see `wageFor`). */
  stats: Stats;
  /** Their latest level-ups, newest first (a few). */
  rises: { stat: Stat; level: number; day: number }[];
  /** Game minutes the stand was open today while they worked here: what today's wage pays for. */
  onClock: number;
  /** Game minutes spent walking, working and waiting today, for the people window. */
  log: { walk: number; work: number; wait: number };
  /** What is in their hands. */
  carry: Stock;
  /** Bought at the shops: carried in a crate. */
  crate: boolean;
  /** What is left to do, never empty: the first step is being done. */
  steps: Step[];
  /** On the way to the step's place (true) or doing it (false). */
  walking: boolean;
  /** Game minutes into the current piece of work, and how long it takes (0 = until something better comes up). */
  work: number;
  workTotal: number;
  /** In the house: out of sight. */
  inside: boolean;
  /** 1 = fresh .. 0 = exhausted. */
  energy: number;
  exhausted: boolean;
  /** Why they are waiting, when there is a reason worth telling. */
  note: string;
}

/** A kid looking for work: who the player can hire today. */
export interface Candidate {
  name: string;
  look: string;
  stats: Stats;
  trait: Trait;
  likes: Task;
  dislikes: Task;
}

/** Who someone is, as far as working goes. */
export type Person = Pick<Worker, 'name' | 'look' | 'stats' | 'trait' | 'likes' | 'dislikes'>;

/** `p` as a worker who sleeps behind door cell `home` and starts the game resting at `at`. */
export function newWorker(p: Person, home: number, at: Cell): Worker {
  return {
    name: p.name,
    look: p.look,
    trait: p.trait,
    likes: p.likes,
    dislikes: p.dislikes,
    home,
    tasks: { supply: true, brew: true, sell: true },
    stats: p.stats,
    rises: [],
    onClock: 0,
    log: { walk: 0, work: 0, wait: 0 },
    x: at.x + 0.5,
    y: at.y + 0.5,
    stride: 0,
    carry: emptyStock(),
    crate: false,
    steps: [{ kind: 'rest', place: 'home' }],
    walking: false,
    path: [],
    step: 0,
    work: 0,
    workTotal: 0,
    inside: true,
    energy: 1,
    exhausted: false,
    note: '',
  };
}

// --- what a worker is seen doing ---

/** What a worker is doing, for the label above their head. `progress` is 0..1, or null for open-ended. */
export interface Activity {
  text: string;
  progress: number | null;
}

export const ITEM_NAME: Record<Item, string> = { lemons: 'lemons', sugar: 'sugar', water: 'water' };
const PLACE_NAME: Record<Place, string> = {
  home: 'the house',
  stand: 'the stand',
  shed: 'the crate',
  tree0: 'the lemon tree',
  tree1: 'the young lemon tree',
  well: 'the village well',
  yardWell: 'the yard well',
  market: 'the market',
};

function carryText(w: Worker): string {
  const parts = ITEMS.filter((i) => w.carry[i] > 0).map((i) => `${w.carry[i]} ${ITEM_NAME[i]}`);
  return parts.join(' and ') || 'nothing';
}

/** What a worker is up to. `owner`: the kid whose business it is, who rests at home; employees take a break there. */
export function activityOf(w: Worker, owner: boolean): Activity {
  const step = w.steps[0];
  if (!step) return { text: '', progress: null };
  if (w.walking) {
    const to = PLACE_NAME[step.place];
    if (step.kind === 'drop') return { text: `Bringing ${carryText(w)} to ${to}`, progress: null };
    if (step.kind === 'sleep') return { text: 'Going home', progress: null };
    if (step.kind === 'rest') return { text: owner ? 'Going home' : 'Taking a break', progress: null };
    if (step.kind === 'buy') return { text: 'Off to the market', progress: null };
    if (step.kind === 'gather') return { text: `Off to ${to} for ${ITEM_NAME[step.item]}`, progress: null };
    return { text: `Going to ${to}`, progress: null };
  }
  const progress = w.workTotal > 0 ? Math.min(1, w.work / w.workTotal) : null;
  switch (step.kind) {
    case 'gather':
      return {
        text:
          step.place === 'stand' ? 'Clearing the stand'
          : TREE_PLACES.includes(step.place) ? 'Picking lemons'
          : step.item === 'water' ? 'Drawing water'
          : step.place === 'shed' ? `Taking ${ITEM_NAME[step.item]}`
          : 'Getting sugar',
        progress,
      };
    case 'sell':
      return { text: 'Selling lemons', progress };
    case 'buy':
      return { text: 'Shopping', progress };
    case 'drop':
      return { text: 'Putting things away', progress };
    case 'brew':
      return { text: 'Making lemonade', progress };
    case 'serve':
      return { text: w.work === 0 ? 'Waiting for the customer' : 'Pouring a cup', progress };
    case 'sleep':
      return { text: 'Asleep', progress: null };
    case 'rest':
      return { text: w.exhausted ? 'Exhausted, resting' : w.note || (owner ? 'At home' : 'On a break'), progress: null };
    case 'wait':
      return { text: w.note || 'Waiting for customers', progress: null };
  }
}

/** What a worker is carrying, for the sprite in their hands. */
export function carriedAs(w: Worker): 'crate' | 'bucket' | 'basket' | 'sack' | null {
  const c = w.carry;
  if (stockTotal(c) === 0) return null;
  if (w.crate) return 'crate';
  if (c.water > 0) return 'bucket';
  if (c.lemons > 0) return 'basket';
  return 'sack';
}
