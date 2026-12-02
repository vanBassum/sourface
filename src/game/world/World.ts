/** What kind of water (if any) covers a tile. */
export const WaterType = {
  None: 0,
  Ocean: 1,
  Lake: 2,
  River: 3,
} as const;
export type WaterType = (typeof WaterType)[keyof typeof WaterType];

/** A village: where it is, and what it is called. The layout is generated at local scale (local/village.ts). */
export interface VillageSite {
  /** Centre in world units. */
  x: number;
  y: number;
  name: string;
}

/**
 * The world as a set of independent per-tile data layers (row-major, index = y * width + x).
 * Generation fills the layers; rendering and (later) gameplay only read them.
 */
export class World {
  readonly width: number;
  readonly height: number;
  readonly seed: string;
  /** Elevation 0..1. Tiles below `seaLevel` that connect to the map edge are ocean. */
  readonly seaLevel: number;
  /** Flow above which a tile carries a river (the river's centre line). */
  readonly riverThreshold: number;

  /** 0..1 */
  readonly elevation: Float32Array;
  /** 0..1, cold to hot. */
  readonly temperature: Float32Array;
  /** 0..1, dry to wet. */
  readonly moisture: Float32Array;
  /** WaterType per tile. */
  readonly water: Uint8Array;
  /** Water depth in elevation units (0 on dry land). */
  readonly waterDepth: Float32Array;
  /** Accumulated surface-water flow (how much rain drains through this tile). */
  readonly flow: Float32Array;
  /** Tile index this tile drains into (-1 for none, e.g. ocean). */
  readonly downstream: Int32Array;
  /** Biome id per tile, derived from the other layers. */
  readonly biome: Uint8Array;
  /** Tile distance to the nearest ocean tile (capped). */
  readonly coastDistance: Uint16Array;
  /** Villages, best site first. */
  villages: VillageSite[] = [];

  constructor(width: number, height: number, seed: string, seaLevel: number, riverThreshold: number) {
    this.width = width;
    this.height = height;
    this.seed = seed;
    this.seaLevel = seaLevel;
    this.riverThreshold = riverThreshold;
    const n = width * height;
    this.elevation = new Float32Array(n);
    this.temperature = new Float32Array(n);
    this.moisture = new Float32Array(n);
    this.water = new Uint8Array(n);
    this.waterDepth = new Float32Array(n);
    this.flow = new Float32Array(n);
    this.downstream = new Int32Array(n).fill(-1);
    this.biome = new Uint8Array(n);
    this.coastDistance = new Uint16Array(n);
  }

  get size(): number {
    return this.width * this.height;
  }

  index(x: number, y: number): number {
    return y * this.width + x;
  }

  inBounds(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.width && y < this.height;
  }

  isLand(i: number): boolean {
    return this.water[i] === WaterType.None;
  }
}
