import { Rng, clamp } from '@engine';
import type { Cell } from '../world/local/village';
import {
  BEDTIME, CARRY, CLOSE_AT, DRINK_MINUTES, ENERGY, EVENING, JUGS, KID_SPEED, LEMON_MINUTES, MARKET, MAX_PRICE,
  MAX_VILLAGERS, MINUTES_PER_SECOND, MUM, NIGHT_FROM, NIGHT_SPEED, NIGHT_UNTIL, OPEN_AT, PATIENCE, PRICE_STEP, SAPLING_MINUTES,
  RECIPE, SHED_GRID, SHELF, STOCK, SQUARE_WELL, STANDS, SUN_DOWN, SUN_UP, TREE_CAPACITY, UPGRADES, type UpgradeId, VILLAGER_SPEED, WAKE, WORK, YARD_WELL,
} from './balance';
import { type Flavour, type Recipe, type SavedRecipe, type Taste, TasteNotes, complaint, cupsOf, fitRecipe, match, personalTaste, tasteOf, tipShare, villageTaste } from './Recipe';
import { ITEMS, type Item, type Placed, type Stock, Store, type Stored, emptyStock, stockTotal } from './Storage';
import type { Town } from './Town';

const HOUR = 60;
const DAY = 24 * HOUR;
/** Real seconds a thought bubble stays. */
const MOOD_SECONDS = 2.5;

export { ITEMS, type Item, type Stock, Store, stockTotal } from './Storage';

/** What can be bought. */
export type Bought = 'lemons' | 'sugar';
export const BOUGHT: readonly Bought[] = ['lemons', 'sugar'];

/** How the kid buys something: on their own (`auto`) once stock is at or below `below`, up to the target, never dearer than `maxPrice`. */
export interface BuyRule {
  auto: boolean;
  below: number;
  /** Cents. */
  maxPrice: number;
}
const defaultRules = (): Record<Bought, BuyRule> => ({ lemons: { ...STOCK.rule.lemons }, sugar: { ...STOCK.rule.sugar } });

/** How full the stock of something is: at its target, below it, or (too) low. */
export type StockLevel = 'ok' | 'refill' | 'low';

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
export type Place = 'home' | 'stand' | 'shed' | 'tree0' | 'tree1' | 'yardWell' | 'squareWell' | 'market';
export type Shop = 'market' | 'mum';

export type Mood = 'love' | 'happy' | 'yuck' | 'angry' | 'pricey' | 'thirsty' | 'wait';
type Goal = 'home' | 'visit' | 'stroll' | 'queue';

export interface Villager {
  name: string;
  /** Which sprite. */
  look: number;
  /** Cell in front of their own front door. */
  home: number;
  /** Position in cells. */
  x: number;
  y: number;
  /** Small fixed offset, so people on the same road do not walk in one line. */
  offX: number;
  offY: number;
  /** `home` and `inside` (visiting someone) are out of sight. */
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
}
const newLedger = (day: number): Ledger => ({
  day, sold: 0, revenue: 0, supplies: 0, building: 0, missed: 0, pricey: 0, angry: 0, tips: 0, liked: 0, complaints: { sour: 0, sweet: 0, light: 0 },
});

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

export interface Kid {
  name: string;
  /** Position in cells. */
  x: number;
  y: number;
  /** Cells walked: drives the walk cycle. */
  stride: number;
  /** What is in the kid's hands. */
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
  /** Why the kid is waiting, when there is a reason worth telling. */
  note: string;
}

/** What the kid is doing, for the label above their head. `progress` is 0..1, or null for open-ended. */
export interface Activity {
  text: string;
  progress: number | null;
}

const ITEM_NAME: Record<Item, string> = { lemons: 'lemons', sugar: 'sugar', water: 'water' };
const PLACE_NAME: Record<Place, string> = {
  home: 'the house',
  stand: 'the stand',
  shed: 'the crate',
  tree0: 'the lemon tree',
  tree1: 'the young lemon tree',
  yardWell: 'the yard well',
  squareWell: 'the village well',
  market: 'the market',
};
const NAMES = [
  'Ada', 'Bram', 'Cleo', 'Dirk', 'Elif', 'Finn', 'Greta', 'Hugo', 'Ines', 'Jasper', 'Kai', 'Lotte', 'Milo', 'Noor', 'Otto', 'Pien',
  'Quinn', 'Rosa', 'Sem', 'Tess', 'Ulla', 'Vince', 'Wim', 'Xena', 'Yara', 'Zep', 'Mr. Bakker', 'Mrs. Visser',
];

