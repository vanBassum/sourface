import { MinHeap } from '@engine';
import { WaterType } from '../world/World';
import { type LocalTerrain, newLocalTile } from '../world/local/LocalTerrain';
import { LOCAL_SCALE } from '../world/local/scale';
import { OBJECT_IS_SOLID } from '../world/local/vegetation';
import { type Cell, type HomePlot, VILLAGE_SIZE, VillageCell, type VillageLayout } from '../world/local/village';

const SIZE = VILLAGE_SIZE;
/** Ways remembered at most, so a long game does not keep every way ever walked. */
const MAX_KNOWN_WAYS = 20000;

/**
 * The village as the game plays on it: which cells can be walked on, and the way from one cell to another.
 * Positions are in grid cells of the village layout (a cell's centre is at +0.5).
 */
export class Town {
  readonly layout: VillageLayout;
  readonly home: HomePlot;
  /** Walking cost per cell; 0 = cannot be walked on. */
  private readonly cost = new Uint8Array(SIZE * SIZE);
  /** Cells of the square and of the roads: places to stroll to. */
  readonly plaza: number[] = [];
  readonly roads: number[] = [];
  private readonly dist = new Float32Array(SIZE * SIZE);
  private readonly prev = new Int32Array(SIZE * SIZE);
  private readonly heap = new MinHeap(1024);
  /** Ways found since a cell was last blocked, by `from * SIZE² + to`. */
  private readonly knownWays = new Map<number, readonly number[] | null>();

  constructor(local: LocalTerrain, layout: VillageLayout, home: HomePlot) {
    this.layout = layout;
    this.home = home;
    const tile = newLocalTile();
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const i = y * SIZE + x;
        local.sample(layout.x0 + x, layout.y0 + y, tile);
        const cell = tile.village;
        if (tile.water !== WaterType.None || cell === VillageCell.Building || cell === VillageCell.Garden || cell === VillageCell.Pasture) continue;
        if (tile.object >= 0 && OBJECT_IS_SOLID[tile.object]) continue;
        const paved = cell === VillageCell.Road || cell === VillageCell.Plaza || cell === VillageCell.Path;
        // People keep to the roads, and off the player's lawn.
        this.cost[i] = paved ? 1 : cell === VillageCell.Yard ? 8 : 4;
        if (cell === VillageCell.Plaza) this.plaza.push(i);
        else if (cell === VillageCell.Road) this.roads.push(i);
      }
    }
    // The stand (wide enough for the bigger one) is drawn by the game, not the layout.
    for (let dx = -1; dx <= 1; dx++) this.block({ x: home.stand.x + dx, y: home.stand.y });
  }

  /** Makes a cell impassable: something was built there. */
  block(c: Cell): void {
    this.cost[this.index(c)] = 0;
    this.knownWays.clear();
  }

  index(c: Cell): number {
    return c.y * SIZE + c.x;
  }

  cellX(i: number): number {
    return i % SIZE;
  }

  cellY(i: number): number {
    return Math.floor(i / SIZE);
  }

  /** The cell the point (in cells) lies in. */
  cellAt(x: number, y: number): number {
    return Math.floor(y) * SIZE + Math.floor(x);
  }

  walkableCell(c: Cell): boolean {
    return this.walkable(c.x, c.y);
  }

  /** Whether the point (in cells) is on ground that can be walked on. */
  walkable(x: number, y: number): boolean {
    const cx = Math.floor(x);
    const cy = Math.floor(y);
    return cx >= 0 && cy >= 0 && cx < SIZE && cy < SIZE && this.cost[cy * SIZE + cx] > 0;
  }

  /** World coordinates of a point given in cells. */
  worldX(x: number): number {
    return (this.layout.x0 + x) / LOCAL_SCALE;
  }

  worldY(y: number): number {
    return (this.layout.y0 + y) / LOCAL_SCALE;
  }

  /**
   * Cheapest way from cell `from` to cell `to` as a list of cells (without `from`), or null if there is none.
   * People walk the same ways day after day, so a way found once is remembered and the same list is given again.
   */
  path(from: number, to: number): readonly number[] | null {
    if (from === to) return [];
    const key = from * SIZE * SIZE + to;
    let way = this.knownWays.get(key);
    if (way === undefined) {
      if (this.knownWays.size >= MAX_KNOWN_WAYS) this.knownWays.clear();
      way = this.findPath(from, to);
      this.knownWays.set(key, way);
    }
    return way;
  }

  private findPath(from: number, to: number): number[] | null {
    const { dist, prev, heap, cost } = this;
    if (cost[to] === 0) return null;
    dist.fill(Infinity);
    heap.clear();
    dist[from] = 0;
    prev[from] = -1;
    heap.push(from, 0);
    while (heap.size > 0) {
      const i = heap.pop();
      if (i === to) break;
      const x = i % SIZE;
      const d = dist[i];
      for (let k = 0; k < 4; k++) {
        if ((k === 0 && x === 0) || (k === 1 && x === SIZE - 1)) continue;
        const n = k === 0 ? i - 1 : k === 1 ? i + 1 : k === 2 ? i - SIZE : i + SIZE;
        if (n < 0 || n >= SIZE * SIZE || cost[n] === 0) continue;
        const nd = d + cost[n];
        if (nd < dist[n]) {
          dist[n] = nd;
          prev[n] = i;
          heap.push(n, nd);
        }
      }
    }
    if (dist[to] === Infinity) return null;
    const out: number[] = [];
    for (let i = to; i !== from; i = prev[i]) out.push(i);
    return out.reverse();
  }
}
