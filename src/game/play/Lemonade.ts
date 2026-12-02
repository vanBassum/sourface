import { Rng, clamp } from '@engine';
import type { Town } from './Town';

// --- tuning ---
/** Game minutes per real second at normal speed. */
const MINUTES_PER_SECOND = 2;
const DAY_START = 7 * 60;
const DAY_END = 21 * 60;
/** Villagers stop setting out after this. */
const EVENING = 19 * 60;
/** Cells per real second. */
const PLAYER_SPEED = 5;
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

/** Cells from which a passer-by notices the stand. */
const SIGHT = 7;
/** Cells within which the player can use something, or tends the stand. */
const REACH = 1.8;
/** Game minutes to pour one cup. */
const SERVE_MINUTES = 2;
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

export type Target = 'tree' | 'door' | 'stand';

/**
 * The lemonade game: a kid, a lemon tree, mum's kitchen, a stand and a village of thirsty people.
 * Pure simulation; knows nothing about rendering or input devices.
 */
export class Lemonade {
  readonly town: Town;
  readonly villagers: Villager[] = [];
  /** Customers in line, first in line first. */
  readonly queue: Villager[] = [];
  readonly player = { x: 0, y: 0, stride: 0, lemons: 0, sugar: 0, water: 0 };

  day = 1;
  /** Minutes since midnight. */
  minutes = DAY_START;
  /** Cents. */
  money = 0;
  /** Cents per cup. */
  price = 50;
  /** Sugar per jug. */
  recipeSugar = 1;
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
  private serving = 0;

