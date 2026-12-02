import { Biome } from '../world/Biome';

export type RGB = readonly [number, number, number];

/** Base colour per biome id (0..255). */
export const BIOME_COLORS: readonly RGB[] = (() => {
  const c: RGB[] = [];
  c[Biome.DeepOcean] = [22, 52, 92];
  c[Biome.Ocean] = [42, 92, 142];
  c[Biome.Lake] = [52, 112, 160];
  c[Biome.River] = [62, 128, 178];
  c[Biome.Beach] = [222, 206, 150];
  c[Biome.Desert] = [214, 184, 120];
  c[Biome.Savanna] = [182, 172, 92];
  c[Biome.Grassland] = [118, 168, 78];
  c[Biome.Shrubland] = [146, 150, 96];
  c[Biome.TemperateForest] = [62, 120, 58];
  c[Biome.Rainforest] = [36, 104, 52];
  c[Biome.Taiga] = [62, 98, 78];
  c[Biome.Tundra] = [160, 156, 120];
  c[Biome.Snow] = [236, 240, 244];
  c[Biome.Swamp] = [78, 96, 62];
  c[Biome.Rock] = [124, 118, 112];
  return c;
})();

/** Fixed colours of man-made grounds, by ground name (natural grounds take the biome colour). */
export const GROUND_COLORS: Readonly<Record<string, RGB>> = {
  path: [184, 154, 106],
  cobble: [152, 147, 138],
  soil: [110, 78, 52],
};

/** Villages on the world map. */
export const VILLAGE_MARK: RGB = [176, 104, 78];

export const OCEAN_SHALLOW: RGB = [74, 150, 186];
export const OCEAN_DEEP: RGB = [16, 40, 78];
export const LAKE_SHALLOW: RGB = [84, 150, 184];
export const LAKE_DEEP: RGB = [36, 84, 132];
export const RIVER: RGB = [66, 136, 186];

/** Small decorative "specks" that hint at vegetation on top of a biome. */
export interface Speck {
  chance: number;
  color: RGB;
}

export const BIOME_SPECKS: Partial<Record<Biome, readonly Speck[]>> = {
  [Biome.Grassland]: [
    { chance: 0.012, color: [236, 214, 92] },
    { chance: 0.008, color: [226, 128, 150] },
    { chance: 0.006, color: [240, 240, 232] },
    { chance: 0.05, color: [84, 140, 60] },
  ],
  [Biome.TemperateForest]: [
    { chance: 0.35, color: [42, 92, 44] },
    { chance: 0.05, color: [92, 146, 70] },
  ],
  [Biome.Rainforest]: [
    { chance: 0.4, color: [24, 80, 40] },
    { chance: 0.06, color: [60, 130, 60] },
  ],
  [Biome.Taiga]: [
    { chance: 0.38, color: [38, 72, 58] },
    { chance: 0.04, color: [200, 210, 214] },
  ],
  [Biome.Shrubland]: [{ chance: 0.15, color: [112, 120, 70] }],
  [Biome.Savanna]: [
    { chance: 0.04, color: [92, 120, 56] },
    { chance: 0.08, color: [196, 180, 104] },
  ],
  [Biome.Desert]: [
    { chance: 0.006, color: [96, 130, 72] },
    { chance: 0.08, color: [224, 196, 136] },
  ],
  [Biome.Tundra]: [{ chance: 0.12, color: [176, 180, 160] }],
  [Biome.Swamp]: [
    { chance: 0.2, color: [62, 84, 70] },
    { chance: 0.1, color: [70, 100, 110] },
  ],
  [Biome.Rock]: [{ chance: 0.15, color: [104, 98, 94] }],
};
