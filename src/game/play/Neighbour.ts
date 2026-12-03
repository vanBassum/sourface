import type { Rng } from '@engine';
import { NEIGHBOUR } from './balance';
import type { Store } from './Storage';
import type { Town } from './Town';
import { type Cell, VillageCell } from '../world/local/village';
import { OBJECT_SPRITES } from '../world/local/vegetation';

/**
 * Her night out, in order: the lamp goes on, she tiptoes to the stand, salts the cups on it, tiptoes back and goes in,
 * and the lamp stays on a little longer.
 */
export type Prank = 'lightOn' | 'sneakOut' | 'salting' | 'sneakBack' | 'lightOff';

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
  nights: number;
  x: number;
  y: number;
  stride: number;
  path: number[];
  step: number;
  timer: number;
  footprints: Footprint[];
  giggle: number;
}

/**
 * The girl next door: from chapter 2 on she now and then gets up at night, tiptoes to the stand and salts the cups
 * left on it. She leaves footprints that stay until the next evening, and giggles at home whenever someone drinks one.
 */
export class Neighbour {
  /** Cell in front of her front door. */
  readonly door: number;
  /** Her house, with her room behind the skylight in its roof; null if no house faces the right way for one. */
  readonly house: House | null;

  /** What she is doing tonight; null while she is in bed. */
  prank: Prank | null = null;
  /** Minutes past midnight she gets up tonight; null on a night she sleeps. */
  getsUpAt: number | null = null;
  /** Nights she went out, ever: the first time she comes for sure. */
  nights = 0;
  /** Position in cells. */
  x: number;
  y: number;
  /** Cells walked: drives the walk cycle. */
  stride = 0;
  path: number[] = [];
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

  /** Outside, to be drawn. */
  get outside(): boolean {
    return this.prank === 'sneakOut' || this.prank === 'salting' || this.prank === 'sneakBack';
  }

  /** At bedtime: whether she gets up tonight, and when. `allowed` is whether her chapter has come. */
  planNight(rng: Rng, allowed: boolean): void {
    this.footprints.length = 0;
    const goes = allowed && (this.nights === 0 || rng.next() < NEIGHBOUR.chance);
    this.getsUpAt = goes ? rng.range(NEIGHBOUR.getUpFrom, NEIGHBOUR.getUpUntil) : null;
  }

  /** Someone drank one of her salted cups. */
  laugh(): void {
    this.giggle = NEIGHBOUR.giggleMinutes;
  }

  /**
   * Advances her night by `dt` game minutes at `minutes` past midnight. `standSpot` is the cell behind the stand,
   * `cups` the poured cups she salts. Returns how many cups she salted (only at the moment she does).
   */
  update(dt: number, minutes: number, town: Town, standSpot: number, cups: Store): number {
    if (this.giggle > 0) this.giggle = Math.max(0, this.giggle - dt);
    if (this.prank === null) {
      if (this.getsUpAt === null || minutes < this.getsUpAt || minutes >= NEIGHBOUR.getUpUntil) return 0;
      this.getsUpAt = null;
      // Nothing on the stand to salt: she stays in bed.
      if (cups.stock.cup === 0) return 0;
      this.nights++;
      this.prank = 'lightOn';
      this.timer = NEIGHBOUR.lampMinutes;
      return 0;
    }

    this.timer -= dt;
    switch (this.prank) {
      case 'lightOn':
        if (this.timer <= 0) this.setOut(town, this.door, standSpot, 'sneakOut');
        return 0;
      case 'sneakOut':
        if (this.walk(town, dt)) {
          this.prank = 'salting';
          this.timer = NEIGHBOUR.saltMinutes;
        }
        return 0;
      case 'salting': {
        if (this.timer > 0) return 0;
        let salted = 0;
        for (const p of cups.items) {
          if (p.item !== 'cup' || p.salty) continue;
          p.salty = true;
          salted++;
        }
        this.setOut(town, standSpot, this.door, 'sneakBack');
        return salted;
      }
      case 'sneakBack':
        if (this.walk(town, dt)) {
          this.prank = 'lightOff';
          this.timer = NEIGHBOUR.lampMinutes;
          this.giggle = NEIGHBOUR.lampMinutes;
        }
        return 0;
      case 'lightOff':
        if (this.timer <= 0) this.prank = null;
        return 0;
    }
  }

  private setOut(town: Town, from: number, to: number, prank: 'sneakOut' | 'sneakBack'): void {
    this.x = town.cellX(from) + 0.5;
    this.y = town.cellY(from) + 0.5;
    this.path = town.path(from, to) ?? [];
    this.step = 0;
    this.prank = prank;
  }

  /** Tiptoes along her path, leaving footprints; true once there. */
  private walk(town: Town, dt: number): boolean {
    let distance = dt * NEIGHBOUR.speed;
    while (distance > 0 && this.step < this.path.length) {
      const c = this.path[this.step];
      const dx = town.cellX(c) + 0.5 - this.x;
      const dy = town.cellY(c) + 0.5 - this.y;
      const d = Math.hypot(dx, dy);
      const moved = Math.min(d, distance);
      if (d > 0) {
        this.x += (dx / d) * moved;
        this.y += (dy / d) * moved;
        this.stride += moved;
        this.leavePrint(dx / d, dy / d);
      }
      distance -= moved;
      if (moved === d) this.step++;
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
    const { prank, getsUpAt, nights, x, y, stride, path, step, timer, footprints, giggle } = this;
    return { prank, getsUpAt, nights, x, y, stride, path, step, timer, footprints, giggle };
  }

  load(data: NeighbourSave): void {
    this.prank = data.prank;
    this.getsUpAt = data.getsUpAt;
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
  const nextHouse = next && town.walkable(next.x + 0.5, next.y + 0.5) ? houseBehind(town, next) : null;
  if (next && nextHouse) return { door: next, house: nextHouse };
  const doors = town.layout.doors.filter((d) => town.walkable(d.x + 0.5, d.y + 0.5) && town.path(town.index(d), town.index(home)) !== null);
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