const NAME_START = ['Lemon', 'Sun', 'Honey', 'Mill', 'Brook', 'Oak', 'Clover', 'Amber', 'Willow', 'Hazel', 'Harbour', 'Bramble'];
const NAME_END = ['field', 'ford', 'haven', 'wick', 'stead', 'dale', 'by', 'ton', 'well', 'mere'];
function villageName(rng: Rng): string {
  return NAME_START[rng.int(0, NAME_START.length)] + NAME_END[rng.int(0, NAME_END.length)];
}

/**
 * The lemonade game: a kid, lemon trees, wells, mum's kitchen, the market, a stand and a village of thirsty people.
 * Everybody acts on their own; the player runs the business (recipe, price, hours, shopping list, building).
 * Pure simulation; knows nothing about rendering or input devices.
 */
export class Lemonade {
  readonly town: Town;
  readonly villagers: Villager[] = [];
  /** Customers in line, first in line first. */
  readonly queue: Villager[] = [];
  readonly kid: Kid;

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
  readonly built: Record<UpgradeId, boolean> = { stand: false, shelf: false, jug: false, shed: false, tree: false };

  readonly stand = new Store(STANDS.small.grid.w, STANDS.small.grid.h);
  readonly shed = new Store(SHED_GRID.w, SHED_GRID.h);
  /** Poured cups, waiting for customers. */
  readonly output = new Store(SHELF.small.w, SHELF.small.h);
  readonly trees: LemonTree[] = [];
  readonly yardWell: Well;
  readonly squareWell: Well | null;
  /** What the market stall has left today; null if the village has no market. */
  readonly market: Record<'lemons' | 'sugar', number> | null;
  /** Mum's free sugar left today, and what she still sells. */
  mumFree = MUM.free;
  mumForSale = MUM.forSale;
  /** How much of everything to keep: the kid gathers and buys up to it, and brews until this many cups are ready. */
  readonly goal: Record<Stored, number> = { ...STOCK.goal };
  readonly rules: Record<Bought, BuyRule> = defaultRules();
  /** "Buy now": bought on the next trip up to the target, whatever the rules say. */
  readonly orders = new Set<Bought>();

  today: Ledger = newLedger(1);
  /** Past days, oldest first. */
  readonly history: Ledger[] = [];
  /** Set when a working day ends; the UI shows it and clears it. */
  summary: Ledger | null = null;
  /** Things to tell the player; the UI takes them out. */
  readonly messages: string[] = [];
  /** Minutes the kid's work has been brewing / serving this day, for the people window. */
  readonly workLog = { walk: 0, work: 0, wait: 0 };

  private readonly rng: Rng;
  private wasOpen = false;
  /** Cells where the kid stands to do things. */
  private readonly spots: Record<Place, number>;
  /** Walking distance (cells) from the stand to each place. */
  private readonly distance: Partial<Record<Place, number>> = {};

  constructor(town: Town, seed: string) {
    this.town = town;
    this.rng = new Rng(seed).fork('lemonade');
    this.villageTaste = villageTaste(this.rng.fork('taste'));
    this.villageName = villageName(this.rng.fork('name'));
    const { home, layout } = town;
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
      yardWell: near(home.well),
      squareWell: layout.well ? near(layout.well) : -1,
      market: layout.market ? near(layout.market) : -1,
    };
    this.trees.push(this.newTree(home.tree, this.spots.tree0, 0));
    this.trees[0].ripe = TREE_CAPACITY;
    this.yardWell = { cell: home.well, spot: this.spots.yardWell, water: YARD_WELL.capacity, capacity: YARD_WELL.capacity, refillMinutes: YARD_WELL.refillMinutes, timer: 0 };
    this.squareWell = layout.well
      ? { cell: layout.well, spot: this.spots.squareWell, water: SQUARE_WELL.capacity, capacity: SQUARE_WELL.capacity, refillMinutes: SQUARE_WELL.refillMinutes, timer: 0 }
      : null;
    this.market = layout.market ? { ...MARKET.stock } : null;
    for (const place of Object.keys(this.spots) as Place[]) {
      const spot = this.spots[place];
      if (spot < 0) continue;
      const path = place === 'stand' ? [] : town.path(this.spots.stand, spot);
      if (path) this.distance[place] = path.length;
    }

