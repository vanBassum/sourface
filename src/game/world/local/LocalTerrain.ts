import { Rng, SimplexNoise2D, clamp01, fbm, hash01 } from '@engine';
import { Biome } from '../Biome';
import { WaterType, type World } from '../World';
import { BORDER_JITTER, landBiome } from '../gen/biomes';
import { GroundType, groundForBiome } from './ground';
import { ART_PER_WORLD, CHUNK_APRON, CHUNK_SIZE, LOCAL_SCALE } from './scale';
import { OBJECT_IS_LARGE, pickObject } from './vegetation';
import { VILLAGE_SIZE, VillageCell, type VillageLayout, Villages } from './village';

/** Everything known about one local tile. */
export interface LocalTile {
  water: WaterType;
  /** Water depth in elevation units (0 on land). */
  depth: number;
  /** Ocean/lake field: 0 inland, 0.5 at the waterline, 1 in open water. */
  coast: number;
  biome: Biome;
  ground: GroundType;
  /** Elevation gradient per world tile (for relief shading). */
  slopeX: number;
  slopeY: number;
  /** Small-scale brightness variation, about -1..1. */
  tone: number;
  /** Object kind (see vegetation.ts) or -1. */
  object: number;
  /** Object offset from the tile centre in local tiles, and mirrored or not. */
  objectX: number;
  objectY: number;
  objectFlip: boolean;
  /** Object kind whose colour stands in for this tile when seen from afar, or -1. */
  cover: number;
  /** What a village made of this tile (VillageCell). */
  village: VillageCell;
}

/** One generated chunk. Per-tile arrays cover the chunk plus its apron, row-major, `stride` tiles wide. */
export interface ChunkData {
  cx: number;
  cy: number;
  stride: number;
  water: Uint8Array;
  depth: Float32Array;
  coast: Float32Array;
  biome: Uint8Array;
  ground: Uint8Array;
  slopeX: Float32Array;
  slopeY: Float32Array;
  tone: Float32Array;
  object: Int16Array;
  cover: Int16Array;
  /** Objects inside the chunk (not the apron): [x, y, kind, flip] in world units. */
  objects: Float32Array;
}

/** Biomes whose floor becomes a village green where a village stands. */
const VILLAGE_GREEN: ReadonlySet<Biome> = new Set([Biome.TemperateForest, Biome.Taiga, Biome.Rainforest, Biome.Swamp]);

/** Max coast/lake warp in world tiles; rivers use half. */
const COAST_WARP = 0.6;
const RIVER_WARP = 0.3;

/**
 * Local terrain: derives detailed terrain at LOCAL_SCALE× the world resolution from the world layers.
 * Every value is a pure function of the global local-tile coordinate, so chunks are generated in any
 * order, only when needed, and always line up with their neighbours.
 */
export class LocalTerrain {
  readonly world: World;
  /** Size in local tiles. */
  readonly width: number;
  readonly height: number;
  /** Size in chunks. */
  readonly chunksX: number;
  readonly chunksY: number;

  private readonly oceanMask: Float32Array;
  private readonly lakeMask: Float32Array;
  private readonly landMask: Float32Array;
  /** Ocean mask blurred over a few tiles: a smooth "near the sea" field for beaches. */
  private readonly seaNear: Float32Array;
  private readonly slopeX: Float32Array;
  private readonly slopeY: Float32Array;
  private readonly rivers: RiverNetwork;
  private readonly warpX: SimplexNoise2D;
  private readonly warpY: SimplexNoise2D;
  private readonly detail: SimplexNoise2D;
  private readonly vegetation: SimplexNoise2D;
  private readonly villages: Villages;
  /** Scratch output of `waterFields`. */
  private readonly wf = { wx: 0, wy: 0, ocean: 0, lake: 0, river: 0 };

