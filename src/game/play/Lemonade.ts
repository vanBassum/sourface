import { Rng, clamp } from '@engine';
import type { Town } from './Town';

// --- tuning ---
/** Game minutes per real second at normal speed. */
const MINUTES_PER_SECOND = 2;
const DAY_START = 7 * 60;
const DAY_END = 21 * 60;
/** Villagers stop setting out after this. */
const EVENING = 19 * 60;
/** Cells per game minute. */
const KID_SPEED = 1.6;
/** Cells per game minute. */
const VILLAGER_SPEED = 1.1;
const MAX_VILLAGERS = 26;

const TREE_CAPACITY = 6;
/** Game minutes for one lemon to ripen. */
const LEMON_MINUTES = 35;
/** What mum puts in the kitchen every morning. */
const SUGAR_PER_DAY = 10;
/** Once the free sugar is gone, mum sells more: this many scoops for this many cents. */
export const SUGAR_DEAL = { scoops: 5, cents: 250 };
const WATER_CAPACITY = 4;
const LEMONS_PER_BATCH = 2;
const CUPS_PER_BATCH = 4;
const MAX_CUPS = 8;
export const MAX_RECIPE_SUGAR = 3;
/** Cents. */
const PRICE_STEP = 10;
const MAX_PRICE = 500;

/** Default opening hours of the stand, minutes since midnight. */
const OPEN_AT = 9 * 60;
const CLOSE_AT = 18 * 60;
const HOUR = 60;

/** Cells from which a passer-by notices the stand. */
const SIGHT = 7;
/** Game minutes the kid spends on each piece of work. */
const PICK_MINUTES = 3; // per lemon
const FETCH_MINUTES = 8;
const BREW_MINUTES = 10;
const SERVE_MINUTES = 2;
/** The kid's pockets. */
const MAX_LEMONS_CARRIED = 8;
/** Game minutes a customer waits in line. */
const PATIENCE = 25;
/** Real seconds a thought bubble stays. */
const MOOD_SECONDS = 2.5;

export type Mood = 'love' | 'happy' | 'yuck' | 'angry' | 'pricey' | 'thirsty' | 'wait';
type Goal = 'home' | 'visit' | 'stroll' | 'queue';

export interface Villager {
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
  /** Sugar per jug they like best. */
  sweetTooth: number;
  /** How easily they part with money. */
  generosity: number;
  /** What they think of the stand: -1 .. 1. */
  liking: number;
  /** Has made up their mind about the stand on this pass. */
  decided: boolean;
  /** Game minutes spent in line. */
  waited: number;
  /** Where they were going before they got in line. */
  resumeCell: number;
  resumeGoal: Goal;
  mood: Mood | null;
  moodTime: number;
}

/** Anything that walks along a path of cells. */
type Walker = Pick<Villager, 'x' | 'y' | 'stride' | 'path' | 'step'>;

export interface DaySummary {
  day: number;
  sold: number;
  /** Cents. */
  revenue: number;
  /** Customers who left angry. */
  angry: number;
  /** Thirsty passers-by who found it too expensive. */
  pricey: number;
}

/**
 * What the kid is doing. Every task is: walk to where it is done, then work there for a while.
 * `wait` (at the stand) and `rest` (indoors) last until there is something better to do.
 */
export type KidTask = 'pick' | 'fetch' | 'brew' | 'serve' | 'wait' | 'rest';

export interface Kid {
  /** Position in cells. */
  x: number;
  y: number;
  /** Cells walked: drives the walk cycle. */
  stride: number;
  lemons: number;
  sugar: number;
  water: number;
  task: KidTask;
  /** On the way to the task (true) or doing it (false). */
  walking: boolean;
  path: number[];
  step: number;
  /** Game minutes into the current piece of work, and how long it takes (0 = until something better comes up). */
  work: number;
  workTotal: number;
  /** In the house (fetching or resting): out of sight. */
  inside: boolean;
  /** Why the kid is waiting, when there is a reason worth telling. */
  note: string;
}

/** What the kid is doing, for the label above their head. `progress` is 0..1, or null for open-ended. */
export interface Activity {
  text: string;
  progress: number | null;
}

const WALK_TEXT: Record<KidTask, string> = {
  pick: 'Naar de citroenboom',
  fetch: 'Naar binnen voor suiker en water',
  brew: 'Naar het kraampje',
  serve: 'Naar het kraampje',
  wait: 'Naar het kraampje',
  rest: 'Naar huis',
};
const WORK_TEXT: Record<KidTask, string> = {
  pick: 'Citroenen plukken',
  fetch: 'Suiker en water halen',
  brew: 'Limonade maken',
  serve: 'Klant bedienen',
  wait: 'Wacht op klanten',
  rest: 'Binnen',
};
const WORK_MINUTES: Record<KidTask, number> = { pick: PICK_MINUTES, fetch: FETCH_MINUTES, brew: BREW_MINUTES, serve: SERVE_MINUTES, wait: 0, rest: 0 };

