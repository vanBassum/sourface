import type { Rng } from '@engine';
import { MAX_VILLAGERS, OCCUPATIONS, type Occupation, STAND_VISIT, THIRST, VILLAGER_DAY } from './balance';
import { type Remark, type Taste, personalTaste } from './Recipe';
import type { Town } from './Town';
import type { Walker } from './walking';

export type Mood = 'love' | 'happy' | 'yuck' | 'bleh' | 'angry' | 'pricey' | 'thirsty' | 'wait';
/** What a villager is walking for; `queue`: to their place in line at the stand. */
export type Goal = 'home' | 'visit' | 'stroll' | 'queue' | 'work' | 'shop';

export interface Villager extends Walker {
  name: string;
  /** Which sprite. */
  look: number;
  /** Cell in front of their own front door. */
  home: number;
  occupation: Occupation;
  /** Cell they work at: a door they go in at, or a spot outside (a farm, the market stall); -1 for the retired. */
  work: number;
  worksOutside: boolean;
  /** When they get up and when they go to bed: minutes past midnight. */
  wakesAt: number;
  sleepsAt: number;
  /** Small fixed offset, so people on the same road do not walk in one line. */
  offX: number;
  offY: number;
  /** `home` and `inside` (visiting someone, or at work indoors) are out of sight. */
  state: 'home' | 'inside' | 'walk' | 'idle' | 'queue';
  goal: Goal;
  /** Game minutes left at home, inside or idling. */
  timer: number;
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
  /** What they say out loud about the cup they just tasted, while their thought bubble shows. */
  saying: Remark | null;
  moodTime: number;
  /** Cups bought, ever. */
  bought: number;
}

const NAMES = [
  'Ada', 'Bram', 'Cleo', 'Dirk', 'Elif', 'Finn', 'Greta', 'Hugo', 'Ines', 'Jasper', 'Kai', 'Lotte', 'Milo', 'Noor', 'Otto', 'Pien',
  'Quinn', 'Rosa', 'Sem', 'Tess', 'Ulla', 'Vince', 'Wim', 'Xena', 'Yara', 'Zep', 'Mr. Bakker', 'Mrs. Visser',
];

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
      for (const y of [pen.y1 + ring, pen.y0 - ring]) if (town.walkableCell({ x, y })) return town.index({ x, y });
    }
    for (let y = pen.y0 - ring; y <= pen.y1 + ring; y++) {
      for (const x of [pen.x0 - ring, pen.x1 + ring]) if (town.walkableCell({ x, y })) return town.index({ x, y });
    }
  }
  return -1;
}

type Job = Pick<Villager, 'occupation' | 'work' | 'worksOutside'>;

function chooseJob(rng: Rng, home: number, places: Workplaces): Job {
  const r = rng.next();
  if (r < OCCUPATIONS.retired) return { occupation: 'retired', work: -1, worksOutside: false };
  if (r < OCCUPATIONS.retired + OCCUPATIONS.farmer && places.farms.length > 0) {
    return { occupation: 'farmer', work: places.farms[rng.int(0, places.farms.length)], worksOutside: true };
  }
  const occupation = r < OCCUPATIONS.retired + OCCUPATIONS.farmer + OCCUPATIONS.shopkeeper ? 'shopkeeper' : 'worker';
  // Not at their own front door, if there is another.
  const k = rng.int(0, places.centre.length);
  const work = places.centre[k] === home && places.centre.length > 1 ? places.centre[(k + 1) % places.centre.length] : places.centre[k];
  return { occupation, work, worksOutside: false };
}

/**
 * The people of the village and their days: where they live and work, and where they go when. Of the lemonade stand
 * they know only where it is: thirsty in their own time, they may walk past it. What happens there (noticing it,
 * queueing, buying) is the business's side, in `Lemonade`.
 */
export class VillageLife {
  readonly villagers: Villager[] = [];
  /** A sign on the square shows the way to the stand: then everybody knows it, not only who has had a cup there. */
  signOnSquare = false;
  private readonly town: Town;
  /** The game's own stream, shared with `Lemonade`. */
  private readonly rng: Rng;
  /** Where people stand at the market stall; -1 if the village has none. */
  private readonly marketSpot: number;

  /** `taste`: what the village likes on average; `wellSpot` and `marketSpot`: where people stand there (cells). */
  constructor(town: Town, rng: Rng, taste: Taste, wellSpot: number, marketSpot: number) {
    this.town = town;
    this.rng = rng;
    this.marketSpot = marketSpot;
    const doors = town.layout.doors.map((d) => town.index(d)).filter((d) => town.walkable(town.cellX(d), town.cellY(d)));
    const count = Math.min(MAX_VILLAGERS, doors.length * 2);
    const workplaces = findWorkplaces(town, doors, wellSpot);
    const jobRng = rng.fork('jobs');
    for (let i = 0; i < count; i++) {
      const door = doors[i % doors.length];
      this.villagers.push({
        name: NAMES[i % NAMES.length],
        look: rng.int(0, 8),
        home: door,
        ...chooseJob(jobRng, door, workplaces),
        wakesAt: jobRng.range(...VILLAGER_DAY.wake),
        sleepsAt: jobRng.range(...VILLAGER_DAY.bedtime),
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
        taste: personalTaste(taste, rng),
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
        saying: null,
        moodTime: 0,
        bought: 0,
      });
    }
    // The market stall has a keeper, standing behind it.
    const keeper = this.villagers.find((v) => v.occupation === 'shopkeeper');
    if (keeper && marketSpot >= 0) {
      keeper.work = marketSpot;
      keeper.worksOutside = true;
    }
  }