  constructor(world: World) {
    this.world = world;
    const { width: W, height: H, water, elevation } = world;
    this.width = W * LOCAL_SCALE;
    this.height = H * LOCAL_SCALE;
    this.chunksX = Math.ceil(this.width / CHUNK_SIZE);
    this.chunksY = Math.ceil(this.height / CHUNK_SIZE);

    const n = W * H;
    this.oceanMask = new Float32Array(n);
    this.lakeMask = new Float32Array(n);
    this.landMask = new Float32Array(n);
    for (let i = 0; i < n; i++) {
      this.oceanMask[i] = water[i] === WaterType.Ocean ? 1 : 0;
      this.lakeMask[i] = water[i] === WaterType.Lake ? 1 : 0;
      this.landMask[i] = water[i] === WaterType.None || water[i] === WaterType.River ? 1 : 0;
    }

    this.seaNear = boxBlur(this.oceanMask, W, H, 3);

    // Same central differences as the world map's hill shading, so relief matches between zoom levels.
    this.slopeX = new Float32Array(n);
    this.slopeY = new Float32Array(n);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const xl = Math.max(0, x - 1);
        const xr = Math.min(W - 1, x + 1);
        const yu = Math.max(0, y - 1);
        const yd = Math.min(H - 1, y + 1);
        this.slopeX[y * W + x] = (elevation[y * W + xr] - elevation[y * W + xl]) / Math.max(1, xr - xl);
        this.slopeY[y * W + x] = (elevation[yd * W + x] - elevation[yu * W + x]) / Math.max(1, yd - yu);
      }
    }

    this.rivers = new RiverNetwork(world);
    const rng = new Rng(world.seed).fork('local');
    this.warpX = new SimplexNoise2D(rng.fork('warpX'));
    this.warpY = new SimplexNoise2D(rng.fork('warpY'));
    this.detail = new SimplexNoise2D(rng.fork('detail'));
    this.vegetation = new SimplexNoise2D(rng.fork('vegetation'));
    this.villages = new Villages(world.villages, world.seed, (lx, ly) => this.isWater(lx, ly));
  }

  /** The village whose area contains local tile (lx, ly), if any. */
  villageAt(lx: number, ly: number): VillageLayout | null {
    return this.villages.at(lx, ly);
  }

  /** The villages whose area overlaps the local-tile rectangle (inclusive). */
  villagesWithin(lx0: number, ly0: number, lx1: number, ly1: number): VillageLayout[] {
    return this.villages.within(lx0, ly0, lx1, ly1);
  }

  /** Water fields at a point in world units: warp, ocean/lake masks and signed river distance. */
  private waterFields(px: number, py: number): { wx: number; wy: number; ocean: number; lake: number; river: number } {
    const { width: W, height: H } = this.world;
    const f = this.wf;
    // Organic shorelines: sample the blocky water masks through a warped coordinate.
    f.wx = fbm(this.warpX, px * 0.8, py * 0.8, { octaves: 5 });
    f.wy = fbm(this.warpY, px * 0.8, py * 0.8, { octaves: 5 });
    f.ocean = smoothSample(this.oceanMask, W, H, px + f.wx * COAST_WARP, py + f.wy * COAST_WARP);
    f.lake = smoothSample(this.lakeMask, W, H, px + f.wx * COAST_WARP, py + f.wy * COAST_WARP);
    f.river = this.rivers.distance(px + f.wx * RIVER_WARP, py + f.wy * RIVER_WARP);
    return f;
  }

  private isWater(lx: number, ly: number): boolean {
    const f = this.waterFields((lx + 0.5) / LOCAL_SCALE, (ly + 0.5) / LOCAL_SCALE);
    return f.ocean >= 0.5 || f.lake >= 0.5 || f.river < 0;
  }

  /** Fills `out` with the local tile at global local-tile coordinates (lx, ly). */
  sample(lx: number, ly: number, out: LocalTile): LocalTile {
    const world = this.world;
    const W = world.width;
    const H = world.height;
    // Tile centre in world units.
    const px = (lx + 0.5) / LOCAL_SCALE;
    const py = (ly + 0.5) / LOCAL_SCALE;

    const { wx, wy, ocean, lake, river } = this.waterFields(px, py);

    out.coast = Math.max(ocean, lake);
    out.slopeX = bilinear(this.slopeX, W, H, px, py);
    out.slopeY = bilinear(this.slopeY, W, H, px, py);
    out.tone = fbm(this.detail, px * 3, py * 3, { octaves: 3 }) * 1.6 + (hash01(lx, ly, 17) - 0.5) * 0.2;
    out.object = -1;
    out.objectX = 0;
    out.objectY = 0;
    out.objectFlip = false;
    out.cover = -1;
    out.village = VillageCell.None;

    if (ocean >= 0.5 || lake >= 0.5 || river < 0) {
      out.water = ocean >= 0.5 ? WaterType.Ocean : lake >= 0.5 ? WaterType.Lake : WaterType.River;
      out.depth = out.water === WaterType.River ? 0.004 : bilinear(world.waterDepth, W, H, px, py);
      out.biome = out.water === WaterType.Ocean ? Biome.Ocean : out.water === WaterType.Lake ? Biome.Lake : Biome.River;
      out.ground = GroundType.Water;
      return out;
    }

    // Land: re-run the biome rules on interpolated climate, with fresh per-tile jitter.
    const sea = world.seaLevel;
    const land = this.landMask;
    const e = (landSample(world.elevation, land, W, H, px, py) - sea) / (1 - sea) + fbm(this.detail, px * 6, py * 6, { octaves: 2 }) * 0.01;
    // Border jitter: mostly smooth noise (organic biome edges), a little per-tile noise (a ragged fringe).
    const jt = fbm(this.detail, px * 1.2 + 31.7, py * 1.2 - 12.3, { octaves: 2 }) * 1.4 + (hash01(lx, ly, 101) - 0.5) * 0.12;
    const jm = fbm(this.detail, px * 1.2 - 54.1, py * 1.2 + 8.9, { octaves: 2 }) * 1.4 + (hash01(lx, ly, 202) - 0.5) * 0.12;
    const t = landSample(world.temperature, land, W, H, px, py) + jt * BORDER_JITTER;
    const m = landSample(world.moisture, land, W, H, px, py) + jm * BORDER_JITTER;
    // Beaches come from a smooth sea-proximity field here; the world map's tile distance would give stair steps.
    let biome = landBiome(t, m, Math.max(0, e), Infinity, hash01(lx, ly, 303) - 0.5);
    if (biome !== Biome.Rock && biome !== Biome.Snow && t > 0.3) {
      const near = smoothSample(this.seaNear, W, H, px + wx * COAST_WARP, py + wy * COAST_WARP);
      if (ocean > 0.36 + jt * 0.04 || (e < 0.03 && near > 0.14 + jt * 0.04)) biome = Biome.Beach;
    }

    // Village: man-made ground, and a green instead of forest floor around the houses.
    const village = this.villages.at(lx, ly);
    const vi = village ? (ly - village.y0) * VILLAGE_SIZE + (lx - village.x0) : -1;
    const cell = village ? (village.cells[vi] as VillageCell) : VillageCell.None;
    if (cell !== VillageCell.None && VILLAGE_GREEN.has(biome)) biome = Biome.Grassland;

    out.water = WaterType.None;
    out.depth = 0;
    out.biome = biome;
    out.village = cell;
    out.ground =
      cell === VillageCell.Road || cell === VillageCell.Path
        ? GroundType.Path
        : cell === VillageCell.Plaza
          ? GroundType.Cobble
          : cell === VillageCell.Garden
            ? GroundType.Soil
            : groundForBiome(biome);

    if (village) {
      const placed = village.objects.get(vi);
      if (placed) {
        out.object = placed.kind;
        out.objectX = placed.x;
        out.objectY = placed.y;
        out.objectFlip = placed.flip ?? false;
      }
      if (cell === VillageCell.Pond) {
        // Shallow water; the cells along the bank get a little surf.
        const S = VILLAGE_SIZE;
        const bank = [vi - 1, vi + 1, vi - S, vi + S].some((n) => village.cells[n] !== VillageCell.Pond);
        out.water = WaterType.Lake;
        out.depth = bank ? 0.006 : 0.02;
        out.coast = bank ? 0.53 : 0.7;
        out.biome = Biome.Lake;
        out.ground = GroundType.Water;
        out.cover = out.object;
        return out;
      }
      out.cover = village.cover[vi] >= 0 ? village.cover[vi] : out.object;
      // Nothing grows on roads, under houses or in gardens.
      if (placed || (cell !== VillageCell.None && cell !== VillageCell.Clearing)) return out;
    }

    const wetEdge = lake > 0.38 || river < 0.06;
    const cluster = clamp01(fbm(this.vegetation, px * 2.5, py * 2.5, { octaves: 3 }) * 0.9 + 0.5);
    const kind = pickObject(biome, t, wetEdge, cluster, hash01(lx, ly, 501), hash01(lx, ly, 502), hash01(lx, ly, 503));
    if (kind >= 0 && !(cell === VillageCell.Clearing && OBJECT_IS_LARGE[kind])) {
      out.object = kind;
      out.objectX = (hash01(lx, ly, 504) - 0.5) * 0.6;
      out.objectY = (hash01(lx, ly, 505) - 0.5) * 0.6;
      out.objectFlip = hash01(lx, ly, 506) < 0.5;
      if (out.cover < 0) out.cover = kind;
    }
    return out;
  }

  /** Generates chunk (cx, cy) with an apron of CHUNK_APRON tiles. */
  generateChunk(cx: number, cy: number): ChunkData {
    const stride = CHUNK_SIZE + CHUNK_APRON * 2;
    const n = stride * stride;
    const data: ChunkData = {
      cx,
      cy,
      stride,
      water: new Uint8Array(n),
      depth: new Float32Array(n),
      coast: new Float32Array(n),
      biome: new Uint8Array(n),
      ground: new Uint8Array(n),
      slopeX: new Float32Array(n),
      slopeY: new Float32Array(n),
      tone: new Float32Array(n),
      object: new Int16Array(n),
      cover: new Int16Array(n),
      objects: new Float32Array(0),
    };
    const objects: number[] = [];
    const tile = newLocalTile();
    const x0 = cx * CHUNK_SIZE - CHUNK_APRON;
    const y0 = cy * CHUNK_SIZE - CHUNK_APRON;

    for (let j = 0; j < stride; j++) {
      for (let i = 0; i < stride; i++) {
        const lx = x0 + i;
        const ly = y0 + j;
        this.sample(lx, ly, tile);
        const k = j * stride + i;
        data.water[k] = tile.water;
        data.depth[k] = tile.depth;
        data.coast[k] = tile.coast;
        data.biome[k] = tile.biome;
        data.ground[k] = tile.ground;
        data.slopeX[k] = tile.slopeX;
        data.slopeY[k] = tile.slopeY;
        data.tone[k] = tile.tone;
        data.object[k] = tile.object;
        data.cover[k] = tile.cover;

        const inside = i >= CHUNK_APRON && j >= CHUNK_APRON && i < stride - CHUNK_APRON && j < stride - CHUNK_APRON;
        if (inside && tile.object >= 0) {
          // Snap to the art-pixel grid so sprites line up with the ground texture.
          const ox = Math.round(((lx + 0.5 + tile.objectX) / LOCAL_SCALE) * ART_PER_WORLD) / ART_PER_WORLD;
          const oy = Math.round(((ly + 0.5 + tile.objectY) / LOCAL_SCALE) * ART_PER_WORLD) / ART_PER_WORLD;
          objects.push(ox, oy, tile.object, tile.objectFlip ? 1 : 0);
        }
      }
    }
    data.objects = Float32Array.from(objects);
    return data;
  }
}

