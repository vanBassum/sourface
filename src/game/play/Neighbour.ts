import type { Rng } from '@engine';
import { NEIGHBOUR, VILLAGER_SPEED } from './balance';
import type { Store } from './Storage';
import type { Town } from './Town';
import { type Walker, stepTowards } from './walking';
import { type Cell, VillageCell } from '../world/local/village';
import { OBJECT_SPRITES } from '../world/local/vegetation';

/** What she gets up for: salting the cups on the stand, or taking money from the money box. One a night. */
export type Trick = 'salt' | 'steal';

/**
 * Her night out, in order: the lamp goes on, she tiptoes to the stand, salts the cups on it or takes money, tiptoes back
 * and goes in, and the lamp stays on a little longer.
 */
export type Prank = 'lightOn' | 'sneakOut' | 'salting' | 'stealing' | 'sneakBack' | 'lightOff';

/** The day after taking money: to the market for sweets, buying them, back to her front yard, eating them there. */
export type Treat = 'toMarket' | 'buying' | 'toYard' | 'eating';

/** What she did that the game tells the player about. */
export type NeighbourNews = { kind: 'stole'; cents: number } | { kind: 'eating' };

/** Where she goes: the cell behind the stand, and where people stand at the market stall (-1: the village has none). */
export interface Places {
  stand: number;
  market: number;
}

/** One footprint she left, in cells; `left` foot or right. */
export interface Footprint {
  x: number;
  y: number;
  left: boolean;
}

/** Her house as drawn: its sprite and where it stands (the middle of its front wall), in cells. */
export interface House {
  sprite: string;
  x: number;
  y: number;
}

/** What is kept of her in a saved game. */
export interface NeighbourSave {
  prank: Prank | null;
  getsUpAt: number | null;
  trick: Trick;
  pocket: number;
  treat: Treat | null;
  treatAt: number;
  nights: number;
  x: number;
  y: number;
  stride: number;
  path: readonly number[];
  step: number;
  timer: number;
  footprints: Footprint[];
  giggle: number;
}

/**
 * The girl next door: from chapter 2 on she now and then gets up at night and tiptoes to the stand, to salt the cups left
 * on it or to take money from the money box. She leaves footprints that stay until the next evening, giggles at home
 * whenever someone drinks a salted cup, and spends what she took on sweets the next day.
 */
export class Neighbour implements Walker {
  /** Cell in front of her front door. */
  readonly door: number;
  /** Her house, with her room behind the skylight in its roof; null if no house faces the right way for one. */
  readonly house: House | null;

  /** What she is doing tonight; null while she is in bed. */
  prank: Prank | null = null;
  /** Minutes past midnight she gets up tonight; null on a night she sleeps. */
  getsUpAt: number | null = null;
  /** What she has in mind tonight; she does the other if there is nothing for this one. */
  trick: Trick = 'salt';
  /** Cents she took, to spend on sweets the next day. */
  pocket = 0;
  /** Where she is with her sweets; null while she is not out for them. */
  treat: Treat | null = null;
  /** Minutes past midnight she goes for sweets, once she has money for them. */
  treatAt = 0;
  /** Nights she went out, ever: the first time she comes for sure. */
  nights = 0;
  /** Position in cells. */
  x: number;
  y: number;
  /** Cells walked: drives the walk cycle. */
  stride = 0;
  path: readonly number[] = [];
  step = 0;
  /** Game minutes left of what she is doing. */
  timer = 0;
  /** The trail she left, until the next evening. */
  readonly footprints: Footprint[] = [];
  /** Game minutes left of her giggling at home. */
  giggle = 0;
  private strideAtLastPrint = 0;

  constructor(town: Town) {
    const { door, house } = neighbourHome(town);
    this.door = town.index(door);
    this.house = house;
    this.x = door.x + 0.5;
    this.y = door.y + 0.5;
  }

  /** Out of bed, with the lamp on: the night must not race by while she is up to something. */
  get up(): boolean {
    return this.prank !== null;
  }

  /** Outside at night, to be drawn in her nightgown. */
  get outside(): boolean {
    return this.prank === 'sneakOut' || this.prank === 'salting' || this.prank === 'stealing' || this.prank === 'sneakBack';
  }

  /**
   * At bedtime: whether she gets up tonight, when, and for which trick (the first time to salt: that is how the player
   * gets to know her), and when she would go for sweets tomorrow. `allowed` is whether her chapter has come.
   */
  planNight(rng: Rng, allowed: boolean): void {
    this.footprints.length = 0;
    const goes = allowed && (this.nights === 0 || rng.next() < NEIGHBOUR.chance);
    this.getsUpAt = goes ? rng.range(NEIGHBOUR.getUpFrom, NEIGHBOUR.getUpUntil) : null;
    this.trick = this.nights > 0 && rng.next() < NEIGHBOUR.stealChance ? 'steal' : 'salt';
    this.treatAt = rng.range(NEIGHBOUR.sweets.from, NEIGHBOUR.sweets.until);
  }