  constructor(town: Town, seed: string) {
    this.town = town;
    this.rng = new Rng(seed).fork('lemonade');
    const { home, layout } = town;
    this.player.x = home.door.x + 0.5;
    this.player.y = home.door.y + 0.5;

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

  /** The player stands at the stand, ready to pour. */
  get tending(): boolean {
    const s = this.town.home.stand;
    return Math.hypot(this.player.x - (s.x + 0.5), this.player.y - (s.y + 0.5)) < REACH;
  }

  /** Standing at the front door would now buy sugar (the free sugar and the water are already taken). */
  get buyingSugar(): boolean {
    return this.pantrySugar === 0 && this.player.water === WATER_CAPACITY;
  }

  /** What a cup is worth to a villager right now, in cents. */
  private worth(v: Villager): number {
    return (25 + 150 * v.thirst) * v.generosity * Math.max(0.1, 1 + 0.8 * v.liking);
  }

  /** What the player can use from where they stand. */
  target(): Target | null {
    const { tree, door, stand } = this.town.home;
    const p = this.player;
    const near = (c: { x: number; y: number }, reach: number): boolean => Math.hypot(p.x - (c.x + 0.5), p.y - (c.y + 0.5)) < reach;
    if (near(stand, REACH)) return 'stand';
    if (near(tree, REACH)) return 'tree';
    if (near(door, 1.2)) return 'door';
    return null;
  }

  /** Uses whatever the player stands next to. */
  interact(): void {
    const p = this.player;
    switch (this.target()) {
      case 'tree':
        if (this.ripeLemons === 0) return this.say('Nog geen rijpe citroenen.');
        p.lemons += this.ripeLemons;
        this.say(`+${this.ripeLemons} citroenen`);
        this.ripeLemons = 0;
        return;
      case 'door': {
        const sugar = this.pantrySugar;
        const water = WATER_CAPACITY - p.water;
        p.sugar += sugar;
        p.water = WATER_CAPACITY;
        this.pantrySugar = 0;
        if (sugar > 0) return this.say(`+${sugar} suiker, waterkan gevuld`);
        if (water > 0) return this.say('Waterkan gevuld.');
        if (this.money < SUGAR_DEAL.cents) return this.say('Mama: "De gratis suiker is op. Meer kost geld, schat."');
        this.money -= SUGAR_DEAL.cents;
        p.sugar += SUGAR_DEAL.scoops;
        this.say(`+${SUGAR_DEAL.scoops} suiker gekocht van mama`);
        return;
      }
      case 'stand': {
        if (this.cups + CUPS_PER_BATCH > MAX_CUPS) return this.say('De kan is nog vol genoeg.');
        const missing: string[] = [];
        if (p.lemons < LEMONS_PER_BATCH) missing.push(`${LEMONS_PER_BATCH} citroenen`);
        if (p.sugar < this.recipeSugar) missing.push(`${this.recipeSugar} suiker`);
        if (p.water < 1) missing.push('water');
        if (missing.length > 0) return this.say(`Nodig: ${missing.join(', ')}`);
        p.lemons -= LEMONS_PER_BATCH;
        p.sugar -= this.recipeSugar;
        p.water -= 1;
        this.cupSweetness = (this.cupSweetness * this.cups + this.recipeSugar * CUPS_PER_BATCH) / (this.cups + CUPS_PER_BATCH);
        this.cups += CUPS_PER_BATCH;
        this.say(`Limonade gemaakt: +${CUPS_PER_BATCH} bekers`);
        return;
      }
      default:
    }
  }

  changePrice(steps: number): void {
    this.price = clamp(this.price + steps * PRICE_STEP, PRICE_STEP, MAX_PRICE);
  }

  changeRecipe(steps: number): void {
    this.recipeSugar = clamp(this.recipeSugar + steps, 0, MAX_RECIPE_SUGAR);
  }

  /**
   * Advances the game. `seconds` is real time, `speed` the time factor (0 = paused),
   * (moveX, moveY) the direction the player wants to walk in.
   */
  update(seconds: number, speed: number, moveX: number, moveY: number): void {
    if (speed <= 0) return;
    this.movePlayer(seconds, moveX, moveY);
    const dt = seconds * speed * MINUTES_PER_SECOND;
    this.minutes += dt;

    if (this.ripeLemons < TREE_CAPACITY) {
      this.lemonTimer += dt;
      if (this.lemonTimer >= LEMON_MINUTES) {
        this.lemonTimer = 0;
        this.ripeLemons++;
      }
    }

    for (const v of this.villagers) {
      this.updateVillager(v, dt);
      if (v.mood && (v.moodTime -= seconds) <= 0) v.mood = null;
    }
    this.serve(dt);
    if (this.minutes >= DAY_END) this.endDay();
  }

  private say(text: string): void {
    this.messages.push(text);
  }

  private movePlayer(seconds: number, moveX: number, moveY: number): void {
    const len = Math.hypot(moveX, moveY);
    if (len === 0) return;
    const p = this.player;
    const d = PLAYER_SPEED * seconds;
    const free = (x: number, y: number): boolean => {
      const t = this.town;
      return t.walkable(x - 0.28, y - 0.25) && t.walkable(x + 0.28, y - 0.25) && t.walkable(x - 0.28, y + 0.1) && t.walkable(x + 0.28, y + 0.1);
    };
    const nx = p.x + (moveX / len) * d;
    const ny = p.y + (moveY / len) * d;
    const x0 = p.x;
    const y0 = p.y;
    if (free(nx, p.y)) p.x = nx;
    if (free(p.x, ny)) p.y = ny;
    p.stride += Math.hypot(p.x - x0, p.y - y0);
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
    if (v.thirst > 0.45 && r < (v.liking > 0.3 ? 0.6 : v.liking > -0.2 ? 0.3 : 0)) {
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
  private stepTowards(v: Villager, x: number, y: number, distance: number): number {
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

  private advance(v: Villager, distance: number): void {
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
    if (d > SIGHT || v.decided) return;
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
    if (i === 0) this.serving = 0;
    this.walkTo(v, v.resumeCell, v.resumeGoal);
  }

  /** Pours a cup for the first in line, as long as the player is at the stand and there is lemonade. */
  private serve(dt: number): void {
    const v = this.queue[0];
    const slot = this.town.home.queue[0];
    const ready = v && v.state === 'queue' && Math.hypot(v.x - (slot.x + 0.5), v.y - (slot.y + 0.5)) < 0.2;
    if (!ready || !this.tending || this.cups === 0) {
      this.serving = 0;
      return;
    }
    this.serving += dt;
    if (this.serving < SERVE_MINUTES) return;
    this.serving = 0;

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
    this.serving = 0;
    this.queue.length = 0;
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