export function newLocalTile(): LocalTile {
  return {
    water: WaterType.None,
    depth: 0,
    coast: 0,
    biome: Biome.Grassland,
    ground: GroundType.Grass,
    slopeX: 0,
    slopeY: 0,
    tone: 0,
    object: -1,
    objectX: 0,
    objectY: 0,
    objectFlip: false,
    cover: -1,
    village: VillageCell.None,
  };
}

/**
 * River centre lines as segments between (jittered) world-tile centres along the drainage network,
 * bucketed per world tile for fast distance queries.
 */
class RiverNetwork {
  /** Per segment: ax, ay, bx, by, half-width at a, half-width at b (world units). */
  private readonly segs: Float32Array;
  private readonly buckets = new Map<number, number[]>();
  private readonly W: number;

  constructor(world: World) {
    const { width: W, height: H, water, flow, downstream, riverThreshold } = world;
    this.W = W;
    const isCentre = (i: number): boolean => water[i] === WaterType.River && flow[i] >= riverThreshold;
    // Narrow streams up to rivers about two world tiles wide (the world map draws the biggest ones 3-5 tiles wide).
    const halfWidth = (f: number): number => Math.min(1.1, 0.12 + 0.2 * Math.log2(Math.max(1, f / riverThreshold)));
    const point = (i: number): [number, number] => {
      const x = i % W;
      const y = (i - x) / W;
      return [x + 0.5 + (hash01(x, y, 41) - 0.5) * 0.4, y + 0.5 + (hash01(x, y, 42) - 0.5) * 0.4];
    };

    const segs: number[] = [];
    for (let i = 0; i < W * H; i++) {
      const r = downstream[i];
      if (!isCentre(i) || r < 0) continue;
      const [ax, ay] = point(i);
      const [bx, by] = point(r);
      const wa = halfWidth(flow[i]);
      const wb = isCentre(r) ? halfWidth(flow[r]) : wa;
      const s = segs.length / 6;
      segs.push(ax, ay, bx, by, wa, wb);

      const reach = Math.max(wa, wb) + 0.1;
      for (let ty = Math.floor(Math.min(ay, by) - reach); ty <= Math.floor(Math.max(ay, by) + reach); ty++) {
        for (let tx = Math.floor(Math.min(ax, bx) - reach); tx <= Math.floor(Math.max(ax, bx) + reach); tx++) {
          if (tx < 0 || ty < 0 || tx >= W || ty >= H) continue;
          const key = ty * W + tx;
          const list = this.buckets.get(key);
          if (list) list.push(s);
          else this.buckets.set(key, [s]);
        }
      }
    }
    this.segs = Float32Array.from(segs);
  }