  /** Someone drank one of her salted cups. */
  laugh(): void {
    this.giggle = NEIGHBOUR.giggleMinutes;
  }

  /**
   * Advances her by `dt` game minutes at `minutes` past midnight: her night out, or her day out for sweets. `cups` are
   * the poured cups she salts, `money` the cents in the money box. Returns what the player gets to hear of, if anything.
   */
  update(dt: number, minutes: number, town: Town, places: Places, cups: Store, money: number): NeighbourNews | null {
    if (this.giggle > 0) this.giggle = Math.max(0, this.giggle - dt);
    if (this.prank !== null) return this.nightOut(dt, town, places, cups, money);
    if (this.getsUpAt !== null && minutes >= this.getsUpAt && minutes < NEIGHBOUR.getUpUntil) {
      this.getsUpAt = null;
      this.getUp(cups, money);
      return null;
    }
    if (this.treat === null && this.pocket === 0) return null;
    return this.sweets(dt, minutes, town, places);
  }

  /** Out of bed for tonight's trick, or the other one if there is nothing for it; for neither she stays in bed. */
  private getUp(cups: Store, money: number): void {
    const canSalt = cups.stock.cup > 0;
    const canSteal = stealable(money) > 0;
    if (!canSalt && !canSteal) return;
    if (this.trick === 'salt' && !canSalt) this.trick = 'steal';
    if (this.trick === 'steal' && !canSteal) this.trick = 'salt';
    this.nights++;
    this.prank = 'lightOn';
    this.timer = NEIGHBOUR.lampMinutes;
  }

  private nightOut(dt: number, town: Town, places: Places, cups: Store, money: number): NeighbourNews | null {
    this.timer -= dt;
    switch (this.prank) {
      case 'lightOn':
        if (this.timer <= 0) this.setOut(town, this.door, places.stand, 'sneakOut');
        return null;
      case 'sneakOut':
        if (this.tiptoe(town, dt)) {
          this.prank = this.trick === 'salt' ? 'salting' : 'stealing';
          this.timer = NEIGHBOUR.trickMinutes;
        }
        return null;
      case 'salting':
        if (this.timer > 0) return null;
        for (const p of cups.items) if (p.item === 'cup') p.salty = true;
        this.setOut(town, places.stand, this.door, 'sneakBack');
        return null;
      case 'stealing': {
        if (this.timer > 0) return null;
        const cents = stealable(money);
        this.pocket += cents;
        this.setOut(town, places.stand, this.door, 'sneakBack');
        return cents > 0 ? { kind: 'stole', cents } : null;
      }
      case 'sneakBack':
        if (this.tiptoe(town, dt)) {
          this.prank = 'lightOff';
          this.timer = NEIGHBOUR.lampMinutes;
          this.giggle = NEIGHBOUR.lampMinutes;
        }
        return null;
      case 'lightOff':
        if (this.timer <= 0) this.prank = null;
        return null;
      default:
        return null;
    }
  }

  /** With money in her pocket, the day after: to the market for sweets (if there is one), then eating them in her front yard. */
  private sweets(dt: number, minutes: number, town: Town, places: Places): NeighbourNews | null {
    switch (this.treat) {
      case null:
        if (minutes < this.treatAt || minutes >= NEIGHBOUR.sweets.until) return null;
        if (places.market < 0) return this.startEating(town);
        this.goTo(town, this.door, places.market);
        this.treat = 'toMarket';
        return null;
      case 'toMarket':
        if (!this.walk(town, dt * VILLAGER_SPEED, false)) return null;
        this.treat = 'buying';
        this.timer = NEIGHBOUR.sweets.buyMinutes;
        return null;
      case 'buying':
        this.timer -= dt;
        if (this.timer > 0) return null;
        this.goTo(town, places.market, this.door);
        this.treat = 'toYard';
        return null;
      case 'toYard':
        return this.walk(town, dt * VILLAGER_SPEED, false) ? this.startEating(town) : null;
      case 'eating':
        this.timer -= dt;
        if (this.timer <= 0) this.treat = null;
        return null;
    }
  }

  private startEating(town: Town): NeighbourNews {
    this.x = town.cellX(this.door) + 0.5;
    this.y = town.cellY(this.door) + 0.5;
    this.pocket = 0;
    this.treat = 'eating';
    this.timer = NEIGHBOUR.sweets.eatMinutes;
    return { kind: 'eating' };
  }

  private setOut(town: Town, from: number, to: number, prank: 'sneakOut' | 'sneakBack'): void {
    this.goTo(town, from, to);
    this.prank = prank;
  }

  private goTo(town: Town, from: number, to: number): void {
    this.x = town.cellX(from) + 0.5;
    this.y = town.cellY(from) + 0.5;
    this.path = town.path(from, to) ?? [];
    this.step = 0;
  }