    this.kid = {
      name: 'Sam',
      x: home.door.x + 0.5,
      y: home.door.y + 0.5,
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

    const rng = this.rng;
    const doors = layout.doors.map((d) => town.index(d)).filter((d) => town.walkable(town.cellX(d), town.cellY(d)));
    const count = Math.min(MAX_VILLAGERS, doors.length * 2);
    for (let i = 0; i < count; i++) {
      const door = doors[i % doors.length];
      this.villagers.push({
        name: NAMES[i % NAMES.length],
        look: rng.int(0, 8),
        home: door,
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
  }

  private newTree(cell: Cell, spot: number, growing: number): LemonTree {
    return { cell, spot, ripe: 0, capacity: TREE_CAPACITY, timer: 0, growing };
  }

  // --- what the player decides ---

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

  /** Changes a saved recipe. The cups already poured keep the recipe they were made with. */
  saveRecipe(index: number, recipe: Recipe): void {
    const r = this.recipes[index];
    if (r) r.recipe = fitRecipe(recipe, this.jug.holds);
  }

  /** Keeps a new recipe; returns where it is in the list, or -1 if the list is full. */
  addRecipe(name: string, recipe: Recipe): number {
    if (this.recipes.length >= RECIPE.maxSaved) return -1;
    this.recipes.push({ name: name.trim() || 'Lemonade', recipe: fitRecipe(recipe, this.jug.holds) });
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

  /** From now on the kid brews this recipe. */
  brewRecipe(index: number): void {
    if (this.recipes[index]) this.brewing = index;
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
    if (item !== 'cup' && item !== 'water') this.rules[item].below = Math.min(this.rules[item].below, this.goal[item]);
  }

  /** Changes how something is bought. */
  setRule(item: Bought, change: Partial<BuyRule>): void {
    const r = { ...this.rules[item], ...change };
    r.below = clamp(r.below, 0, this.goal[item]);
    r.maxPrice = clamp(r.maxPrice, STOCK.priceStep, STOCK.maxPrice);
    this.rules[item] = r;
  }

  /** Back to the targets and rules the game starts with. */
  resetStock(): void {
    Object.assign(this.goal, STOCK.goal);
    Object.assign(this.rules, defaultRules());
    this.orders.clear();
  }

  /** How much of `item` there is: ingredients the business owns, or cups ready on the stand. */
  stocked(item: Stored): number {
    return item === 'cup' ? this.cups : this.owned(item);
  }

  /** How full the stock of `item` is compared with its target. */
  level(item: Stored): StockLevel {
    const n = this.stocked(item);
    if (n >= this.goal[item]) return 'ok';
    const low = item === 'lemons' || item === 'sugar' ? (this.rules[item].auto ? this.rules[item].below : 0) : 0;
    return n <= Math.max(low, Math.floor(this.goal[item] / 3)) ? 'low' : 'refill';
  }

  /** The kid should buy `item` now: an order, or the rule says so. */
  wantsToBuy(item: Bought): boolean {
    const n = this.owned(item);
    if (n >= this.goal[item]) return false;
    return this.orders.has(item) || (this.rules[item].auto && n <= this.rules[item].below);
  }

  /** Whether `item` may be bought at `shop`: not dearer than the rule allows (an order buys anyway). */
  mayBuyAt(shop: Shop, item: Bought): boolean {
    return this.orders.has(item) || this.priceOf(shop, item) <= this.rules[item].maxPrice;
  }

  /** "Buy now": everything below its target that a shop sells goes on the next shopping trip. Returns how many things. */
  buyNow(): number {
    for (const item of BOUGHT) if (this.owned(item) < this.goal[item] && this.shopFor(item)) this.orders.add(item);
    return this.orders.size;
  }

  /** What "buy now" would buy. */
  get buyable(): Bought[] {
    return BOUGHT.filter((item) => this.owned(item) < this.goal[item] && this.shopFor(item) !== null);
  }

  /** All of `item` the business has: on the stand, in the crate and in the kid's hands. */
  owned(item: Item): number {
    return this.stand.stock[item] + (this.built.shed ? this.shed.stock[item] : 0) + this.kid.carry[item];
  }

  /** Where `item` is bought now: the market while it has some, otherwise mum (sugar only); null if nowhere. */
  shopFor(item: Bought): Shop | null {
    if (this.market && this.distance.market !== undefined && this.market[item] > 0) return 'market';
    if (item === 'sugar' && this.mumForSale > 0) return 'mum';
    return null;
  }

  priceOf(shop: Shop, item: 'lemons' | 'sugar'): number {
    return shop === 'mum' ? MUM.price : MARKET.price[item];
  }

  /** What one of `item` costs to buy now: where it is sold today, otherwise the usual market price. Water is free. */
  unitPrice(item: Item): number {
    if (item === 'water') return 0;
    const shop = this.shopFor(item);
    return shop ? this.priceOf(shop, item) : MARKET.price[item];
  }

  /**
   * Estimated cost of one cup with `recipe`, per ingredient, in cents: as if everything were bought at today's prices.
   * Free lemons from the trees and mum's free sugar make it cheaper in practice.
   */
  cupCost(recipe: Recipe = this.recipe): Stock {
    const cups = Math.max(1, cupsOf(recipe));
    const per = (item: Item): number => (recipe[item] * this.unitPrice(item)) / cups;
    return { lemons: per('lemons'), sugar: per('sugar'), water: per('water') };
  }

  canBuild(id: UpgradeId): boolean {
    return !this.built[id] && this.money >= UPGRADES[id].cost;
  }

  build(id: UpgradeId): boolean {
    if (!this.canBuild(id)) return false;
    const { cost, name } = UPGRADES[id];
    this.money -= cost;
    this.today.building += cost;
    this.built[id] = true;
    const home = this.town.home;
    if (id === 'stand') this.stand.resize(STANDS.big.grid.w, STANDS.big.grid.h);
    if (id === 'shelf') this.output.resize(SHELF.big.w, SHELF.big.h);
    if (id === 'shed') this.town.block(home.shed);
    if (id === 'tree') {
      this.town.block(home.tree2);
      this.trees.push(this.newTree(home.tree2, this.spots.tree1, SAPLING_MINUTES));
    }
    this.say(`Built: ${name}`);
    return true;
  }

  /** Where the kid stands for a place, as a cell index (for the renderer: where things happen). */
  spot(place: Place): number {
    return this.spots[place];
  }

  /** Walking distance from the stand, in cells, or undefined if it cannot be reached. */
  distanceTo(place: Place): number | undefined {
    return this.distance[place];
  }

  // --- time ---

  /** Advances the game. `seconds` is real time, `speed` the time factor (0 = paused). */
  update(seconds: number, speed: number): void {
    if (speed <= 0) return;
    let dt = seconds * speed * MINUTES_PER_SECOND;
    if (this.night) dt *= NIGHT_SPEED;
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
    this.updateKid(dt);
  }

  /** Lemons ripen in daylight, wells fill up. */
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
    for (const w of [this.yardWell, this.squareWell]) {
      if (!w || w.water >= w.capacity) continue;
      w.timer += dt;
      if (w.timer >= w.refillMinutes) {
        w.timer -= w.refillMinutes;
        w.water++;
      }
    }
  }

  private say(text: string): void {
    this.messages.push(text);
  }

  /** Bedtime: the books of the day are closed. */
  private endWorkday(): void {
    this.history.push(this.today);
    this.summary = this.today;
    this.today = newLedger(this.day + 1);
  }

  /** Midnight: mum and the market restock, pocket money, stragglers are sent home. */
  private newDay(): void {
    this.day++;
    this.mumFree = MUM.free;
    this.mumForSale = MUM.forSale;
    if (this.market) Object.assign(this.market, MARKET.stock);
    this.workLog.walk = this.workLog.work = this.workLog.wait = 0;
    this.queue.length = 0;
    const rng = this.rng;
    for (const v of this.villagers) {
      v.state = 'home';
      v.x = this.town.cellX(v.home) + 0.5;
      v.y = this.town.cellY(v.home) + 0.5;
      v.timer = rng.range(10, 150);
      v.mood = null;
      v.drinking = 0;
      v.thirst = rng.range(0.1, 0.5);
      v.money = Math.min(3000, v.money + rng.int(2, 7) * 100);
    }
  }

  // --- the kid ---

  /** What the kid is up to, for the label above their head. */
  activity(): Activity {
    const k = this.kid;
    const step = k.steps[0];
    if (!step) return { text: '', progress: null };
    if (k.walking) {
      const to = PLACE_NAME[step.place];
      if (step.kind === 'drop') return { text: `Bringing ${this.carryText()} to ${to}`, progress: null };
      if (step.kind === 'sleep' || step.kind === 'rest') return { text: 'Going home', progress: null };
      if (step.kind === 'buy') return { text: `Off to ${step.shop === 'mum' ? 'mum' : 'the market'}`, progress: null };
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
        return { text: step.shop === 'mum' ? 'Buying sugar from mum' : 'Shopping', progress };
      case 'drop':
        return { text: 'Putting things away', progress };
      case 'brew':
        return { text: 'Making lemonade', progress };
      case 'serve':
        return { text: k.work === 0 ? 'Waiting for the customer' : 'Pouring a cup', progress };
      case 'sleep':
        return { text: 'Asleep', progress: null };
      case 'rest':
        return { text: k.exhausted ? 'Exhausted, resting' : k.note || 'At home', progress: null };
      default:
        return { text: k.note || 'Waiting for customers', progress: null };
    }
  }

  private carryText(): string {
    const parts = ITEMS.filter((i) => this.kid.carry[i] > 0).map((i) => `${this.kid.carry[i]} ${ITEM_NAME[i]}`);
    return parts.join(' and ') || 'nothing';
  }

  /** What the kid is carrying, for the sprite in their hands. */
  carrying(): 'crate' | 'bucket' | 'basket' | 'sack' | null {
    const c = this.kid.carry;
    if (stockTotal(c) === 0) return null;
    if (this.kid.crate) return 'crate';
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
      case 'yardWell':
        return item === 'water' ? this.yardWell.water : 0;
      case 'squareWell':
        return item === 'water' && this.squareWell ? this.squareWell.water : 0;
      case 'home':
        return item === 'sugar' ? this.mumFree : 0;
      default:
        return 0;
    }
  }

  /** The nearest place with some `item` for free (the crate counts when `crate` is set); `nearOnly` keeps to the home plot. */
  private bestSource(item: Item, crate: boolean, nearOnly: boolean): Place | null {
    const places: Place[] = ['shed', 'tree0', 'tree1', 'yardWell', 'home', 'squareWell'];
    let best: Place | null = null;
    let bestD = Infinity;
    for (const p of places) {
      if (p === 'shed' && !crate) continue;
      if (nearOnly && p === 'squareWell') continue;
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
        this.mayBuyAt(shop, item) &&
        this.money >= this.priceOf(shop, item) &&
        (!room || this.storageFor(item) - this.kid.carry[item] > 0),
    );
  }

  /** Fetch up to `want` of `item` from `from` and bring it to `to`. */
  private haul(item: Item, from: Place, want: number, to: 'stand' | 'shed'): Step[] {
    return [
      { kind: 'gather', place: from, item, want: Math.min(want, CARRY[item]) },
      { kind: 'drop', place: to },
    ];
  }

  /** Decides what to do next. */
  private plan(): Step[] {
    const k = this.kid;
    k.note = '';
    if (this.minutes >= BEDTIME || this.minutes < WAKE) return [{ kind: 'sleep', place: 'home' }];
    if (k.exhausted) return [{ kind: 'rest', place: 'home' }];
    if (this.open && this.cups > 0 && this.queue.length > 0) return [{ kind: 'serve', place: 'stand' }];
    if (this.cups < this.goal.cup && this.canBrew()) return [{ kind: 'brew', place: 'stand' }];

    // Hands full: put it away, at the stand if it is needed there, otherwise in the crate.
    if (stockTotal(k.carry) > 0) {
      if (ITEMS.some((i) => k.carry[i] > 0 && this.roomFor(this.stand, i) > 0)) return [{ kind: 'drop', place: 'stand' }];
      if (this.built.shed && ITEMS.some((i) => k.carry[i] > 0 && this.shed.spaceFor(i) > 0)) return [{ kind: 'drop', place: 'shed' }];
      k.note = 'Nowhere to put things';
    }

    const need = this.jugNeeds;
    const standShort = (i: Item): number => Math.min(this.target(this.stand, i) - this.stand.stock[i], this.stand.spaceFor(i));
    // Not enough at the stand for the next jug: fetch it, from anywhere free.
    const urgent = ITEMS.filter((i) => need[i] > 0 && this.stand.stock[i] < need[i] && standShort(i) > 0);
    for (const item of urgent) {
      const from = this.bestSource(item, true, false);
      if (from) return this.haul(item, from, standShort(item), 'stand');
    }
    // Shopping for whatever should be bought, if there is room for it.
    for (const shop of ['mum', 'market'] as const) {
      if (this.hasOrders(shop, true)) return [{ kind: 'buy', place: shop === 'mum' ? 'home' : 'market', shop }];
      if (this.hasOrders(shop, false)) k.note = 'No room for the shopping';
    }
    if (urgent.length > 0 && !k.note) k.note = this.jugFits ? `Out of ${ITEM_NAME[urgent[0]]}` : 'The jug does not fit on the stand';
    // Top up the stand, then fill the crate from the home plot, up to the targets.
    const wanted = (i: Item): number => this.goal[i] - this.owned(i);
    for (const item of ITEMS) {
      const short = Math.min(standShort(item), wanted(item));
      if (short <= 0) continue;
      // Fetching from the crate only moves things, so the target does not stop it.
      const from = this.bestSource(item, true, true);
      if (from) return this.haul(item, from, from === 'shed' ? standShort(item) : short, 'stand');
    }
    if (this.built.shed) {
      for (const item of ITEMS) {
        const short = Math.min(this.target(this.shed, item) - this.shed.stock[item], this.shed.spaceFor(item), wanted(item));
        if (short <= 0) continue;
        const from = this.bestSource(item, false, true);
        if (from) return this.haul(item, from, short, 'shed');
      }
    }
    if (this.open) {
      if (!k.note && this.cups === 0) k.note = 'Sold out';
      if (!k.note && this.cups >= this.goal.cup) k.note = 'Enough cups ready';
      if (!k.note && this.output.spaceFor('cup') < cupsOf(this.recipe)) k.note = 'The cup shelf is full';
      return [{ kind: 'wait', place: 'stand' }];
    }
    return [{ kind: 'rest', place: 'home' }];
  }

  private replan(): void {
    this.kid.steps = this.plan();
    this.startStep();
  }

  /** Starts the first step: walk to its place. */
  private startStep(): void {
    const k = this.kid;
    const step = k.steps[0];
    const spot = this.spots[step.place];
    k.inside = false;
    k.work = 0;
    k.workTotal = 0;
    const path = this.town.path(this.town.index({ x: Math.floor(k.x), y: Math.floor(k.y) }), spot);
    if (!path) {
      // Cut off (should not happen): just be there.
      k.x = this.town.cellX(spot) + 0.5;
      k.y = this.town.cellY(spot) + 0.5;
    }
    k.path = path ?? [];
    k.step = 0;
    k.walking = k.path.length > 0;
    if (!k.walking) this.beginWork();
  }

  /** Minutes the next piece of work at the current step takes (0 = open-ended). */
  private beginWork(): void {
    const k = this.kid;
    const step = k.steps[0];
    k.work = 0;
    k.inside = step.kind === 'rest' || step.kind === 'sleep' || (step.place === 'home' && (step.kind === 'gather' || step.kind === 'buy'));
    switch (step.kind) {
      case 'gather':
        k.workTotal = step.place === 'shed' ? WORK.take : step.place === 'home' ? WORK.kitchen : step.item === 'water' ? WORK.draw : WORK.pick;
        break;
      case 'buy':
        k.workTotal = step.shop === 'mum' ? WORK.mum : WORK.buy;
        break;
      case 'drop':
        k.workTotal = WORK.drop;
        break;
      case 'brew':
        k.workTotal = this.jug.minutes;
        break;
      case 'serve':
        k.workTotal = this.standSize.serveMinutes;
        break;
      default:
        k.workTotal = 0;
    }
  }

  private nextStep(): void {
    this.kid.steps.shift();
    if (this.kid.steps.length === 0) this.replan();
    else this.startStep();
  }

  private updateKid(dt: number): void {
    const k = this.kid;
    const step = k.steps[0];
    const pace = k.energy < ENERGY.tired ? ENERGY.tiredPace : 1;

    // Bedtime interrupts anything.
    if ((this.minutes >= BEDTIME || this.minutes < WAKE) && step.kind !== 'sleep') return this.replan();

    if (k.walking) {
      this.tire(dt * ENERGY.walk);
      this.workLog.walk += dt;
      this.advance(k, dt * KID_SPEED * pace);
      if (k.step >= k.path.length) {
        k.walking = false;
        this.beginWork();
      }
      return;
    }

    switch (step.kind) {
      case 'sleep':
        k.energy = 1;
        k.exhausted = false;
        if (this.minutes >= WAKE && this.minutes < BEDTIME) this.replan();
        return;
      case 'rest':
        k.energy = Math.min(1, k.energy + dt * ENERGY.rest);
        if (k.exhausted && k.energy >= ENERGY.recovered) k.exhausted = false;
        if (!k.exhausted) this.switchIfBetter();
        return;
      case 'wait':
        this.tire(dt * ENERGY.wait);
        this.workLog.wait += dt;
        this.switchIfBetter();
        return;
      case 'serve': {
        const v = this.queue[0];
        if (!this.open || !v || this.cups === 0) return this.replan();
        const slot = this.town.home.queue[0];
        // The customer still has to step up to the table.
        if (v.state !== 'queue' || Math.hypot(v.x - (slot.x + 0.5), v.y - (slot.y + 0.5)) > 0.2) return;
        break;
      }
      case 'brew':
        if (!this.canBrew()) return this.replan();
        break;
      case 'gather':
        if (this.available(step.place, step.item ?? 'lemons') <= 0) return this.finishGather();
        break;
      default:
    }

    this.tire(dt * ENERGY.work);
    this.workLog.work += dt;
    k.work += dt * pace;
    if (k.work < k.workTotal) return;
    k.work = 0;
    switch (step.kind) {
      case 'gather':
        // Picking goes lemon by lemon; the rest is one go.
        if (this.gather(step)) return;
        return this.finishGather();
      case 'buy':
        this.buy(step.shop ?? 'market');
        break;
      case 'drop':
        this.drop(step.place === 'shed' ? this.shed : this.stand);
        break;
      case 'brew':
        this.brew();
        break;
      case 'serve':
        this.sell(this.queue[0]);
        break;
      default:
    }
    this.nextStep();
  }

  /** Done gathering: carry it off if there is something, otherwise think again. */
  private finishGather(): void {
    if (stockTotal(this.kid.carry) > 0) this.nextStep();
    else this.replan();
  }

  private tire(amount: number): void {
    const k = this.kid;
    k.energy = Math.max(0, k.energy - amount);
    if (k.energy === 0 && !k.exhausted) {
      k.exhausted = true;
      this.say(`${k.name} is exhausted and goes home to rest`);
    }
  }

  /** While waiting or resting: start something better if there is anything. */
  private switchIfBetter(): void {
    const k = this.kid;
    const current = k.steps[0].kind;
    const next = this.plan();
    if (next[0].kind !== current || next[0].place !== k.steps[0].place) {
      k.steps = next;
      this.startStep();
    }
  }

  /** One unit of gathering; returns whether to go on gathering here. */
  private gather(step: Step): boolean {
    const k = this.kid;
    const item = step.item ?? 'lemons';
    const want = (step.want ?? 1) - k.carry[item];
    const n = Math.min(this.available(step.place, item), step.place === 'tree0' || step.place === 'tree1' ? 1 : want);
    if (n <= 0) return false;
    switch (step.place) {
      case 'tree0':
      case 'tree1':
        this.trees[step.place === 'tree0' ? 0 : 1].ripe -= n;
        break;
      case 'yardWell':
        this.yardWell.water -= n;
        break;
      case 'squareWell':
        if (this.squareWell) this.squareWell.water -= n;
        break;
      case 'home':
        this.mumFree -= n;
        break;
      case 'shed':
        for (let q = 0; q < n; q++) this.shed.remove(item);
        break;
      default:
    }
    k.carry[item] += n;
    k.crate = false;
    return (step.place === 'tree0' || step.place === 'tree1') && k.carry[item] < (step.want ?? 1) && this.available(step.place, item) > 0;
  }

  /** Restocks what should be bought, up to its target: what the shop has, the rule allows, is affordable and fits in the crate and in storage. */
  private buy(shop: Shop): void {
    const k = this.kid;
    const wanted = BOUGHT.filter((item) => this.wantsToBuy(item) && this.shopFor(item) === shop && this.mayBuyAt(shop, item));
    let room = CARRY.crate - stockTotal(k.carry);
    let spent = 0;
    for (let more = true; more && room > 0; ) {
      more = false;
      for (const item of wanted) {
        const price = this.priceOf(shop, item);
        const left = shop === 'mum' ? (item === 'sugar' ? this.mumForSale : 0) : (this.market?.[item] ?? 0);
        if (room <= 0 || this.owned(item) >= this.goal[item] || left <= 0 || this.money < price || this.storageFor(item) - k.carry[item] <= 0) continue;
        this.money -= price;
        spent += price;
        if (shop === 'mum') this.mumForSale--;
        else if (this.market) this.market[item]--;
        k.carry[item]++;
        room--;
        more = true;
      }
    }
    this.today.supplies += spent;
    for (const item of wanted) this.orders.delete(item);
    k.crate = shop === 'market';
    if (spent === 0) this.say(shop === 'mum' ? 'Mum has no sugar left to sell today' : 'The market could not sell anything');
  }

  private drop(store: Store): void {
    const k = this.kid;
    for (const item of ITEMS) {
      const n = Math.min(k.carry[item], this.roomFor(store, item));
      for (let q = 0; q < n; q++) {
        if (!store.add(item)) break;
        k.carry[item]--;
      }
    }
    if (stockTotal(k.carry) === 0) k.crate = false;
  }

  private brew(): void {
    const need = this.jugNeeds;
    for (const i of ITEMS) for (let q = 0; q < need[i]; q++) this.stand.remove(i);
    const recipe = { ...this.recipe };
    for (let q = 0; q < cupsOf(recipe); q++) this.output.add('cup', recipe);
  }

  // --- villagers ---

  private updateVillager(v: Villager, dt: number): void {
    const noon = this.minutes >= 12 * 60 && this.minutes < 16 * 60;
    v.thirst = Math.min(1, v.thirst + dt * 0.002 * v.thirstRate * (noon ? 1.5 : 1));
    if (v.drinking > 0) v.drinking = Math.max(0, v.drinking - dt);
    const late = this.minutes >= EVENING || this.minutes < WAKE;

    switch (v.state) {
      case 'home':
        // A glass of water from their own tap.
        if (v.thirst > 0.8) v.thirst = 0.15;
        v.timer -= dt;
        if (v.timer > 0) return;
        if (this.minutes < WAKE + 15 || late) v.timer = 20;
        else this.setOut(v);
        return;
      case 'inside':
      case 'idle':
        v.timer -= dt;
        if (v.timer > 0) return;
        if (late || this.rng.next() < 0.45) this.walkTo(v, v.home, 'home');
        else this.setOut(v);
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

  /** Picks somewhere to go and starts walking. */
  private setOut(v: Villager): void {
    const { town, rng } = this;
    const r = rng.next();
    let cell: number;
    let goal: Goal = 'stroll';
    if (this.open && v.thirst > 0.45 && r < (v.liking > 0.3 ? 0.6 : v.liking > -0.2 ? 0.3 : 0)) {
      // Thirsty: everybody knows where the kid's stand is, and regulars go there gladly.
      cell = town.index(town.home.queue[town.home.queue.length - 1]);
    } else if (r < 0.4 && town.plaza.length > 0) {
      cell = town.plaza[rng.int(0, town.plaza.length)];
    } else if (r < 0.7) {
      cell = this.villagers[rng.int(0, this.villagers.length)].home;
      goal = 'visit';
    } else {
      cell = town.roads[rng.int(0, town.roads.length)];
    }
    v.decided = false;
    this.walkTo(v, cell, goal);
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
        v.timer = rng.range(4, 25);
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

  /** The batch being made: its cups, how far along it is (0..1) and the game minutes left; null when the kid is not brewing. */
  get batch(): { cups: number; progress: number; minutesLeft: number } | null {
    const k = this.kid;
    const step = k.steps[0];
    if (!step || step.kind !== 'brew' || k.walking || k.workTotal <= 0) return null;
    return { cups: cupsOf(this.recipe), progress: Math.min(1, k.work / k.workTotal), minutesLeft: Math.max(0, k.workTotal - k.work) };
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

  /** The kid hands the first in line a cup. */
  private sell(v: Villager): void {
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

    // How it tasted, and whether it felt like a good deal.
    const taste = tasteOf(cup.recipe ?? this.recipe);
    const m = match(taste, v.taste);
    v.lastMatch = m;
    this.today.liked += m;
    const wrong = complaint(taste, v.taste);
    if (wrong) this.today.complaints[wrong]++;
    this.heard.hear(v.taste);
    // A cup to their taste earns a tip, from those who can spare it.
    const tip = Math.min(v.money, Math.round((this.price * tipShare(m) * v.generosity) / 5) * 5);
    if (tip > 0) {
      v.money -= tip;
      this.money += tip;
      this.today.tips += tip;
    }
    let score = m > 0.8 ? 1 : m > 0.5 ? 0.3 : -0.8;
    if (this.price < worth * 0.6) score += 0.3;
    this.think(v, score > 0.8 ? 'love' : score > 0 ? 'happy' : 'yuck');
    v.liking = clamp(v.liking + score * 0.3, -1, 1);
    this.leaveQueue(v);
  }

  private think(v: Villager, mood: Mood): void {
    v.mood = mood;
    v.moodTime = MOOD_SECONDS;
  }
}