  /** Signed distance to the nearest river bank in world units (negative = in the river). */
  distance(x: number, y: number): number {
    const list = this.buckets.get(Math.floor(y) * this.W + Math.floor(x));
    if (!list) return Infinity;
    const s = this.segs;
    let best = Infinity;
    for (const k of list) {
      const o = k * 6;
      const ax = s[o];
      const ay = s[o + 1];
      const dx = s[o + 2] - ax;
      const dy = s[o + 3] - ay;
      const len2 = dx * dx + dy * dy;
      const t = len2 > 0 ? clamp01(((x - ax) * dx + (y - ay) * dy) / len2) : 0;
      const d = Math.hypot(x - ax - dx * t, y - ay - dy * t) - (s[o + 4] + (s[o + 5] - s[o + 4]) * t);
      if (d < best) best = d;
    }
    return best;
  }
}

// --- interpolation of world layers (tile centres sit at x + 0.5) ---

function corners(W: number, H: number, x: number, y: number): [number, number, number, number, number, number] {
  const u = Math.min(W - 1, Math.max(0, x - 0.5));
  const v = Math.min(H - 1, Math.max(0, y - 0.5));
  const x0 = Math.min(W - 2, Math.floor(u));
  const y0 = Math.min(H - 2, Math.floor(v));
  return [x0, y0, Math.min(1, u - x0), Math.min(1, v - y0), y0 * W + x0, (y0 + 1) * W + x0];
}

