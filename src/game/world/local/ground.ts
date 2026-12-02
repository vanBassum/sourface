import { Biome } from '../Biome';

/** Ground surface of a local tile. Selects the terrain texture; the colour comes from biome and relief. */
export const GroundType = {
  Grass: 0,
  Forest: 1,
  Dry: 2,
  Sand: 3,
  Rock: 4,
  Snow: 5,
  Tundra: 6,
  Mud: 7,
  Water: 8,
  /** Village grounds: dirt road, cobbled square, tilled garden. */
  Path: 9,
  Cobble: 10,
  Soil: 11,
} as const;
export type GroundType = (typeof GroundType)[keyof typeof GroundType];

/** Must match the row order of the terrain atlas (src/assets/terrain.json). */
export const GROUND_NAMES: readonly string[] = ['grass', 'forest', 'dry', 'sand', 'rock', 'snow', 'tundra', 'mud', 'water', 'path', 'cobble', 'soil'];

const BY_BIOME: Record<Biome, GroundType> = {
  [Biome.DeepOcean]: GroundType.Water,
  [Biome.Ocean]: GroundType.Water,
  [Biome.Lake]: GroundType.Water,
  [Biome.River]: GroundType.Water,
  [Biome.Beach]: GroundType.Sand,
  [Biome.Desert]: GroundType.Sand,
  [Biome.Savanna]: GroundType.Dry,
  [Biome.Grassland]: GroundType.Grass,
  [Biome.Shrubland]: GroundType.Dry,
  [Biome.TemperateForest]: GroundType.Forest,
  [Biome.Rainforest]: GroundType.Forest,
  [Biome.Taiga]: GroundType.Forest,
  [Biome.Tundra]: GroundType.Tundra,
  [Biome.Snow]: GroundType.Snow,
  [Biome.Swamp]: GroundType.Mud,
  [Biome.Rock]: GroundType.Rock,
};

export function groundForBiome(b: Biome): GroundType {
  return BY_BIOME[b];
}
