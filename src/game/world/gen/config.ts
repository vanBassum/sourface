/** All tunables for world generation. Everything else is derived from these plus the seed. */
export interface WorldGenConfig {
  width: number;
  height: number;

  // --- elevation ---
  /** Elevation value that separates sea from land in the final 0..1 elevation layer. */
  seaLevel: number;
  /** Raw continent-noise value where land starts. The ocean share follows from the seed. */
  seaThreshold: number;
  /** Safety bounds on the ocean share, so a seed never gives an empty sea or no land. */
  minOceanFraction: number;
  maxOceanFraction: number;
  /** Continent-scale noise features across the map; lower = bigger landmasses. */
  continentFrequency: number;
  /** How strongly coordinates are warped; gives organic coastlines. */
  warpStrength: number;
  /** How hard the map edges are pushed under water. */
  edgeFalloff: number;
  /** Height of gentle rolling hills on land (raw units). */
  hillAmount: number;
  /** Number of dominant mountain ranges (inclusive range). */
  mountainRanges: readonly [number, number];
  /** Peak height of a range (raw units). */
  mountainHeight: number;
  /** Range half-width as a fraction of the map size. */
  mountainWidth: number;
  /** Range length as a fraction of the map size (inclusive range). */
  mountainLength: readonly [number, number];
  /** >1 gives more lowland and sharper peaks. */
  landExponent: number;

  // --- climate ---
  /** Sea-level temperature at the north edge and at the south edge (0..1). */
  northTemperature: number;
  southTemperature: number;
  /** Amplitude of regional temperature variation. */
  temperatureNoise: number;
  /** Temperature drop from sea level to the highest peak. */
  lapseRate: number;
  /** Feature frequency of the moisture pattern; lower = larger biome regions. */
  moistureFrequency: number;
  /** Tiles from the coast over which the sea makes land wetter. */
  coastMoistureRange: number;
  /** Tiles from lakes/rivers over which they make land wetter. */
  freshwaterMoistureRange: number;

  // --- hydrology ---
  /** Minimum depression depth (elevation units) before it becomes a lake. */
  lakeMinDepth: number;
  /** Minimum lake size in tiles. */
  lakeMinSize: number;
  /** Maximum lake size as a fraction of all tiles; larger basins only fill their lowest part. */
  lakeMaxFraction: number;
  /** Accumulated flow needed to form a river. */
  riverThreshold: number;
  /** Flow at which a river becomes wider (×4 for the widest tier). */
  wideRiverThreshold: number;
}

export const DEFAULT_WORLD_GEN: WorldGenConfig = {
  width: 512,
  height: 512,

  seaLevel: 0.4,
  seaThreshold: 0.36,
  minOceanFraction: 0.3,
  maxOceanFraction: 0.7,
  continentFrequency: 1.4,
  warpStrength: 0.18,
  edgeFalloff: 0.6,
  hillAmount: 0.05,
  mountainRanges: [2, 4],
  mountainHeight: 0.42,
  mountainWidth: 0.02,
  mountainLength: [0.3, 0.6],
  landExponent: 1.3,

  northTemperature: 0.3,
  southTemperature: 0.85,
  temperatureNoise: 0.12,
  lapseRate: 0.75,
  moistureFrequency: 1.6,
  coastMoistureRange: 28,
  freshwaterMoistureRange: 7,

  lakeMinDepth: 0.008,
  lakeMinSize: 30,
  lakeMaxFraction: 0.004,
  riverThreshold: 450,
  wideRiverThreshold: 1500,
};