  /** Tiptoes along her path at night, leaving footprints; true once there. */
  private tiptoe(town: Town, dt: number): boolean {
    return this.walk(town, dt * NEIGHBOUR.speed, true);
  }

  /** Goes `distance` cells along her path, leaving footprints if `prints`; true once there. */
  private walk(town: Town, distance: number, prints: boolean): boolean {
    while (distance > 0 && this.step < this.path.length) {
      const c = this.path[this.step];
      const toX = town.cellX(c) + 0.5;
      const toY = town.cellY(c) + 0.5;
      const dx = toX - this.x;
      const dy = toY - this.y;
      const d = Math.hypot(dx, dy);
      distance = stepTowards(this, toX, toY, distance);
      if (prints && d > 0) this.leavePrint(dx / d, dy / d);
      if (this.x === toX && this.y === toY) this.step++;
    }
    return this.step >= this.path.length;
  }

  /** A footprint every half step, left and right of the way she goes (`dx`, `dy`). */
  private leavePrint(dx: number, dy: number): void {
    if (this.stride - this.strideAtLastPrint < NEIGHBOUR.printEvery) return;
    this.strideAtLastPrint = this.stride;
    const left = this.footprints.length % 2 === 0;
    const side = left ? -NEIGHBOUR.printSpread : NEIGHBOUR.printSpread;
    this.footprints.push({ x: this.x - dy * side, y: this.y + dx * side, left });
  }

  save(): NeighbourSave {
    const { prank, getsUpAt, trick, pocket, treat, treatAt, nights, x, y, stride, path, step, timer, footprints, giggle } = this;
    return { prank, getsUpAt, trick, pocket, treat, treatAt, nights, x, y, stride, path, step, timer, footprints, giggle };
  }

  load(data: NeighbourSave): void {
    this.prank = data.prank;
    this.getsUpAt = data.getsUpAt;
    this.trick = data.trick;
    this.pocket = data.pocket;
    this.treat = data.treat;
    this.treatAt = data.treatAt;
    this.nights = data.nights;
    this.x = data.x;
    this.y = data.y;
    this.stride = data.stride;
    this.strideAtLastPrint = data.stride;
    this.path = data.path;
    this.step = data.step;
    this.timer = data.timer;
    this.footprints.splice(0, this.footprints.length, ...data.footprints);
    this.giggle = data.giggle;
  }
}

/** What she takes from a money box with `money` cents in it, in whole steps: 0 if that is not worth getting up for. */
function stealable(money: number): number {
  const { share, step, most } = NEIGHBOUR.steal;
  return Math.min(most, Math.floor((money * share) / step) * step);
}

/** Houses that have a skylight sprite (see scripts/assets/iso-models.ts): facing south, as their names without a suffix. */
const SOUTH_FACING_HOUSE = /^(house_\d|cottage_\d|workshop)$/;

/**
 * Her house: the one the village built next to the home; otherwise the one nearest to the player's whose front faces the
 * viewer (south), so the skylight in its front roof can be seen; the nearest of all (without a skylight) if there is none.
 */
function neighbourHome(town: Town): { door: Cell; house: House | null } {
  const home = town.home.door;
  // The village builds her a house right next to the home when there is room.
  const next = town.layout.neighbourDoor;
  const nextHouse = next && town.walkableCell(next) ? houseBehind(town, next) : null;
  if (next && nextHouse) return { door: next, house: nextHouse };
  const doors = town.layout.doors.filter((d) => town.walkableCell(d) && town.path(town.index(d), town.index(home)) !== null);
  const distance = (d: Cell): number => Math.hypot(d.x - home.x, d.y - home.y);
  let best: { door: Cell; house: House | null } = { door: doors[0] ?? home, house: null };
  for (const door of doors) {
    if (best.house && distance(door) >= distance(best.door)) continue;
    const house = houseBehind(town, door);
    if (house || (!best.house && distance(door) < distance(best.door))) best = { door, house };
  }
  return best;
}

/** The south-facing house whose front door opens onto `door`, if that is what is there. */
function houseBehind(town: Town, door: Cell): House | null {
  const { layout } = town;
  if (door.y === 0 || layout.cells[town.index({ x: door.x, y: door.y - 1 })] !== VillageCell.Building) return null;
  // The house's sprite stands on a footprint cell of the row behind the door, its anchor on the door's front line.
  for (let dx = -3; dx <= 3; dx++) {
    const o = layout.objects.get(town.index({ x: door.x + dx, y: door.y - 1 }));
    if (!o || !SOUTH_FACING_HOUSE.test(OBJECT_SPRITES[o.kind])) continue;
    const x = door.x + dx + 0.5 + o.x;
    const y = door.y - 1 + 0.5 + o.y;
    if (Math.abs(y - door.y) < 0.01) return { sprite: OBJECT_SPRITES[o.kind], x, y };
  }
  return null;
}