function bilinear(a: ArrayLike<number>, W: number, H: number, x: number, y: number): number {
  const [, , fx, fy, i0, i1] = corners(W, H, x, y);
  const top = a[i0] + (a[i0 + 1] - a[i0]) * fx;
  const bottom = a[i1] + (a[i1 + 1] - a[i1]) * fx;
  return top + (bottom - top) * fy;
}

/** Bilinear with smoothstep weights: rounder shapes when sampling 0/1 masks. */
function smoothSample(a: ArrayLike<number>, W: number, H: number, x: number, y: number): number {
  const [, , fx0, fy0, i0, i1] = corners(W, H, x, y);
  const fx = fx0 * fx0 * (3 - 2 * fx0);
  const fy = fy0 * fy0 * (3 - 2 * fy0);
  const top = a[i0] + (a[i0 + 1] - a[i0]) * fx;
  const bottom = a[i1] + (a[i1 + 1] - a[i1]) * fx;
  return top + (bottom - top) * fy;
}

/** Bilinear over land tiles only, so values from the sea don't leak onto the shore. */
function landSample(a: ArrayLike<number>, land: Float32Array, W: number, H: number, x: number, y: number): number {
  const [, , fx, fy, i0, i1] = corners(W, H, x, y);
  const w00 = (1 - fx) * (1 - fy) * land[i0];
  const w10 = fx * (1 - fy) * land[i0 + 1];
  const w01 = (1 - fx) * fy * land[i1];
  const w11 = fx * fy * land[i1 + 1];
  const sum = w00 + w10 + w01 + w11;
  if (sum < 1e-6) return bilinear(a, W, H, x, y);
  return (a[i0] * w00 + a[i0 + 1] * w10 + a[i1] * w01 + a[i1 + 1] * w11) / sum;
}

/** Separable box blur with radius `r` (edges clamped). */
function boxBlur(src: Float32Array, W: number, H: number, r: number): Float32Array {
  const tmp = new Float32Array(W * H);
  const out = new Float32Array(W * H);
  const norm = 1 / (2 * r + 1);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += src[y * W + Math.min(W - 1, Math.max(0, x + k))];
      tmp[y * W + x] = sum * norm;
    }
  }
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      let sum = 0;
      for (let k = -r; k <= r; k++) sum += tmp[Math.min(H - 1, Math.max(0, y + k)) * W + x];
      out[y * W + x] = sum * norm;
    }
  }
  return out;
}