/**
 * The lemonade game: a kid, a lemon tree, mum's kitchen, a stand and a village of thirsty people.
 * Everybody acts on their own; the player runs the business (recipe, price, opening hours).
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
  minutes = DAY_START;
  /** Cents. */
  money = 0;
  /** Cents per cup. */
  price = 50;
  /** Sugar per jug. */
  recipeSugar = 1;
  /** Opening hours of the stand, minutes since midnight. */
  openAt = OPEN_AT;
  closeAt = CLOSE_AT;
  cups = 0;
  /** Sugar per jug of what is in the cups now. */
  cupSweetness = 0;
  ripeLemons = TREE_CAPACITY;
  pantrySugar = SUGAR_PER_DAY;
  today: DaySummary = { day: 1, sold: 0, revenue: 0, angry: 0, pricey: 0 };
  /** Set when a day ends; the UI shows it and clears it. */
  summary: DaySummary | null = null;
  /** Things to tell the player; the UI takes them out. */
  readonly messages: string[] = [];

  private readonly rng: Rng;
  private lemonTimer = 0;
  private wasOpen = false;
  /** Cells where the kid stands to do things. */
  private readonly spots: { tree: number; door: number; stand: number };

  constructor(town: Town, seed: string) {
    this.town = town;
    this.rng = new Rng(seed).fork('lemonade');
    const { home, layout } = town;
    const near = (c: { x: number; y: number }, offsets: readonly [number, number][]): number => {
      for (const [dx, dy] of offsets) if (town.walkable(c.x + dx + 0.5, c.y + dy + 0.5)) return town.index({ x: c.x + dx, y: c.y + dy });
      return town.index(home.door);
    };
    this.spots = {
      tree: near(home.tree, [[0, 1], [-1, 0], [1, 0], [0, -1], [-1, 1], [1, 1]]),
      door: town.index(home.door),
      // Behind the table, facing the road.
      stand: near(home.stand, [[0, -1], [-1, -1], [1, -1], [-1, 0], [1, 0]]),
    };
    this.kid = {
      x: home.door.x + 0.5,
      y: home.door.y + 0.5,
      stride: 0,
      lemons: 0,
      sugar: 0,
      water: 0,
      task: 'rest',
      walking: false,
      path: [],
      step: 0,
      work: 0,
      workTotal: 0,
      inside: true,
      note: '',
    };

    const rng = this.rng;
    const doors = layout.doors.map((d) => town.index(d)).filter((d) => town.walkable(town.cellX(d), town.cellY(d)));
    const count = Math.min(MAX_VILLAGERS, doors.length * 2);
    for (let i = 0; i < count; i++) {
      const door = doors[i % doors.length];
      this.villagers.push({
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
        sweetTooth: 0.8 + rng.range(0, 1) + rng.range(0, 1),
        generosity: rng.range(0.6, 1.6),
        liking: 0,
        decided: false,
        waited: 0,
        resumeCell: door,
        resumeGoal: 'home',
        mood: null,
        moodTime: 0,
      });
    }
  }

  /** The stand is open for business now. */
  get open(): boolean {
    return this.minutes >= this.openAt && this.minutes < this.closeAt;
  }

  /** What a cup is worth to a villager right now, in cents. */
  private worth(v: Villager): number {
    return (25 + 150 * v.thirst) * v.generosity * Math.max(0.1, 1 + 0.8 * v.liking);
  }

  changePrice(steps: number): void {
    this.price = clamp(this.price + steps * PRICE_STEP, PRICE_STEP, MAX_PRICE);
  }

  changeRecipe(steps: number): void {
    this.recipeSugar = clamp(this.recipeSugar + steps, 0, MAX_RECIPE_SUGAR);
  }

  /** Moves the opening (`open`) or closing time by whole hours; the stand stays open at least an hour. */
  changeHours(which: 'open' | 'close', steps: number): void {
    if (which === 'open') this.openAt = clamp(this.openAt + steps * HOUR, DAY_START, this.closeAt - HOUR);
    else this.closeAt = clamp(this.closeAt + steps * HOUR, this.openAt + HOUR, DAY_END);
  }

  /** Advances the game. `seconds` is real time, `speed` the time factor (0 = paused). */
  update(seconds: number, speed: number): void {
    if (speed <= 0) return;
    const dt = seconds * speed * MINUTES_PER_SECOND;
    this.minutes += dt;

    if (this.ripeLemons < TREE_CAPACITY) {
      this.lemonTimer += dt;
      if (this.lemonTimer >= LEMON_MINUTES) {
        this.lemonTimer = 0;
        this.ripeLemons++;
      }
    }

    const open = this.open;
    if (this.wasOpen && !open) this.closeStand();
    this.wasOpen = open;

    for (const v of this.villagers) {
      this.updateVillager(v, dt);
      if (v.mood && (v.moodTime -= seconds) <= 0) v.mood = null;
    }
    this.updateKid(dt);
    if (this.minutes >= DAY_END) this.endDay();
  }

  private say(text: string): void {
    this.messages.push(text);
  }

  // --- the kid ---

  /** What the kid is up to, for the label above their head. */
  activity(): Activity {
    const k = this.kid;
    if (k.walking) return { text: WALK_TEXT[k.task], progress: null };
    if (k.note && (k.task === 'wait' || k.task === 'rest')) return { text: k.note, progress: null };
    if (k.task === 'serve' && k.work === 0) return { text: 'Wacht tot de klant er is', progress: null };
    return { text: WORK_TEXT[k.task], progress: k.workTotal > 0 ? Math.min(1, k.work / k.workTotal) : null };
  }

  private get hasIngredients(): boolean {
    const k = this.kid;
    return k.lemons >= LEMONS_PER_BATCH && k.sugar >= this.recipeSugar && k.water >= 1;
  }

  /** Decides what to do next: serve, make lemonade, gather what is missing, or wait. */
  private choose(): KidTask {
    const k = this.kid;
    k.note = '';
    if (this.open && this.cups > 0 && this.queue.length > 0) return 'serve';
    if (this.cups + CUPS_PER_BATCH <= MAX_CUPS && this.hasIngredients) return 'brew';
    const needLemons = k.lemons < LEMONS_PER_BATCH;
    if (needLemons && this.ripeLemons >= LEMONS_PER_BATCH - k.lemons) return 'pick';
    if (k.sugar < this.recipeSugar || k.water < 1) {
      if (k.water < 1 || this.pantrySugar > 0 || this.money >= SUGAR_DEAL.cents) return 'fetch';
      k.note = 'Geen geld voor suiker';
    } else if (needLemons) {
      k.note = 'Wacht op rijpe citroenen';
    }
    // Nothing urgent: stock up on lemons before the tree is full and stops growing.
    if (this.ripeLemons >= TREE_CAPACITY / 2 && k.lemons < MAX_LEMONS_CARRIED) return 'pick';
    return this.open ? 'wait' : 'rest';
  }

  /** Starts a task: first walk to where it is done. */
  private start(task: KidTask): void {
    const k = this.kid;
    const spot = task === 'pick' ? this.spots.tree : task === 'fetch' || task === 'rest' ? this.spots.door : this.spots.stand;
    k.task = task;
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

  private beginWork(): void {
    const k = this.kid;
    k.work = 0;
    k.workTotal = WORK_MINUTES[k.task];
    k.inside = k.task === 'fetch' || k.task === 'rest';
  }

  private next(): void {
    this.start(this.choose());
  }

  private updateKid(dt: number): void {
    const k = this.kid;
    if (k.walking) {
      this.advance(k, dt * KID_SPEED);
      if (k.step >= k.path.length) {
        k.walking = false;
        this.beginWork();
      }
      return;
    }

    // Is the work (still) worth doing?
    switch (k.task) {
      case 'wait':
      case 'rest': {
        const better = this.choose();
        if (better !== k.task) this.start(better);
        return;
      }
      case 'serve': {
        const v = this.queue[0];
        if (!this.open || !v || this.cups === 0) return this.next();
        const slot = this.town.home.queue[0];
        // The customer still has to step up to the table.
        if (v.state !== 'queue' || Math.hypot(v.x - (slot.x + 0.5), v.y - (slot.y + 0.5)) > 0.2) return;
        break;
      }
      case 'pick':
        if (this.ripeLemons === 0 || k.lemons >= MAX_LEMONS_CARRIED) return this.next();
        break;
      case 'brew':
        if (!this.hasIngredients || this.cups + CUPS_PER_BATCH > MAX_CUPS) return this.next();
        break;
      default:
    }

    k.work += dt;
    if (k.work < k.workTotal) return;
    k.work = 0;
    switch (k.task) {
      case 'pick':
        this.ripeLemons--;
        k.lemons++;
        // Keep picking while there is fruit and room in the pockets.
        if (this.ripeLemons > 0 && k.lemons < MAX_LEMONS_CARRIED) return;
        break;
      case 'fetch':
        this.restock();
        break;
      case 'brew':
        this.brew();
        break;
      case 'serve':
        this.sell(this.queue[0]);
        break;
      default:
    }
    this.next();
  }

  /** In the kitchen: the free sugar, a full water jug, and more sugar from mum if it is still short. */
  private restock(): void {
    const k = this.kid;
    k.sugar += this.pantrySugar;
    this.pantrySugar = 0;
    k.water = WATER_CAPACITY;
    if (k.sugar < this.recipeSugar && this.money >= SUGAR_DEAL.cents) {
      this.money -= SUGAR_DEAL.cents;
      k.sugar += SUGAR_DEAL.scoops;
      this.say(`${SUGAR_DEAL.scoops} suiker gekocht van mama`);
    }
  }

  private brew(): void {
    const k = this.kid;
    k.lemons -= LEMONS_PER_BATCH;
    k.sugar -= this.recipeSugar;
    k.water -= 1;
    this.cupSweetness = (this.cupSweetness * this.cups + this.recipeSugar * CUPS_PER_BATCH) / (this.cups + CUPS_PER_BATCH);
    this.cups += CUPS_PER_BATCH;
  }

  // --- villagers ---

  private updateVillager(v: Villager, dt: number): void {
    const noon = this.minutes >= 12 * 60 && this.minutes < 16 * 60;
    v.thirst = Math.min(1, v.thirst + dt * 0.002 * v.thirstRate * (noon ? 1.5 : 1));

    switch (v.state) {
      case 'home':
        // A glass of water from their own tap.
        if (v.thirst > 0.8) v.thirst = 0.15;
        v.timer -= dt;
        if (v.timer > 0) return;
        if (this.minutes < DAY_START + 15 || this.minutes >= EVENING) v.timer = 20;
        else this.setOut(v);
        return;
      case 'inside':
      case 'idle':
        v.timer -= dt;
        if (v.timer > 0) return;
        if (this.minutes >= EVENING || this.rng.next() < 0.45) this.walkTo(v, v.home, 'home');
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

  private cellOf(v: Villager): number {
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

  /** A passer-by who comes within sight of the stand makes up their mind once. */
  private noticeStand(v: Villager): void {
    const front = this.town.home.queue[0];
    const d = Math.hypot(v.x - (front.x + 0.5), v.y - (front.y + 0.5));
    if (d > SIGHT + 3) v.decided = false;
    if (d > SIGHT || v.decided || !this.open) return;
    v.decided = true;

    if (v.thirst < 0.3) return;
    if (this.cups <= this.queue.length) {
      // Nothing (left) to drink.
      this.think(v, 'thirsty');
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

  /** The kid hands the first in line a cup. */
  private sell(v: Villager): void {
    const worth = this.worth(v);
    this.cups--;
    this.money += this.price;
    v.money -= this.price;
    v.thirst = 0;
    this.today.sold++;
    this.today.revenue += this.price;

    // How it tasted, and whether it felt like a good deal.
    const off = Math.abs(this.cupSweetness - v.sweetTooth);
    let score = off < 0.5 ? 1 : off < 1.25 ? 0.3 : -0.8;
    if (this.price < worth * 0.6) score += 0.3;
    this.think(v, score > 0.8 ? 'love' : score > 0 ? 'happy' : 'yuck');
    v.liking = clamp(v.liking + score * 0.3, -1, 1);
    this.leaveQueue(v);
  }

  private think(v: Villager, mood: Mood): void {
    v.mood = mood;
    v.moodTime = MOOD_SECONDS;
  }

  /** Everybody goes home; mum restocks the kitchen; the next morning starts. */
  private endDay(): void {
    this.summary = this.today;
    this.day++;
    this.today = { day: this.day, sold: 0, revenue: 0, angry: 0, pricey: 0 };
    this.minutes = DAY_START;
    this.pantrySugar = SUGAR_PER_DAY;
    this.ripeLemons = TREE_CAPACITY;
    this.lemonTimer = 0;
    this.queue.length = 0;
    this.wasOpen = false;
    // The kid wakes up at home.
    const k = this.kid;
    k.x = this.town.cellX(this.spots.door) + 0.5;
    k.y = this.town.cellY(this.spots.door) + 0.5;
    k.task = 'rest';
    k.walking = false;
    k.path = [];
    k.inside = true;
    k.work = 0;
    k.workTotal = 0;
    const rng = this.rng;
    for (const v of this.villagers) {
      v.state = 'home';
      v.x = this.town.cellX(v.home) + 0.5;
      v.y = this.town.cellY(v.home) + 0.5;
      v.timer = rng.range(10, 150);
      v.mood = null;
      v.thirst = rng.range(0.1, 0.5);
      // Pocket money for a new day.
      v.money = Math.min(3000, v.money + rng.int(2, 7) * 100);
    }
  }
}