  /** Thirst grows, fastest in the heat of the afternoon; the cup in their hand gets finished. */
  getThirstier(v: Villager, dt: number, minutes: number): void {
    const hot = minutes >= THIRST.hotFrom && minutes < THIRST.hotUntil;
    v.thirst = Math.min(1, v.thirst + dt * THIRST.perMinute * v.thirstRate * (hot ? THIRST.hotFactor : 1));
    if (v.drinking > 0) v.drinking = Math.max(0, v.drinking - dt);
  }

  /**
   * Time passes for a villager who is somewhere (at home, inside or standing about, not on their way): once they have
   * been there long enough they set out again, and at their bedtime they go home and stay there until they get up.
   */
  passTime(v: Villager, dt: number, minutes: number, standOpen: boolean): void {
    const awake = minutes >= v.wakesAt && minutes < v.sleepsAt;
    if (v.state === 'home') {
      // A glass of water from their own tap.
      if (v.thirst > THIRST.tapAt) v.thirst = THIRST.afterTap;
      if (!awake) return;
      v.timer -= dt;
      if (v.timer <= 0) this.setOut(v, standOpen);
      return;
    }
    if (!awake) return this.walkTo(v, v.home, 'home');
    v.timer -= dt;
    if (v.timer > 0) return;
    if (this.rng.next() < VILLAGER_DAY.goHome) this.walkTo(v, v.home, 'home');
    else this.setOut(v, standOpen);
  }

  /** Midnight: everybody is at home again, with new pocket money. */
  sendHome(): void {
    const rng = this.rng;
    for (const v of this.villagers) {
      v.state = 'home';
      v.x = this.town.cellX(v.home) + 0.5;
      v.y = this.town.cellY(v.home) + 0.5;
      v.timer = rng.range(10, 150);
      v.mood = null;
      v.saying = null;
      v.drinking = 0;
      v.thirst = rng.range(0.1, 0.5);
      v.money = Math.min(3000, v.money + rng.int(2, 7) * 100);
    }
  }

  /** Out of the house: to the stand when thirsty for it, to work now and then, otherwise somewhere in the village. */
  private setOut(v: Villager, standOpen: boolean): void {
    const { town, rng } = this;
    v.decided = false;
    if (this.wantsADrink(v, standOpen)) return this.walkTo(v, this.standLine(), 'stroll');
    if (v.work >= 0 && rng.next() < VILLAGER_DAY.work) return this.walkTo(v, v.work, 'work');
    const square = town.plaza.length > 0 ? town.plaza : town.roads;
    const r = rng.next();
    if (this.marketSpot >= 0 && r < 0.2) return this.walkTo(v, this.marketSpot, 'shop');
    if (r < 0.45) return this.walkTo(v, square[rng.int(0, square.length)], 'stroll');
    if (r < 0.75) return this.walkTo(v, this.villagers[rng.int(0, this.villagers.length)].home, 'visit');
    return this.walkTo(v, town.roads[rng.int(0, town.roads.length)], 'stroll');
  }

  /**
   * Thirsty in their own time: only someone who has had a cup there before thinks of walking to the stand (the others
   * find it by passing it), and regulars go there gladly.
   */
  private wantsADrink(v: Villager, standOpen: boolean): boolean {
    if (v.bought === 0 && !this.signOnSquare) return false;
    const chance = v.liking > STAND_VISIT.regular ? STAND_VISIT.regularChance : v.liking > STAND_VISIT.avoids ? STAND_VISIT.otherChance : 0;
    return standOpen && v.thirst > THIRST.goesToStand && this.rng.next() < chance;
  }

  /** The end of the line at the stand: walking there brings them past it. */
  private standLine(): number {
    const queue = this.town.home.queue;
    return this.town.index(queue[queue.length - 1]);
  }

  /** Starts walking to `cell`; without a way there they stay in for a while. */
  walkTo(v: Villager, cell: number, goal: Goal): void {
    const path = this.town.path(this.town.cellAt(v.x, v.y), cell);
    if (!path) {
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

  /** At the end of their path: what they do there, and for how long. */
  arrive(v: Villager): void {
    const rng = this.rng;
    switch (v.goal) {
      case 'home':
        v.state = 'home';
        v.timer = rng.range(...VILLAGER_DAY.home);
        return;
      case 'visit':
        v.state = 'inside';
        v.timer = rng.range(15, 60);
        return;
      case 'stroll':
        v.state = 'idle';
        v.timer = rng.range(4, 25);
        return;
      case 'work':
        v.state = v.worksOutside ? 'idle' : 'inside';
        v.timer = rng.range(...VILLAGER_DAY.workMinutes);
        return;
      case 'shop':
        v.state = 'idle';
        v.timer = rng.range(5, 15);
        return;
      case 'queue':
        v.state = 'queue';
    }
  }
}
