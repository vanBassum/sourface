import { Rng, clamp } from '@engine';
import type { Cell } from '../world/local/village';
import {
  BEDTIME, CARRY, CLOSE_AT, type Doing, DRINK_MINUTES, ENERGY, JUGS, KID_SPEED, LEMON_MINUTES, MARKET, MAX_PRICE,
  MAX_VILLAGERS, MINUTES_PER_SECOND, NEIGHBOUR, NIGHT_FROM, NIGHT_SPEED, NIGHT_UNTIL, OCCUPATIONS, type Occupation, OPEN_AT, PATIENCE, PRICE_STEP,
  PREFERENCE, ROUTINE_SHIFT, ROUTINES, SAPLING_MINUTES, RECIPE, SHED_GRID, TRAIT_IDS, type Trait, SHELF, SKILL, STAFF, STOCK, STANDS, SUN_DOWN, SUN_UP, THIRST, TREE_CAPACITY, type UpgradeId, VILLAGER_SPEED, WAKE, WELL, WORK,
} from './balance';
import { type Flavour, type Recipe, type SavedRecipe, type Remark, type Taste, TasteNotes, complaint, remarkOn, cupsOf, fitRecipe, sameRecipe, spaceOf, match, personalTaste, tasteOf, tipShare, villageTaste } from './Recipe';
import { ITEMS, type Item, type Placed, type Stock, Store, type Stored, emptyStock, stockTotal } from './Storage';
import { Neighbour, type NeighbourSave } from './Neighbour';
import { Objectives, type ObjectivesSave } from './Objectives';
import { UPGRADES, cupsSoldEver } from './progression';
import { type Stat, type Stats, minutesToGrow, skillFactor, startingStats, traitEffect, wageFor } from './Skills';
import type { Town } from './Town';

const HOUR = 60;
const DAY = 24 * HOUR;
/** Real seconds a thought bubble stays. */
const MOOD_SECONDS = 2.5;

export { ITEMS, type Item, type Stock, Store, stockTotal } from './Storage';

/** What can be bought. */
export type Bought = 'lemons' | 'sugar';
export const BOUGHT: readonly Bought[] = ['lemons', 'sugar'];


export interface LemonTree {
  cell: Cell;
  /** Where the kid stands to pick. */
  spot: number;
  ripe: number;
  capacity: number;
  /** Daylight minutes towards the next lemon. */
  timer: number;
  /** Minutes until a young tree bears fruit (0 = it does). */
  growing: number;
}

export interface Well {
  cell: Cell;
  spot: number;
  /** In jugfuls. */
  water: number;
  capacity: number;
  refillMinutes: number;
  timer: number;
}

/** Places the kid walks to. `home` is the front door. */
export type Place = 'home' | 'stand' | 'shed' | 'tree0' | 'tree1' | 'well' | 'market';
/** Where things are bought: so far only the market stall. */
export type Shop = 'market';

export type Mood = 'love' | 'happy' | 'yuck' | 'bleh' | 'angry' | 'pricey' | 'thirsty' | 'wait';

/** A cup of salty lemonade someone threw down, in cells; `minutes` until it is gone. */
export interface Spill {
  x: number;
  y: number;
  minutes: number;
}
type Goal = 'home' | 'visit' | 'stroll' | 'queue' | 'work' | 'shop';

export interface Villager {
  name: string;
  /** Which sprite. */
  look: number;
  /** Cell in front of their own front door. */
  home: number;
  occupation: Occupation;
  /** Cell they work at: a door they go in at, or a spot outside (a farm, the market stall); -1 for the retired. */
  work: number;
  worksOutside: boolean;
  /** Minutes this villager keeps their occupation's day later (or earlier, below 0). */
  shift: number;
  /** The part of their day they are acting on. */
  doing: Doing;
  /** Position in cells. */
  x: number;
  y: number;
  /** Small fixed offset, so people on the same road do not walk in one line. */
  offX: number;
  offY: number;
  /** `home` and `inside` (visiting someone, or at work indoors) are out of sight. */
  state: 'home' | 'inside' | 'walk' | 'idle' | 'queue';
  goal: Goal;
  path: number[];
  step: number;
  /** Game minutes left at home, inside or idling. */
  timer: number;
  /** Cells walked: drives the walk cycle. */
  stride: number;
  /** Cents. */
  money: number;
  /** 0 (not at all) .. 1 (parched). */
  thirst: number;
  thirstRate: number;
  /** How they like their lemonade. */
  taste: Taste;
  /** How much the last cup they bought was to their taste (0..1), null if they never bought one. */
  lastMatch: number | null;
  /** What they thought of their last cup. */
  lastRemark: Remark | null;
  /** How easily they part with money. */
  generosity: number;
  /** What they think of the stand: -1 .. 1. */
  liking: number;
  /** Has made up their mind about the stand on this pass. */
  decided: boolean;
  /** Game minutes spent in line. */
  waited: number;
  /** Game minutes left of the cup they carry around. */
  drinking: number;
  /** Where they were going before they got in line. */
  resumeCell: number;
  resumeGoal: Goal;
  mood: Mood | null;
  moodTime: number;
  /** Cups bought, ever. */
  bought: number;
}

/** Walker of a path of cells. */
type Walker = Pick<Villager, 'x' | 'y' | 'stride' | 'path' | 'step'>;

/** The books of one day. */
export interface Ledger {
  day: number;
  sold: number;
  /** Cents. */
  revenue: number;
  /** Spent on ingredients. */
  supplies: number;
  /** Spent on building. */
  building: number;
  /** Thirsty passers-by who found the stand sold out. */
  missed: number;
  /** Thirsty passers-by who found it too expensive. */
  pricey: number;
  /** Customers who left the line angry. */
  angry: number;
  /** Tips on top of the price, cents. */
  tips: number;
  /** Summed match (0..1) of the cups sold: divided by `sold`, how much to people's taste they were. */
  liked: number;
  /** Customers who found their cup too sour, too sweet or too watery. */
  complaints: Record<Flavour, number>;
  /** What customers thought of their cups: how many thought each. */
  remarks: Record<Remark, number>;
  /** Paid to employees. */
  wages: number;
}
const newLedger = (day: number): Ledger => ({
  day, sold: 0, revenue: 0, supplies: 0, building: 0, missed: 0, pricey: 0, angry: 0, tips: 0, liked: 0, complaints: { sour: 0, sweet: 0, light: 0 }, wages: 0,
  remarks: { perfect: 0, lessSour: 0, moreSour: 0, lessSweet: 0, moreSweet: 0, lessLight: 0, moreLight: 0 },
});

/** Money spent on a day: ingredients, building and wages. */
export const spent = (l: Ledger): number => l.supplies + l.building + l.wages;
/** Money earned on a day minus what was spent. */
export const profit = (l: Ledger): number => l.revenue + l.tips - spent(l);

/**
 * One piece of a job: walk to `place`, then work there.
 * gather: pick up `item` (up to `want`) from the place; buy: shop for the shopping list at `shop`;
 * drop: put what is carried into the place's store; wait / rest / sleep last until there is something better.
 */
type StepKind = 'gather' | 'buy' | 'drop' | 'brew' | 'serve' | 'wait' | 'rest' | 'sleep';
interface Step {
  kind: StepKind;
  place: Place;
  item?: Item;
  want?: number;
  shop?: Shop;
}

/** The kinds of work the player hands out: fetching and buying ingredients, brewing, serving customers. */
export type Task = 'supply' | 'brew' | 'sell';
export const TASKS: readonly Task[] = ['supply', 'brew', 'sell'];
/** The task a step is part of; resting and sleeping are no work. */
const TASK_OF: Record<StepKind, Task | null> = { gather: 'supply', buy: 'supply', drop: 'supply', brew: 'brew', serve: 'sell', wait: 'sell', rest: null, sleep: null };

