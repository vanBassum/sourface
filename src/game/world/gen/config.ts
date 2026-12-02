/** All tunables for world generation. Everything else is derived from these plus the seed. */
export interface WorldGenConfig {
  width: number;
  height: number;

  // --- elevation ---
  /** Elevation value that separates sea from land (0..1). */
  seaLevel: number;
  /** Fraction of tiles that ends up below sea level. */
  oceanFraction: number;
  /** Number of continent-scale noise features across the map. */
  continentFrequency: number;
  /** How strongly coordinates are warped; gives organic, twisting coastlines. */
  warpStrength: number;
  /** Height added by ridged mountain noise. */
  mountainAmount: number;
  /** How hard the map edges are pushed under water. */
  edgeFalloff: number;
  /** >1 gives more lowland and sharper peaks. */
  landExponent: number;

  // --- climate ---
  /** Share of temperature from north-south gradient vs noise (0..1). */
  latitudeWeight: number;
  /** Temperature drop at the highest elevation. */
  lapseRate: number;
  /** Tiles from the coast over which the sea makes land wetter. */
  coastMoistureRange: number;
  /** Tiles from lakes/rivers over which they make land wetter. */
  freshwaterMoistureRange: number;

  // --- hydrology ---
  /** Minimum depression depth (elevation units) before it becomes a lake. */
  lakeMinDepth: number;
  /** Minimum lake size in tiles. */
  lakeMinSize: number;
  /** Accumulated flow needed to form a river. */
  riverThreshold: number;
  /** Flow at which a river becomes wider than one tile. */
  wideRiverThreshold: number;
}

export const DEFAULT_WORLD_GEN: WorldGenConfig = {
  width: 512,
  height: 512,

  seaLevel: 0.4,
  oceanFraction: 0.48,
  continentFrequency: 2.6,
  warpStrength: 0.22,
  mountainAmount: 0.35,
  edgeFalloff: 0.9,
  landExponent: 1.25,

  latitudeWeight: 0.6,
  lapseRate: 0.4,
  coastMoistureRange: 24,
  freshwaterMoistureRange: 7,

  lakeMinDepth: 0.012,
  lakeMinSize: 12,
  riverThreshold: 160,
  wideRiverThreshold: 1600,
};