/** Someone working for the business: the kid who owns it, or an employee. */
export interface Worker {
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
  /** Position in cells. */
  x: number;
  y: number;
  /** Cells walked: drives the walk cycle. */
  stride: number;
  /** What is in their hands. */
  carry: Stock;
  /** Bought at the shops: carried in a crate. */
  crate: boolean;
  /** What is left to do: the first step is being done. */
  steps: Step[];
  /** On the way to the step's place (true) or doing it (false). */
  walking: boolean;
  path: number[];
  /** Index into `path`. */
  step: number;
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
type Person = Pick<Worker, 'name' | 'look' | 'stats' | 'trait' | 'likes' | 'dislikes'>;

function newWorker(p: Person, home: number, at: Cell): Worker {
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

/** Bumped whenever `GameSave` changes shape: older saves are then not loaded. */
export const SAVE_VERSION = 11;

/** Counted since the start of the game, for the objectives. */
export interface Totals {
  collected: number;
  brewed: number;
  /** Ingredients bought in shops. */
  bought: number;
  /** Cups that earned a tip. */
  tipped: number;
  /** Recipes the player made or changed in the workshop. */
  recipesMade: number;
}

/** A storage grid in a saved game. */
interface StoreSave {
  w: number;
  h: number;
  items: Placed[];
}

/** A game in progress, as plain data; see `Lemonade.save`. */
export interface GameSave {
  version: number;
  day: number;
  minutes: number;
  money: number;
  price: number;
  recipes: SavedRecipe[];
  brewing: number;
  openAt: number;
  closeAt: number;
  built: Record<UpgradeId, boolean>;
  stand: StoreSave;
  shed: StoreSave;
  output: StoreSave;
  trees: LemonTree[];
  well: { water: number; timer: number };
  market: Record<Bought, number> | null;
  goal: Record<Stored, number>;
  today: Ledger;
  history: Ledger[];
  totals: Totals;
  objectives: ObjectivesSave;
  heard: { n: number; sum: Taste; sumSq: Taste };
  workers: Worker[];
  /** Missing in games saved before there was a choice of helpers. */
  candidates?: Candidate[];
  villagers: Villager[];
  /** Indices into `villagers`, first in line first. */
  queue: number[];
  neighbour: NeighbourSave;
  spills: Spill[];
  rng: number;
  wasOpen: boolean;
}

/** What a worker is doing, for the label above their head. `progress` is 0..1, or null for open-ended. */
export interface Activity {
  text: string;
  progress: number | null;
}

const ITEM_NAME: Record<Item, string> = { lemons: 'lemons', sugar: 'sugar', water: 'water' };
const STAT_NAME: Record<Stat, string> = { charisma: 'selling', strength: 'carrying', craft: 'brewing', stamina: 'keeping going' };
const PLACE_NAME: Record<Place, string> = {
  home: 'the house',
  stand: 'the stand',
  shed: 'the crate',
  tree0: 'the lemon tree',
  tree1: 'the young lemon tree',
  well: 'the village well',
  market: 'the market',
};
function carryText(w: Worker): string {
  const parts = ITEMS.filter((i) => w.carry[i] > 0).map((i) => `${w.carry[i]} ${ITEM_NAME[i]}`);
  return parts.join(' and ') || 'nothing';
}

const NAMES = [
  'Ada', 'Bram', 'Cleo', 'Dirk', 'Elif', 'Finn', 'Greta', 'Hugo', 'Ines', 'Jasper', 'Kai', 'Lotte', 'Milo', 'Noor', 'Otto', 'Pien',
  'Quinn', 'Rosa', 'Sem', 'Tess', 'Ulla', 'Vince', 'Wim', 'Xena', 'Yara', 'Zep', 'Mr. Bakker', 'Mrs. Visser',
];

const NAME_START = ['Lemon', 'Sun', 'Honey', 'Mill', 'Brook', 'Oak', 'Clover', 'Amber', 'Willow', 'Hazel', 'Harbour', 'Bramble'];
const NAME_END = ['field', 'ford', 'haven', 'wick', 'stead', 'dale', 'by', 'ton', 'well', 'mere'];
function villageName(rng: Rng): string {
  return NAME_START[rng.int(0, NAME_START.length)] + NAME_END[rng.int(0, NAME_END.length)];
}

/** Where villagers can work: spots by the pens of farm animals, and the doors round the square (shops and workshops). */
interface Workplaces {
  farms: number[];
  centre: number[];
}

/** `doors`: the villagers' front doors, `wellSpot`: where people stand at the well; all walkable cells. */
function findWorkplaces(town: Town, doors: number[], wellSpot: number): Workplaces {
  const fromSquare = (d: number): number => Math.abs(town.cellX(d) - town.cellX(wellSpot)) + Math.abs(town.cellY(d) - town.cellY(wellSpot));
  const centre = [...doors].sort((a, b) => fromSquare(a) - fromSquare(b)).slice(0, Math.ceil(doors.length / 3));
  const farms: number[] = [];
  for (const pen of town.layout.pens) {
    const spot = besidePen(town, pen);
    // A pen behind a hedge may have no way to it.
    if (spot >= 0 && town.path(spot, wellSpot) !== null) farms.push(spot);
  }
  return { farms, centre };
}

/** A walkable cell just outside the pen's fence, or -1. */
function besidePen(town: Town, pen: { x0: number; y0: number; x1: number; y1: number }): number {
  for (let ring = 1; ring <= 3; ring++) {
    for (let x = pen.x0 - ring; x <= pen.x1 + ring; x++) {
      for (const y of [pen.y1 + ring, pen.y0 - ring]) if (town.walkable(x + 0.5, y + 0.5)) return town.index({ x, y });
    }
    for (let y = pen.y0 - ring; y <= pen.y1 + ring; y++) {
      for (const x of [pen.x0 - ring, pen.x1 + ring]) if (town.walkable(x + 0.5, y + 0.5)) return town.index({ x, y });
    }
  }
  return -1;
}

type Job = Pick<Villager, 'occupation' | 'work' | 'worksOutside' | 'shift'>;

function chooseJob(rng: Rng, home: number, places: Workplaces): Job {
  const shift = Math.round(rng.range(-ROUTINE_SHIFT, ROUTINE_SHIFT));
  const r = rng.next();
  if (r < OCCUPATIONS.retired) return { occupation: 'retired', work: -1, worksOutside: false, shift };
  if (r < OCCUPATIONS.retired + OCCUPATIONS.farmer && places.farms.length > 0) {
    return { occupation: 'farmer', work: places.farms[rng.int(0, places.farms.length)], worksOutside: true, shift };
  }
  const occupation = r < OCCUPATIONS.retired + OCCUPATIONS.farmer + OCCUPATIONS.shopkeeper ? 'shopkeeper' : 'worker';
  // Not at their own front door, if there is another.
  const k = rng.int(0, places.centre.length);
  const work = places.centre[k] === home && places.centre.length > 1 ? places.centre[(k + 1) % places.centre.length] : places.centre[k];
  return { occupation, work, worksOutside: false, shift };
}

/** The part of the day a villager is in at `minutes` past midnight: their occupation's day, moved by their shift. */
function doingAt(v: Villager, minutes: number): Doing {
  const day = ROUTINES[v.occupation];
  let doing = day[0][1];
  for (const [hour, d] of day) if (minutes >= hour * HOUR + v.shift) doing = d;
  return doing;
}

/**
 * The lemonade game: a kid, lemon trees, the village well, mum's kitchen, the market, a stand and a village of thirsty people.
 * Everybody acts on their own; the player runs the business (recipe, price, hours, shopping list, building).
 * Pure simulation; knows nothing about rendering or input devices.
 */
export class Lemonade {
  readonly town: Town;
  readonly villagers: Villager[] = [];
  /** Customers in line, first in line first. */
  readonly queue: Villager[] = [];
  /** The kid first, then employees. */
  readonly workers: Worker[] = [];
  /** Employees hired so far, ever: picks the next one's name. */
  /** The kids looking for work today, from least to most skilled: new ones every day. */
  candidates: Candidate[];

  day = 1;
  /** Minutes since midnight. */
  minutes = WAKE;
  /** Cents. */
  money = 500;
  /** Cents per cup. */
  price = 50;
  /** The player's recipes; `brewing` is the one the kid makes. Cups remember the recipe they were made with. */
  readonly recipes: SavedRecipe[] = RECIPE.starters.map((s) => ({ name: s.name, recipe: { ...s.recipe } }));
  brewing = 0;
  readonly villageName: string;
  /** What this village likes on average: hidden, the player finds out by selling. */
  readonly villageTaste: Taste;
  /** What customers told the kid about their taste. */
  readonly heard = new TasteNotes();
  openAt = OPEN_AT;
  closeAt = CLOSE_AT;
  readonly built: Record<UpgradeId, boolean> = { stand: false, shelf: false, jug: false, shed: false, tree: false, lemonBuying: false, finances: false, marketResearch: false };

  readonly stand = new Store(STANDS.small.grid.w, STANDS.small.grid.h);
  readonly shed = new Store(SHED_GRID.w, SHED_GRID.h);
  /** Poured cups, waiting for customers. */
  readonly output = new Store(SHELF.small.w, SHELF.small.h);
  readonly trees: LemonTree[] = [];
  /** The village well on the square: the only water. */
  readonly well: Well;
  /** What the market stall has left today; null if the village has no market. */
  readonly market: Record<'lemons' | 'sugar', number> | null;
  /** How much of everything to keep: the kid gathers and buys up to it, and brews until this many cups are ready. */
  readonly goal: Record<Stored, number> = { ...STOCK.goal };

  today: Ledger = newLedger(1);
  /** Past days, oldest first. */
  readonly history: Ledger[] = [];
  /** Set when a working day ends; the UI shows it and clears it. */
  summary: Ledger | null = null;
  /** Things to tell the player; the UI takes them out. */
  readonly messages: string[] = [];
  /** Counts over the whole game that the ledgers do not keep: items picked up or bought, batches brewed. */
  readonly totals: Totals = { collected: 0, brewed: 0, bought: 0, tipped: 0, recipesMade: 0 };
  readonly objectives = new Objectives();
  /** The girl next door, who salts the cups some nights. */
  readonly neighbour: Neighbour;
  readonly spills: Spill[] = [];
  /** The day a customer last spat out a salty cup: the player is told once a day. */
  private saltNoticedOn = 0;

  private readonly rng: Rng;
  private wasOpen = false;
  /** Cells where the kid stands to do things. */
  private readonly spots: Record<Place, number>;
  /** Walking distance (cells) from the stand to each place. */
  private readonly distance: Partial<Record<Place, number>> = {};

  constructor(town: Town, seed: string) {
    this.town = town;
    this.rng = new Rng(seed).fork('lemonade');
    this.villageTaste = villageTaste(this.rng.fork('taste'), JUGS.small.holds);
    this.villageName = villageName(this.rng.fork('name'));
    const { home, layout } = town;
    const wellCell = layout.well;
    if (!wellCell) throw new Error('The village to play in needs a well on its square: it is the only water.');
    const near = (c: Cell, offsets: readonly [number, number][] = [[0, 1], [-1, 0], [1, 0], [0, -1], [-1, 1], [1, 1]]): number => {
      for (const [dx, dy] of offsets) if (town.walkable(c.x + dx + 0.5, c.y + dy + 0.5)) return town.index({ x: c.x + dx, y: c.y + dy });
      return town.index(home.door);
    };
    this.spots = {
      home: town.index(home.door),
      // Behind the table, facing the road.
      stand: near(home.stand, [[0, -1], [-1, -1], [1, -1], [-1, 0], [1, 0]]),
      shed: near(home.shed, [[-1, 0], [0, -1], [0, 1], [1, 0]]),
      tree0: near(home.tree),
      tree1: near(home.tree2),
      well: near(wellCell),
      market: layout.market ? near(layout.market) : -1,
    };
    this.trees.push(this.newTree(home.tree, this.spots.tree0, 0));
    this.trees[0].ripe = TREE_CAPACITY;
    this.well = { cell: wellCell, spot: this.spots.well, water: WELL.capacity, capacity: WELL.capacity, refillMinutes: WELL.refillMinutes, timer: 0 };
    this.market = layout.market ? { ...MARKET.stock } : null;
    for (const place of Object.keys(this.spots) as Place[]) {
      const spot = this.spots[place];
      if (spot < 0) continue;
      const path = place === 'stand' ? [] : town.path(this.spots.stand, spot);
      if (path) this.distance[place] = path.length;
    }

    const sam: Person = { name: 'Sam', look: 'kid', stats: startingStats(), trait: null, likes: null, dislikes: null };
    this.workers.push(newWorker(sam, this.spots.home, home.door));

    const rng = this.rng;
    const doors = layout.doors.map((d) => town.index(d)).filter((d) => town.walkable(town.cellX(d), town.cellY(d)));
    const count = Math.min(MAX_VILLAGERS, doors.length * 2);
    const workplaces = findWorkplaces(town, doors, this.spots.well);
    const jobRng = rng.fork('jobs');
    for (let i = 0; i < count; i++) {
      const door = doors[i % doors.length];
      this.villagers.push({
        name: NAMES[i % NAMES.length],
        look: rng.int(0, 8),
        home: door,
        ...chooseJob(jobRng, door, workplaces),
        doing: 'home',
        x: town.cellX(door) + 0.5,
        y: town.cellY(door) + 0.5,
        offX: rng.range(-0.3, 0.3),
        offY: rng.range(-0.25, 0.25),
        state: 'home',
        goal: 'home',
        path: [],
        step: 0,
        timer: rng.range(0, 120),
        stride: 0,
        money: rng.int(2, 12) * 100,
        thirst: rng.range(0.1, 0.7),
        thirstRate: rng.range(0.6, 1.6),
        taste: personalTaste(this.villageTaste, rng),
        lastMatch: null,
        lastRemark: null,
        generosity: rng.range(0.6, 1.6),
        liking: 0,
        decided: false,
        waited: 0,
        drinking: 0,
        resumeCell: door,
        resumeGoal: 'home',
        mood: null,
        moodTime: 0,
        bought: 0,
      });
    }
    // The market stall has a keeper, standing behind it.
    const keeper = this.villagers.find((v) => v.occupation === 'shopkeeper');
    if (keeper && this.spots.market >= 0) {
      keeper.work = this.spots.market;
      keeper.worksOutside = true;
    }
    this.candidates = this.rollCandidates();
    this.neighbour = new Neighbour(town);
  }

  /** One kid per hire tier, with names and looks nobody on the team has. */
  private rollCandidates(): Candidate[] {
    const rng = this.rng;
    const takenNames = new Set(this.workers.map((w) => w.name));
    const names = STAFF.names.filter((n) => !takenNames.has(n));
    const takenLooks = new Set(this.workers.map((w) => w.look));
    const looks = Array.from({ length: STAFF.looks }, (_, i) => `helper_${i}`).filter((l) => !takenLooks.has(l));
    return SKILL.hireTiers.map(([low, high]) => {
      const roll = (): number => rng.int(low, high + 1);
      const name = names.splice(rng.int(0, names.length), 1)[0] ?? 'Kim';
      const look = looks.splice(rng.int(0, looks.length), 1)[0] ?? 'helper_0';
      const likes = TASKS[rng.int(0, TASKS.length)];
      const others = TASKS.filter((t) => t !== likes);
      return {
        name,
        look,
        stats: { charisma: roll(), strength: roll(), craft: roll(), stamina: roll() },
        trait: TRAIT_IDS[rng.int(0, TRAIT_IDS.length)],
        likes,
        dislikes: others[rng.int(0, others.length)],
      };
    });
  }

  private newTree(cell: Cell, spot: number, growing: number): LemonTree {
    return { cell, spot, ripe: 0, capacity: TREE_CAPACITY, timer: 0, growing };
  }

  // --- what the player decides ---

  /** The kid who owns the business. */
  get kid(): Worker {
    return this.workers[0];
  }

  get employees(): Worker[] {
    return this.workers.slice(1);
  }

  /** Whether candidate `index` can be hired now: its chapter reached, and money for a full day of their wage. */
  canHire(index: number): boolean {
    const c = this.candidates[index];
    return !!c && this.objectives.isAvailable('people') && this.money >= this.dayWage(wageFor(c.stats, c.trait));
  }

  /** What `hourly` comes to for a whole day of the stand's current opening hours, in cents. */
  dayWage(hourly: number): number {
    return Math.round((hourly * (this.closeAt - this.openAt)) / HOUR);
  }

  /** Cents an hour the stand is open: what their stats are worth; the kid owns the business and earns nothing. */
  wageOf(w: Worker): number {
    return w === this.kid ? 0 : wageFor(w.stats, w.trait);
  }

  /** What `w` has earned so far today, in cents. */
  wageToday(w: Worker): number {
    return Math.round((this.wageOf(w) * w.onClock) / HOUR);
  }

  /** Hires candidate `index`: they live in the house nearest to the kid's and come over to work. */
  hire(index: number): boolean {
    if (!this.canHire(index)) return false;
    const hired = this.candidates.splice(index, 1)[0];
    const town = this.town;
    const door = town.home.door;
    const doors = town.layout.doors.filter((d) => town.walkable(d.x + 0.5, d.y + 0.5));
    const near = doors.reduce((a, b) => (Math.hypot(b.x - door.x, b.y - door.y) < Math.hypot(a.x - door.x, a.y - door.y) ? b : a), doors[0] ?? door);
    this.workers.push(newWorker(hired, town.index(near), near));
    this.say(`${hired.name} starts working for you`);
    return true;
  }

  /** Allows or forbids a kind of work for a worker. */
  toggleTask(w: Worker, task: Task): void {
    if (this.objectives.isAvailable('people')) w.tasks[task] = !w.tasks[task];
  }

  /** Cups of lemonade poured and waiting on the stand. */
  get cups(): number {
    return this.output.stock.cup;
  }

  get standSize(): (typeof STANDS)['small' | 'big'] {
    return this.built.stand ? STANDS.big : STANDS.small;
  }

  get jug(): (typeof JUGS)['small' | 'big'] {
    return this.built.jug ? JUGS.big : JUGS.small;
  }

  /** Ingredients for one jug with the current recipe. */
  get jugNeeds(): Stock {
    return { ...this.recipe };
  }

  /** A full jug's ingredients fit on the stand. */
  get jugFits(): boolean {
    return this.stand.holds(this.jugNeeds);
  }

  /** The stand is open for business now. */
  get open(): boolean {
    return this.minutes >= this.openAt && this.minutes < this.closeAt;
  }

  get night(): boolean {
    return this.minutes >= NIGHT_FROM || this.minutes < NIGHT_UNTIL;
  }

  /** Average opinion of the villagers about the stand, -1 .. 1. */
  get reputation(): number {
    return this.villagers.reduce((s, v) => s + v.liking, 0) / Math.max(1, this.villagers.length);
  }

  changePrice(steps: number): void {
    this.price = clamp(this.price + steps * PRICE_STEP, PRICE_STEP, MAX_PRICE);
  }

  /** The recipe the kid brews. */
  get recipe(): Recipe {
    return this.recipes[this.brewing].recipe;
  }

  /** Game minutes it takes to brew a batch of `recipe`: the more goes in, the longer. */
  brewMinutes(recipe: Recipe = this.recipe): number {
    return spaceOf(recipe) * this.jug.minutesPerPart;
  }

  /** Changes a saved recipe. The cups already poured keep the recipe they were made with. */
  saveRecipe(index: number, recipe: Recipe): void {
    const r = this.recipes[index];
    if (!r) return;
    const fitted = fitRecipe(recipe, this.jug.holds);
    if (sameRecipe(fitted, r.recipe)) return;
    r.recipe = fitted;
    this.totals.recipesMade++;
  }

  /** Keeps a new recipe; returns where it is in the list, or -1 if the list is full. */
  addRecipe(name: string, recipe: Recipe): number {
    if (this.recipes.length >= RECIPE.maxSaved) return -1;
    this.recipes.push({ name: name.trim() || 'Lemonade', recipe: fitRecipe(recipe, this.jug.holds) });
    this.totals.recipesMade++;
    return this.recipes.length - 1;
  }

  renameRecipe(index: number, name: string): void {
    const r = this.recipes[index];
    if (r && name.trim()) r.name = name.trim().slice(0, 24);
  }

  /** Throws a recipe away; the last one stays. */
  deleteRecipe(index: number): boolean {
    if (this.recipes.length <= 1 || !this.recipes[index]) return false;
    this.recipes.splice(index, 1);
    if (this.brewing > index || this.brewing >= this.recipes.length) this.brewing = Math.max(0, this.brewing - 1);
    return true;
  }

  /** From now on the kid brews this recipe. Before the Recipe menu comes, the kid sticks to the first one. */
  brewRecipe(index: number): void {
    if (this.recipes[index] && this.objectives.isAvailable('recipe')) this.brewing = index;
  }

  /** The name of a saved recipe that is the same as `recipe`, if there is one. */
  nameOf(recipe: Recipe): string | null {
    return this.recipes.find((r) => r.recipe.lemons === recipe.lemons && r.recipe.sugar === recipe.sugar && r.recipe.water === recipe.water)?.name ?? null;
  }

  /** Moves the opening (`open`) or closing time by whole hours; the stand stays open at least an hour. */
  changeHours(which: 'open' | 'close', steps: number): void {
    if (which === 'open') this.openAt = clamp(this.openAt + steps * HOUR, WAKE, this.closeAt - HOUR);
    else this.closeAt = clamp(this.closeAt + steps * HOUR, this.openAt + HOUR, BEDTIME);
  }

  /** Changes the target stock of something. */
  changeGoal(item: Stored, delta: number): void {
    this.goal[item] = clamp(this.goal[item] + delta, 0, STOCK.maxGoal);
  }

  /**
   * Whether the kid should go shopping for `item`: once a trip is worth it (down to half the desired stock) or the
   * next jug is short of it. The trip buys up to the desired stock; a desired stock of 0 buys none.
   */
  wantsToBuy(item: Bought): boolean {
    const goal = this.goal[item];
    const n = this.owned(item);
    if (goal === 0 || n >= goal) return false;
    return n <= goal / 2 || n < this.jugNeeds[item];
  }

  /** All of `item` the business has: on the stand, in the crate and in the workers' hands. */
  owned(item: Item): number {
    return this.stand.stock[item] + (this.built.shed ? this.shed.stock[item] : 0) + this.carried(item);
  }

  /** All of `item` in the workers' hands. */
  private carried(item: Item): number {
    return this.workers.reduce((n, w) => n + w.carry[item], 0);
  }

  /** Until mum has had enough, her sugar is free for the taking. */
  get mumGivesSugar(): boolean {
    return !this.objectives.isAvailable('supplies');
  }

  /** Whether the player has started buying `item`: sugar once mum stops giving it, lemons once the player learned to. */
  buys(item: Bought): boolean {
    return item === 'sugar' ? !this.mumGivesSugar : this.built.lemonBuying;
  }

  /** Where `item` is bought now: the market while it has some; null if not, or if it is not bought yet. */
  shopFor(item: Bought): Shop | null {
    if (!this.buys(item)) return null;
    if (this.market && this.distance.market !== undefined && this.market[item] > 0) return 'market';
    return null;
  }

  priceOf(item: Bought): number {
    return MARKET.price[item];
  }

  /** What one of `item` costs to buy: the market price. Water is free. */
  unitPrice(item: Item): number {
    if (item === 'water') return 0;
    return this.priceOf(item);
  }

  /**
   * Estimated cost of one cup with `recipe`, per ingredient, in cents: as if everything were bought at today's prices.
   * Free lemons from the trees (and mum's sugar, while she gives it) make it cheaper in practice.
   */
  cupCost(recipe: Recipe = this.recipe): Stock {
    const cups = Math.max(1, cupsOf(recipe));
    const per = (item: Item): number => (recipe[item] * this.unitPrice(item)) / cups;
    return { lemons: per('lemons'), sugar: per('sugar'), water: per('water') };
  }

  canBuild(id: UpgradeId): boolean {
    return this.objectives.isAvailable(id) && !this.built[id] && this.money >= UPGRADES[id].cost;
  }

  build(id: UpgradeId): boolean {
    if (!this.canBuild(id)) return false;
    const { cost } = UPGRADES[id];
    this.money -= cost;
    this.today.building += cost;
    this.construct(id);
    return true;
  }

  /** Cheat for testing: builds `id` without paying, whatever the chapter. */
  buildFree(id: UpgradeId): void {
    if (!this.built[id]) this.construct(id);
  }

  /** Cheat for testing: goes straight to the start of `chapter` (0-based). */
  jumpToChapter(chapter: number): void {
    this.objectives.jumpTo(chapter, this);
  }

  private construct(id: UpgradeId): void {
    const { name } = UPGRADES[id];
    this.built[id] = true;
    this.blockBuilt(id);
    if (id === 'stand') this.stand.resize(STANDS.big.grid.w, STANDS.big.grid.h);
    if (id === 'shelf') this.output.resize(SHELF.big.w, SHELF.big.h);
    // Twice the room: every recipe doubles, so the same taste makes twice the cups.
    if (id === 'jug') for (const r of this.recipes) r.recipe = fitRecipe({ lemons: r.recipe.lemons * 2, sugar: r.recipe.sugar * 2, water: r.recipe.water * 2 }, JUGS.big.holds);
    if (id === 'tree') this.trees.push(this.newTree(this.town.home.tree2, this.spots.tree1, SAPLING_MINUTES));
    this.say(`New: ${name}`);
  }

  /** Nobody walks through what was built in the yard. */
  private blockBuilt(id: UpgradeId): void {
    if (id === 'shed') this.town.block(this.town.home.shed);
    if (id === 'tree') this.town.block(this.town.home.tree2);
  }

  // --- saved games ---

  /**
   * Everything that changes while playing, as plain data for JSON. What follows from the town and the seed
   * (the village's taste and name, where things are) is made again by the constructor.
   */
  save(): GameSave {
    const store = (s: Store): StoreSave => ({ w: s.w, h: s.h, items: s.items });
    const heard = this.heard;
    return {
      version: SAVE_VERSION,
      day: this.day,
      minutes: this.minutes,
      money: this.money,
      price: this.price,
      recipes: this.recipes,
      brewing: this.brewing,
      openAt: this.openAt,
      closeAt: this.closeAt,
      built: this.built,
      stand: store(this.stand),
      shed: store(this.shed),
      output: store(this.output),
      trees: this.trees,
      well: { water: this.well.water, timer: this.well.timer },
      market: this.market,
      goal: this.goal,
      today: this.today,
      history: this.history,
      totals: this.totals,
      objectives: this.objectives.save(),
      heard: { n: heard.n, sum: heard.sum, sumSq: heard.sumSq },
      workers: this.workers,
      candidates: this.candidates,
      villagers: this.villagers,
      queue: this.queue.map((v) => this.villagers.indexOf(v)),
      neighbour: this.neighbour.save(),
      spills: this.spills,
      rng: this.rng.saveState(),
      wasOpen: this.wasOpen,
    };
  }

  /** Continues a saved game, on a game just made for the same town and seed. `data` comes fresh from JSON: it is taken over, not copied. */
  load(data: GameSave): void {
    this.day = data.day;
    this.minutes = data.minutes;
    this.money = data.money;
    this.price = data.price;
    this.recipes.splice(0, this.recipes.length, ...data.recipes);
    this.brewing = data.brewing;
    this.openAt = data.openAt;
    this.closeAt = data.closeAt;
    Object.assign(this.built, data.built);
    for (const id of Object.keys(this.built) as UpgradeId[]) if (this.built[id]) this.blockBuilt(id);
    this.stand.load(data.stand.w, data.stand.h, data.stand.items);
    this.shed.load(data.shed.w, data.shed.h, data.shed.items);
    this.output.load(data.output.w, data.output.h, data.output.items);
    this.trees.splice(0, this.trees.length, ...data.trees);
    Object.assign(this.well, data.well);
    if (this.market && data.market) Object.assign(this.market, data.market);
    Object.assign(this.goal, data.goal);
    this.today = data.today;
    this.history.splice(0, this.history.length, ...data.history);
    Object.assign(this.totals, data.totals);
    this.objectives.load(data.objectives, cupsSoldEver(this));
    this.heard.n = data.heard.n;
    Object.assign(this.heard.sum, data.heard.sum);
    Object.assign(this.heard.sumSq, data.heard.sumSq);
    // Games saved before wages were hourly have no `onClock`, before stats no `stats`.
    this.workers.splice(0, this.workers.length, ...data.workers.map((w) => ({ ...w, onClock: w.onClock ?? 0, stats: w.stats ?? startingStats(), rises: w.rises ?? [] })));
    if (data.candidates) this.candidates = data.candidates;
    this.villagers.splice(0, this.villagers.length, ...data.villagers);
    this.queue.splice(0, this.queue.length, ...data.queue.map((i) => this.villagers[i]));
    this.neighbour.load(data.neighbour);
    this.spills.splice(0, this.spills.length, ...data.spills);
    this.rng.restoreState(data.rng);
    this.wasOpen = data.wasOpen;
  }

  /** Where the kid stands for a place, as a cell index (for the renderer: where things happen). */
  spot(place: Place): number {
    return this.spots[place];
  }

  // --- time ---

  /** Advances the game. `seconds` is real time, `speed` the time factor (0 = paused). */
  update(seconds: number, speed: number): void {
    if (speed <= 0) return;
    // While the girl next door is up, time goes at normal speed, faster settings and the fast night too: there is
    // something to see.
    let dt = seconds * (this.neighbour.up ? Math.min(speed, 1) : speed) * MINUTES_PER_SECOND;
    if (this.night && !this.neighbour.up) dt *= NIGHT_SPEED;
    const before = this.minutes;
    this.minutes += dt;
    if (before < BEDTIME && this.minutes >= BEDTIME) this.endWorkday();
    if (this.minutes >= DAY) {
      this.minutes -= DAY;
      this.newDay();
    }

    this.grow(dt);
    const open = this.open;
    if (this.wasOpen && !open) this.closeStand();
    this.wasOpen = open;

    for (const v of this.villagers) {
      this.updateVillager(v, dt);
      if (v.mood && (v.moodTime -= seconds) <= 0) v.mood = null;
    }
    for (const w of this.workers) this.updateWorker(w, dt);
    this.neighbour.update(dt, this.minutes, this.town, this.spots.stand, this.output);
    this.dryUp(dt);
    if (open) for (const w of this.employees) this.clockOn(w, dt);
    this.objectives.update(this);
  }

  /** Lemons ripen in daylight, the well fills up. */
  private grow(dt: number): void {
    const daylight = this.minutes >= SUN_UP && this.minutes < SUN_DOWN;
    for (const t of this.trees) {
      if (t.growing > 0) {
        t.growing = Math.max(0, t.growing - dt);
        if (t.growing === 0) this.say('The young lemon tree is bearing fruit');
        continue;
      }
      if (!daylight || t.ripe >= t.capacity) continue;
      t.timer += dt;
      if (t.timer >= LEMON_MINUTES) {
        t.timer -= LEMON_MINUTES;
        t.ripe++;
      }
    }
    const w = this.well;
    if (w.water < w.capacity) {
      w.timer += dt;
      if (w.timer >= w.refillMinutes) {
        w.timer -= w.refillMinutes;
        w.water++;
      }
    }
  }

  /** Thrown-down cups soak away. */
  private dryUp(dt: number): void {
    for (const s of this.spills) s.minutes -= dt;
    for (let k = this.spills.length - 1; k >= 0; k--) if (this.spills[k].minutes <= 0) this.spills.splice(k, 1);
  }

  private say(text: string): void {
    this.messages.push(text);
  }

  /** Bedtime: wages are paid and the books of the day are closed. */
  private endWorkday(): void {
    this.payWages();
    this.history.push(this.today);
    this.summary = this.today;
    this.today = newLedger(this.day + 1);
    // The girl next door comes with chapter 2, the one that brings recipes.
    this.neighbour.planNight(this.rng, this.objectives.isAvailable('recipe'));
  }

  /** Midnight: mum and the market restock, pocket money, stragglers are sent home. */
  private newDay(): void {
    this.day++;
    if (this.market) Object.assign(this.market, MARKET.stock);
    for (const w of this.workers) w.log = { walk: 0, work: 0, wait: 0 };
    this.candidates = this.rollCandidates();
    this.queue.length = 0;
    const rng = this.rng;
    for (const v of this.villagers) {
      v.state = 'home';
      v.doing = 'home';
      v.x = this.town.cellX(v.home) + 0.5;
      v.y = this.town.cellY(v.home) + 0.5;
      v.timer = rng.range(10, 150);
      v.mood = null;
      v.drinking = 0;
      v.thirst = rng.range(0.1, 0.5);
      v.money = Math.min(3000, v.money + rng.int(2, 7) * 100);
    }
  }

  /** An employee works `minutes` more while the stand is open: today's books count the wage as it is earned. */
  private clockOn(w: Worker, minutes: number): void {
    const before = this.wageToday(w);
    w.onClock += minutes;
    this.today.wages += this.wageToday(w) - before;
  }

  /** Employees are paid what they earned today (already in the books); one whose wage cannot be paid quits. */
  private payWages(): void {
    for (const w of this.employees) {
      const wage = this.wageToday(w);
      w.onClock = 0;
      const paid = this.money >= wage;
      if (paid) {
        this.money -= wage;
        continue;
      }
      this.today.wages -= wage;
      this.say(`${w.name} quits: there was no money for their wage`);
      this.putAway(w);
      this.workers.splice(this.workers.indexOf(w), 1);
    }
  }

  /** Whatever a worker still holds goes to the stand or the crate, as far as it fits. */
  private putAway(w: Worker): void {
    for (const item of ITEMS) {
      while (w.carry[item] > 0 && (this.stand.add(item) || (this.built.shed && this.shed.add(item)))) w.carry[item]--;
    }
  }

  // --- the workers ---

  /** What a worker is up to, for the label above their head. */
  activity(k: Worker): Activity {
    const step = k.steps[0];
    if (!step) return { text: '', progress: null };
    if (k.walking) {
      const to = PLACE_NAME[step.place];
      if (step.kind === 'drop') return { text: `Bringing ${carryText(k)} to ${to}`, progress: null };
      if (step.kind === 'sleep') return { text: 'Going home', progress: null };
      if (step.kind === 'rest') return { text: k === this.kid ? 'Going home' : 'Taking a break', progress: null };
      if (step.kind === 'buy') return { text: 'Off to the market', progress: null };
      if (step.kind === 'gather') return { text: `Off to ${to} for ${ITEM_NAME[step.item ?? 'lemons']}`, progress: null };
      return { text: `Going to ${to}`, progress: null };
    }
    const progress = k.workTotal > 0 ? Math.min(1, k.work / k.workTotal) : null;
    switch (step.kind) {
      case 'gather':
        return {
          text: step.place === 'tree0' || step.place === 'tree1' ? 'Picking lemons' : step.item === 'water' ? 'Drawing water' : step.place === 'shed' ? `Taking ${ITEM_NAME[step.item ?? 'lemons']}` : 'Getting sugar',
          progress,
        };
      case 'buy':
        return { text: 'Shopping', progress };
      case 'drop':
        return { text: 'Putting things away', progress };
      case 'brew':
        return { text: 'Making lemonade', progress };
      case 'serve':
        return { text: k.work === 0 ? 'Waiting for the customer' : 'Pouring a cup', progress };
      case 'sleep':
        return { text: 'Asleep', progress: null };
      case 'rest':
        return { text: k.exhausted ? 'Exhausted, resting' : k.note || (k === this.kid ? 'At home' : 'On a break'), progress: null };
      default:
        return { text: k.note || 'Waiting for customers', progress: null };
    }
  }

  /** What a worker is carrying, for the sprite in their hands. */
  carrying(k: Worker): 'crate' | 'bucket' | 'basket' | 'sack' | null {
    const c = k.carry;
    if (stockTotal(c) === 0) return null;
    if (k.crate) return 'crate';
    if (c.water > 0) return 'bucket';
    if (c.lemons > 0) return 'basket';
    return 'sack';
  }

  private canBrew(): boolean {
    const need = this.jugNeeds;
    return ITEMS.every((i) => this.stand.stock[i] >= need[i]) && this.output.spaceFor('cup') >= cupsOf(this.recipe);
  }

  /** How many of `item` a store should hold: as many full jugs as fit in its grid. */
  private target(store: Store, item: Item): number {
    const need = this.jugNeeds;
    let jugs = 1;
    const times = (n: number): Stock => ({ lemons: need.lemons * n, sugar: need.sugar * n, water: need.water * n });
    while (jugs < 50 && store.holds(times(jugs + 1))) jugs++;
    return need[item] * jugs;
  }

  /** How many more of `item` a store takes: the stand keeps to full jugs' worth, the crate takes anything. */
  private roomFor(store: Store, item: Item): number {
    const space = store.spaceFor(item);
    if (store === this.shed) return this.built.shed ? space : 0;
    return Math.max(0, Math.min(space, this.target(store, item) - store.stock[item]));
  }

  /** Where `item` could still go, stand and crate together. */
  private storageFor(item: Item): number {
    return this.roomFor(this.stand, item) + this.roomFor(this.shed, item);
  }

  /** How much of `item` a place can give right now. */
  private available(place: Place, item: Item): number {
    switch (place) {
      case 'shed':
        return this.built.shed ? this.shed.stock[item] : 0;
      case 'tree0':
      case 'tree1': {
        const t = this.trees[place === 'tree0' ? 0 : 1];
        return item === 'lemons' && t && t.growing === 0 ? t.ripe : 0;
      }
      case 'well':
        return item === 'water' ? this.well.water : 0;
      case 'home':
        return item === 'sugar' && this.mumGivesSugar ? Infinity : 0;
      default:
        return 0;
    }
  }

  /** The nearest place with some `item` for free (the crate counts when `crate` is set). */
  private bestSource(item: Item, crate: boolean): Place | null {
    const places: Place[] = ['shed', 'tree0', 'tree1', 'home', 'well'];
    let best: Place | null = null;
    let bestD = Infinity;
    for (const p of places) {
      if (p === 'shed' && !crate) continue;
      const d = this.distance[p];
      if (d === undefined || this.available(p, item) <= 0) continue;
      if (d < bestD) {
        bestD = d;
        best = p;
      }
    }
    return best;
  }

  /** Something that should be bought can be bought at `shop` now; `room` also asks that it can be stored. */
  private hasOrders(shop: Shop, room: boolean): boolean {
    return BOUGHT.some(
      (item) =>
        this.wantsToBuy(item) &&
        this.shopFor(item) === shop &&
        this.money >= this.priceOf(item) &&
        (!room || this.storageFor(item) - this.carried(item) > 0),
    );
  }

  /** Another worker is doing this kind of work (at `shop`) already: there is one jug, one counter, one shopping trip at a time. */
  private taken(w: Worker, kind: StepKind, shop?: Shop): boolean {
    return this.workers.some((o) => o !== w && o.steps[0]?.kind === kind && (shop === undefined || o.steps[0].shop === shop));
  }

  /** What the other workers are bringing of `item` to `to`: in their hands, or still to pick up on the way there. */
  private bringing(w: Worker, item: Item, to: 'stand' | 'shed'): number {
    let n = 0;
    for (const o of this.workers) {
      if (o === w || !o.steps.some((s) => s.kind === 'drop' && s.place === to)) continue;
      n += o.carry[item] + this.stillToPick(o, item);
    }
    return n;
  }

  /** What a worker on the way to gather `item` is still going to pick up. */
  private stillToPick(o: Worker, item: Item): number {
    const first = o.steps[0];
    return first?.kind === 'gather' && first.item === item ? Math.max(0, (first.want ?? 0) - o.carry[item]) : 0;
  }

  /** How much of `item` (or how many things in a crate from the shops) `w` can carry in one go: more the stronger they are. */
  carryLimit(w: Worker, item: Item | 'crate'): number {
    return Math.floor(CARRY[item] * skillFactor(w.stats.strength));
  }

  /** `w` fetches up to `want` of `item` from `from` and brings it to `to`. */
  private haul(w: Worker, item: Item, from: Place, want: number, to: 'stand' | 'shed'): Step[] {
    return [
      { kind: 'gather', place: from, item, want: Math.min(want, this.carryLimit(w, item)) },
      { kind: 'drop', place: to },
    ];
  }

  /** Decides what a worker does next, within the tasks the player gave them. */
  private plan(w: Worker): Step[] {
    w.note = '';
    if (this.minutes >= BEDTIME || this.minutes < WAKE) return [{ kind: 'sleep', place: 'home' }];
    if (w.exhausted) return [{ kind: 'rest', place: 'home' }];
    if (w.tasks.sell && this.open && this.cups > 0 && this.queue.length > 0 && !this.taken(w, 'serve')) return [{ kind: 'serve', place: 'stand' }];
    if (w.tasks.brew && this.cups < this.goal.cup && this.canBrew() && !this.taken(w, 'brew')) return [{ kind: 'brew', place: 'stand' }];

    // Hands full: put it away, at the stand if it is needed there, otherwise in the crate.
    if (stockTotal(w.carry) > 0) {
      if (ITEMS.some((i) => w.carry[i] > 0 && this.roomFor(this.stand, i) > 0)) return [{ kind: 'drop', place: 'stand' }];
      if (this.built.shed && ITEMS.some((i) => w.carry[i] > 0 && this.shed.spaceFor(i) > 0)) return [{ kind: 'drop', place: 'shed' }];
      w.note = 'Nowhere to put things';
    }

    if (w.tasks.supply) {
      const supply = this.planSupply(w);
      if (supply) return supply;
    } else if (stockTotal(this.missingForBatch()) > 0 && !w.note) {
      w.note = 'Waiting for ingredients';
    }
    if (this.open && w.tasks.sell) {
      if (!w.note && this.cups === 0) w.note = 'Sold out';
      if (!w.note && this.cups >= this.goal.cup) w.note = 'Enough cups ready';
      if (!w.note && this.output.spaceFor('cup') < cupsOf(this.recipe)) w.note = 'The cup shelf is full';
      return [{ kind: 'wait', place: 'stand' }];
    }
    return [{ kind: 'rest', place: 'home' }];
  }

  /** Fetching and buying ingredients: what the stand needs first, then shopping, then topping up the stand and the crate. */
  private planSupply(w: Worker): Step[] | null {
    const need = this.jugNeeds;
    const standShort = (i: Item): number => Math.min(this.target(this.stand, i) - this.stand.stock[i] - this.bringing(w, i, 'stand'), this.stand.spaceFor(i));
    // Not enough at the stand for the next jug: fetch it, from anywhere free.
    const urgent = ITEMS.filter((i) => need[i] > 0 && this.stand.stock[i] + this.bringing(w, i, 'stand') < need[i] && standShort(i) > 0);
    for (const item of urgent) {
      const from = this.bestSource(item, true);
      if (from) return this.haul(w, item, from, standShort(item), 'stand');
    }
    // Shopping for whatever should be bought, if there is room for it.
    if (!this.taken(w, 'buy', 'market')) {
      if (this.hasOrders('market', true)) return [{ kind: 'buy', place: 'market', shop: 'market' }];
      if (this.hasOrders('market', false)) w.note = 'No room for the shopping';
    }
    if (urgent.length > 0 && !w.note) w.note = this.jugFits ? `Out of ${ITEM_NAME[urgent[0]]}` : 'The jug does not fit on the stand';
    // Top up the stand, then fill the crate from the home plot, up to the targets.
    const othersPicking = (i: Item): number => this.workers.reduce((n, o) => n + (o === w ? 0 : this.stillToPick(o, i)), 0);
    const wanted = (i: Item): number => this.goal[i] - this.owned(i) - othersPicking(i);
    for (const item of ITEMS) {
      const short = Math.min(standShort(item), wanted(item));
      if (short <= 0) continue;
      // Fetching from the crate only moves things, so the target does not stop it.
      const from = this.bestSource(item, true);
      if (from) return this.haul(w, item, from, from === 'shed' ? standShort(item) : short, 'stand');
    }
    if (this.built.shed) {
      for (const item of ITEMS) {
        const short = Math.min(this.target(this.shed, item) - this.shed.stock[item] - this.bringing(w, item, 'shed'), this.shed.spaceFor(item), wanted(item));
        if (short <= 0) continue;
        const from = this.bestSource(item, false);
        if (from) return this.haul(w, item, from, short, 'shed');
      }
    }
    return null;
  }

  private replan(w: Worker): void {
    w.steps = this.plan(w);
    this.startStep(w);
  }

  /** Starts the first step: walk to its place. Everybody sleeps in their own house. */
  private startStep(w: Worker): void {
    const step = w.steps[0];
    const spot = step.kind === 'sleep' ? w.home : this.spots[step.place];
    w.inside = false;
    w.work = 0;
    w.workTotal = 0;
    const path = this.town.path(this.town.index({ x: Math.floor(w.x), y: Math.floor(w.y) }), spot);
    if (!path) {
      // Cut off (should not happen): just be there.
      w.x = this.town.cellX(spot) + 0.5;
      w.y = this.town.cellY(spot) + 0.5;
    }
    w.path = path ?? [];
    w.step = 0;
    w.walking = w.path.length > 0;
    if (!w.walking) this.beginWork(w);
  }

  /** Minutes the next piece of work at the current step takes (0 = open-ended). */
  private beginWork(w: Worker): void {
    const step = w.steps[0];
    w.work = 0;
    w.inside = step.kind === 'rest' || step.kind === 'sleep' || (step.place === 'home' && (step.kind === 'gather' || step.kind === 'buy'));
    switch (step.kind) {
      case 'gather':
        w.workTotal = step.place === 'shed' ? WORK.take : step.place === 'home' ? WORK.kitchen : step.item === 'water' ? WORK.draw : WORK.pick;
        break;
      case 'buy':
        w.workTotal = WORK.buy;
        break;
      case 'drop':
        w.workTotal = WORK.drop;
        break;
      case 'brew':
        w.workTotal = this.brewMinutes();
        break;
      case 'serve':
        w.workTotal = this.standSize.serveMinutes;
        break;
      default:
        w.workTotal = 0;
    }
  }

  private nextStep(w: Worker): void {
    w.steps.shift();
    if (w.steps.length === 0) this.replan(w);
    else this.startStep(w);
  }

  private updateWorker(w: Worker, dt: number): void {
    const step = w.steps[0];
    const pace = w.energy < ENERGY.tired ? ENERGY.tiredPace : 1;

    // Bedtime interrupts anything.
    if ((this.minutes >= BEDTIME || this.minutes < WAKE) && step.kind !== 'sleep') return this.replan(w);

    if (w.walking) {
      this.tire(w, dt * ENERGY.walk);
      w.log.walk += dt;
      const loaded = w.crate || stockTotal(w.carry) > 0;
      if (loaded) this.practise(w, 'strength', dt);
      this.practise(w, 'stamina', dt * SKILL.staminaShare);
      this.advance(w, dt * KID_SPEED * pace * this.keenness(w, step.kind));
      if (w.step >= w.path.length) {
        w.walking = false;
        this.beginWork(w);
      }
      return;
    }

    switch (step.kind) {
      case 'sleep':
        w.energy = 1;
        w.exhausted = false;
        if (this.minutes >= WAKE && this.minutes < BEDTIME) this.replan(w);
        return;
      case 'rest':
        w.energy = Math.min(1, w.energy + dt * ENERGY.rest);
        if (w.exhausted && w.energy >= ENERGY.recovered) w.exhausted = false;
        if (!w.exhausted) this.switchIfBetter(w);
        return;
      case 'wait':
        // Waiting at the stand is a short break.
        w.energy = Math.min(1, w.energy + dt * ENERGY.breather);
        w.log.wait += dt;
        this.switchIfBetter(w);
        return;
      case 'serve': {
        const v = this.queue[0];
        if (!this.open || !v || this.cups === 0) return this.replan(w);
        const slot = this.town.home.queue[0];
        // The customer still has to step up to the table.
        if (v.state !== 'queue' || Math.hypot(v.x - (slot.x + 0.5), v.y - (slot.y + 0.5)) > 0.2) return;
        break;
      }
      case 'brew':
        if (!this.canBrew()) return this.replan(w);
        break;
      case 'gather':
        if (this.available(step.place, step.item ?? 'lemons') <= 0) return this.finishGather(w);
        break;
      default:
    }

    this.tire(w, dt * ENERGY.work);
    w.log.work += dt;
    this.practise(w, 'stamina', dt * SKILL.staminaShare);
    if (step.kind === 'serve') this.practise(w, 'charisma', dt);
    const skilled = step.kind === 'brew' ? skillFactor(w.stats.craft) : 1;
    if (step.kind === 'brew') this.practise(w, 'craft', dt);
    w.work += dt * pace * skilled * this.keenness(w, step.kind);
    if (w.work < w.workTotal) return;
    w.work = 0;
    switch (step.kind) {
      case 'gather':
        // Picking goes lemon by lemon; the rest is one go.
        if (this.gather(w, step)) return;
        return this.finishGather(w);
      case 'buy':
        this.buy(w, step.shop ?? 'market');
        break;
      case 'drop':
        this.drop(w, step.place === 'shed' ? this.shed : this.stand);
        break;
      case 'brew':
        this.brew();
        break;
      case 'serve':
        this.sell(this.queue[0], w);
        break;
      default:
    }
    this.nextStep(w);
  }

  /** Done gathering: carry it off if there is something, otherwise think again. */
  private finishGather(w: Worker): void {
    if (stockTotal(w.carry) > 0) this.nextStep(w);
    else this.replan(w);
  }

  /** How fast `w` gets on with a step, walking there included: whether they like that work, and their trait. */
  private keenness(w: Worker, kind: StepKind): number {
    const task = TASK_OF[kind];
    const liking = task === null ? 1 : task === w.likes ? PREFERENCE.liked : task === w.dislikes ? PREFERENCE.disliked : 1;
    return liking * traitEffect(w.trait).pace;
  }

  /** Doing `minutes` of the work that belongs to `stat` makes one better at it. */
  private practise(w: Worker, stat: Stat, minutes: number): void {
    const before = w.stats[stat];
    if (before >= SKILL.max) return;
    const after = Math.min(SKILL.max, before + (minutes * traitEffect(w.trait).learns) / minutesToGrow(before));
    w.stats[stat] = after;
    if (Math.floor(after) <= Math.floor(before)) return;
    w.rises.unshift({ stat, level: Math.floor(after), day: this.day });
    w.rises.length = Math.min(w.rises.length, 4);
    this.say(`${w.name} got better at ${STAT_NAME[stat]}: level ${Math.floor(after)}`);
  }

  private tire(w: Worker, amount: number): void {
    w.energy = Math.max(0, w.energy - (amount * traitEffect(w.trait).tires) / skillFactor(w.stats.stamina));
    if (w.energy === 0 && !w.exhausted) {
      w.exhausted = true;
      this.say(`${w.name} is exhausted and goes ${w === this.kid ? 'home' : 'inside'} to rest`);
    }
  }

  /** While waiting or resting: start something better if there is anything. */
  private switchIfBetter(w: Worker): void {
    const current = w.steps[0];
    const next = this.plan(w);
    if (next[0].kind !== current.kind || next[0].place !== current.place) {
      w.steps = next;
      this.startStep(w);
    }
  }

  /** One unit of gathering; returns whether to go on gathering here. */
  private gather(w: Worker, step: Step): boolean {
    const item = step.item ?? 'lemons';
    const want = (step.want ?? 1) - w.carry[item];
    const n = Math.min(this.available(step.place, item), step.place === 'tree0' || step.place === 'tree1' ? 1 : want);
    if (n <= 0) return false;
    switch (step.place) {
      case 'tree0':
      case 'tree1':
        this.trees[step.place === 'tree0' ? 0 : 1].ripe -= n;
        break;
      case 'well':
        this.well.water -= n;
        break;
      case 'shed':
        for (let q = 0; q < n; q++) this.shed.remove(item);
        break;
      default:
    }
    w.carry[item] += n;
    this.totals.collected += n;
    w.crate = false;
    return (step.place === 'tree0' || step.place === 'tree1') && w.carry[item] < (step.want ?? 1) && this.available(step.place, item) > 0;
  }

  /** Restocks what should be bought, up to its desired stock: what the shop has, is affordable and fits in the crate and in storage. */
  private buy(w: Worker, shop: Shop): void {
    const wanted = BOUGHT.filter((item) => this.wantsToBuy(item) && this.shopFor(item) === shop);
    let room = this.carryLimit(w, 'crate') - stockTotal(w.carry);
    let spent = 0;
    for (let more = true; more && room > 0; ) {
      more = false;
      for (const item of wanted) {
        const price = this.priceOf(item);
        const left = this.market?.[item] ?? 0;
        if (room <= 0 || this.owned(item) >= this.goal[item] || left <= 0 || this.money < price || this.storageFor(item) - this.carried(item) <= 0) continue;
        this.money -= price;
        spent += price;
        if (this.market) this.market[item]--;
        w.carry[item]++;
        this.totals.collected++;
        this.totals.bought++;
        room--;
        more = true;
      }
    }
    this.today.supplies += spent;
    w.crate = true;
    if (spent === 0) this.say('The market could not sell anything');
  }

  private drop(w: Worker, store: Store): void {
    for (const item of ITEMS) {
      const n = Math.min(w.carry[item], this.roomFor(store, item));
      for (let q = 0; q < n; q++) {
        if (!store.add(item)) break;
        w.carry[item]--;
      }
    }
    if (stockTotal(w.carry) === 0) w.crate = false;
  }

  private brew(): void {
    const need = this.jugNeeds;
    for (const i of ITEMS) for (let q = 0; q < need[i]; q++) this.stand.remove(i);
    const recipe = { ...this.recipe };
    for (let q = 0; q < cupsOf(recipe); q++) this.output.add('cup', recipe);
    this.totals.brewed++;
  }

  // --- villagers ---

  private updateVillager(v: Villager, dt: number): void {
    const noon = this.minutes >= 12 * 60 && this.minutes < 16 * 60;
    v.thirst = Math.min(1, v.thirst + dt * THIRST.perMinute * v.thirstRate * (noon ? 1.5 : 1));
    if (v.drinking > 0) v.drinking = Math.max(0, v.drinking - dt);

    // A new part of their day: whoever is somewhere (not on their way) sets out for it.
    if (v.state === 'home' || v.state === 'inside' || v.state === 'idle') {
      const doing = doingAt(v, this.minutes);
      if (doing !== v.doing) {
        v.doing = doing;
        this.setOut(v);
        return;
      }
    }

    switch (v.state) {
      case 'home':
        // A glass of water from their own tap.
        if (v.thirst > 0.8) v.thirst = 0.15;
        // Free time is for going out now and then; otherwise, once home, they stay in.
        if (v.doing !== 'free') return;
        v.timer -= dt;
        if (v.timer <= 0) this.setOut(v);
        return;
      case 'inside':
      case 'idle':
        v.timer -= dt;
        if (v.timer <= 0) this.moveOn(v);
        return;
      case 'walk':
        this.advance(v, dt * VILLAGER_SPEED);
        if (v.step >= v.path.length) this.arrive(v);
        else if (v.goal !== 'queue') this.noticeStand(v);
        return;
      case 'queue': {
        const slot = this.town.home.queue[this.queue.indexOf(v)];
        this.stepTowards(v, slot.x + 0.5, slot.y + 0.5, dt * VILLAGER_SPEED);
        v.waited += dt;
        if (v.waited > PATIENCE) {
          this.think(v, 'angry');
          v.liking = Math.max(-1, v.liking - 0.3);
          this.today.angry++;
          this.leaveQueue(v);
        }
        return;
      }
    }
  }

  /** Sets out for what this part of their day is for. */
  private setOut(v: Villager): void {
    const { town, rng } = this;
    const market = this.spots.market;
    const square = town.plaza.length > 0 ? town.plaza : town.roads;
    v.decided = false;
    switch (v.doing) {
      case 'home':
        return this.walkTo(v, v.home, 'home');
      case 'work':
        return v.work >= 0 ? this.walkTo(v, v.work, 'work') : this.walkTo(v, v.home, 'home');
      case 'shopping':
        return market >= 0 ? this.walkTo(v, market, 'shop') : this.walkTo(v, v.home, 'home');
      case 'lunch':
        if (this.wantsADrink(v)) return this.walkTo(v, this.standLine(), 'stroll');
        if (market >= 0 && rng.next() < 0.5) return this.walkTo(v, market, 'stroll');
        return this.walkTo(v, square[rng.int(0, square.length)], 'stroll');
      case 'free': {
        if (this.wantsADrink(v)) return this.walkTo(v, this.standLine(), 'stroll');
        const r = rng.next();
        if (r < 0.35) return this.walkTo(v, square[rng.int(0, square.length)], 'stroll');
        if (r < 0.7) return this.walkTo(v, this.villagers[rng.int(0, this.villagers.length)].home, 'visit');
        return this.walkTo(v, town.roads[rng.int(0, town.roads.length)], 'stroll');
      }
    }
  }

  /** Done where they are (its timer ran out): on to what this part of their day asks next. */
  private moveOn(v: Villager): void {
    switch (v.doing) {
      case 'work':
        v.timer = 30;
        return;
      case 'lunch':
        return this.setOut(v);
      case 'free':
        return this.rng.next() < 0.45 ? this.walkTo(v, v.home, 'home') : this.setOut(v);
      case 'shopping':
      case 'home':
        return this.walkTo(v, v.home, 'home');
    }
  }

  /** Thirsty in their own time: everybody knows where the kid's stand is, and regulars go there gladly. */
  private wantsADrink(v: Villager): boolean {
    const keen = v.liking > 0.3 ? 0.6 : v.liking > -0.2 ? 0.3 : 0;
    return this.open && v.thirst > 0.45 && this.rng.next() < keen;
  }

  /** The end of the line at the stand: walking there brings them past it. */
  private standLine(): number {
    const queue = this.town.home.queue;
    return this.town.index(queue[queue.length - 1]);
  }

  private cellOf(v: Walker): number {
    return this.town.index({ x: Math.floor(v.x), y: Math.floor(v.y) });
  }

  private walkTo(v: Villager, cell: number, goal: Goal): void {
    const path = this.town.path(this.cellOf(v), cell);
    if (!path) {
      // Nowhere to go: stay in for a while.
      v.state = 'home';
      v.x = this.town.cellX(v.home) + 0.5;
      v.y = this.town.cellY(v.home) + 0.5;
      v.timer = 30;
      return;
    }
    v.path = path;
    v.step = 0;
    v.goal = goal;
    v.state = 'walk';
  }

  private arrive(v: Villager): void {
    const rng = this.rng;
    switch (v.goal) {
      case 'home':
        v.state = 'home';
        v.timer = rng.range(40, 160);
        return;
      case 'visit':
        v.state = 'inside';
        v.timer = rng.range(15, 60);
        return;
      case 'stroll':
        v.state = 'idle';
        v.timer = v.doing === 'lunch' ? rng.range(15, 35) : rng.range(4, 25);
        return;
      case 'work':
        v.state = v.worksOutside ? 'idle' : 'inside';
        v.timer = 30;
        return;
      case 'shop':
        v.state = 'idle';
        v.timer = rng.range(5, 15);
        return;
      case 'queue':
        v.state = 'queue';
    }
  }

  /** Moves up to `distance` cells towards a point; returns what is left when it got there. */
  private stepTowards(v: Walker, x: number, y: number, distance: number): number {
    const dx = x - v.x;
    const dy = y - v.y;
    const d = Math.hypot(dx, dy);
    if (d <= distance) {
      v.x = x;
      v.y = y;
      v.stride += d;
      return distance - d;
    }
    v.x += (dx / d) * distance;
    v.y += (dy / d) * distance;
    v.stride += distance;
    return 0;
  }

  private advance(v: Walker, distance: number): void {
    const town = this.town;
    while (distance > 0 && v.step < v.path.length) {
      const c = v.path[v.step];
      distance = this.stepTowards(v, town.cellX(c) + 0.5, town.cellY(c) + 0.5, distance);
      if (distance > 0) v.step++;
    }
  }

  // --- the stand ---

  /** What a cup is worth to a villager right now, in cents. */
  worth(v: Villager): number {
    return (20 + 100 * v.thirst) * v.generosity * Math.max(0.1, 1 + 0.6 * v.liking);
  }

  /** A passer-by who comes within sight of the stand makes up their mind once. */
  private noticeStand(v: Villager): void {
    const front = this.town.home.queue[0];
    const sight = this.standSize.sight;
    const d = Math.hypot(v.x - (front.x + 0.5), v.y - (front.y + 0.5));
    if (d > sight + 3) v.decided = false;
    if (d > sight || v.decided || !this.open) return;
    v.decided = true;

    if (v.thirst < 0.3 || v.drinking > 0) return;
    if (this.cups <= this.queue.length) {
      // Nothing (left) to drink.
      this.think(v, 'thirsty');
      this.today.missed++;
      v.liking = Math.max(-1, v.liking - 0.05);
      return;
    }
    const worth = this.worth(v);
    if (this.price > worth || this.price > v.money) {
      this.today.pricey++;
      if (this.price > worth * 2) {
        this.think(v, 'angry');
        v.liking = Math.max(-1, v.liking - 0.1);
      } else {
        this.think(v, 'pricey');
      }
      return;
    }
    if (this.queue.length >= this.town.home.queue.length) {
      this.think(v, 'wait');
      return;
    }
    v.resumeGoal = v.goal;
    v.resumeCell = v.path[v.path.length - 1];
    v.waited = 0;
    this.queue.push(v);
    this.walkTo(v, this.town.index(this.town.home.queue[this.queue.length - 1]), 'queue');
    if (v.state !== 'walk') this.queue.pop();
  }

  private leaveQueue(v: Villager): void {
    const i = this.queue.indexOf(v);
    if (i >= 0) this.queue.splice(i, 1);
    this.walkTo(v, v.resumeCell, v.resumeGoal);
  }

  /** The stand closes: whoever is still in line goes on their way. */
  private closeStand(): void {
    for (const v of this.queue.slice()) this.leaveQueue(v);
  }

  /** The batch being made: its cups, how far along it is (0..1) and the game minutes left; null when nobody is brewing. */
  get batch(): { cups: number; progress: number; minutesLeft: number } | null {
    const k = this.workerAt('brew');
    if (!k || k.workTotal <= 0) return null;
    return { cups: cupsOf(this.recipe), progress: Math.min(1, k.work / k.workTotal), minutesLeft: Math.max(0, k.workTotal - k.work) };
  }

  /** The worker doing this kind of work at its place right now (not on the way there), if anyone. */
  workerAt(kind: StepKind): Worker | null {
    return this.workers.find((w) => !w.walking && w.steps[0]?.kind === kind) ?? null;
  }

  /** What the stand is still short of for the next batch. */
  missingForBatch(): Stock {
    const need = this.jugNeeds;
    const out = emptyStock();
    for (const i of ITEMS) out[i] = Math.max(0, need[i] - this.stand.stock[i]);
    return out;
  }

  /** The cups on the stand, each with the recipe it was made with. */
  get cupsOnStand(): Placed[] {
    return this.output.items.filter((p) => p.item === 'cup');
  }

  /** The cup on the stand that suits `v` best: the kid asks how they like it. */
  private bestCup(v: Villager): Placed | null {
    let best: Placed | null = null;
    let bestMatch = -1;
    for (const p of this.cupsOnStand) {
      const m = match(tasteOf(p.recipe ?? this.recipe), v.taste);
      if (m > bestMatch) {
        bestMatch = m;
        best = p;
      }
    }
    return best;
  }

  /** `seller` hands the first in line a cup. */
  private sell(v: Villager, seller: Worker): void {
    const worth = this.worth(v);
    const cup = this.bestCup(v);
    if (!cup) return;
    this.output.take(cup);
    this.money += this.price;
    v.money -= this.price;
    v.thirst = 0;
    v.drinking = DRINK_MINUTES;
    v.bought++;
    this.today.sold++;
    this.today.revenue += this.price;
    if (cup.salty) return this.spitOut(v);

    // How it tasted, and whether it felt like a good deal.
    const taste = tasteOf(cup.recipe ?? this.recipe);
    const m = match(taste, v.taste);
    // Until the player can change the recipe (chapter 2), its taste does not count: nobody says what they think of
    // it, nobody tips for it and nobody minds it.
    const feedback = this.objectives.isAvailable('recipe');
    if (feedback) {
      v.lastMatch = m;
      this.today.liked += m;
      const wrong = complaint(taste, v.taste);
      if (wrong) this.today.complaints[wrong]++;
      v.lastRemark = remarkOn(taste, v.taste);
      this.today.remarks[v.lastRemark]++;
      this.heard.hear(v.taste);
    }
    // A cup to their taste earns a tip, from those who can spare it.
    const charm = skillFactor(seller.stats.charisma);
    const tip = feedback ? Math.min(v.money, Math.round((this.price * tipShare(m) * v.generosity * charm) / 5) * 5) : 0;
    if (tip > 0) {
      v.money -= tip;
      this.money += tip;
      this.today.tips += tip;
      this.totals.tipped++;
    }
    let score = !feedback ? 0.3 : m > 0.8 ? 1 : m > 0.5 ? 0.3 : -0.8;
    if (this.price < worth * 0.6) score += 0.3;
    score += SKILL.liking * (charm - 1) + traitEffect(seller.trait).cheer;
    this.think(v, score > 0.8 ? 'love' : score > 0 ? 'happy' : 'yuck');
    v.liking = clamp(v.liking + score * 0.3, -1, 1);
    this.leaveQueue(v);
  }

  /** A salted cup: one sip, bleh, and the cup goes on the ground. Next door, someone giggles. */
  private spitOut(v: Villager): void {
    v.drinking = 0;
    this.think(v, 'bleh');
    v.liking = Math.max(-1, v.liking - NEIGHBOUR.dislike);
    this.spills.push({ x: v.x + v.offX, y: v.y, minutes: NEIGHBOUR.spillMinutes });
    this.neighbour.laugh();
    if (this.saltNoticedOn !== this.day) {
      this.saltNoticedOn = this.day;
      this.say('Bleh! Someone put salt in the lemonade... and who left those little footprints by the stand?');
    }
    this.leaveQueue(v);
  }

  private think(v: Villager, mood: Mood): void {
    v.mood = mood;
    v.moodTime = MOOD_SECONDS;
  }
}
