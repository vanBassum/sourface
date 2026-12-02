import { clamp01, hash01 } from '@engine';
import { WaterType, type World } from '../world/World';
import type { Biome } from '../world/Biome';
import {
  BIOME_COLORS,
  BIOME_SPECKS,
  LAKE_DEEP,
  LAKE_SHALLOW,
  OCEAN_DEEP,
  OCEAN_SHALLOW,
  RIVER,
  type RGB,
} from './palette';

/** Which data layer(s) drive the tile colours. */
export const ViewMode = {
  Terrain: 0,
  Biomes: 1,
  Elevation: 2,
  Temperature: 3,
  Moisture: 4,
  Flow: 5,
} as const;
export type ViewMode = (typeof ViewMode)[keyof typeof ViewMode];

export const VIEW_MODE_NAMES: readonly string[] = ['Terrain', 'Biomes', 'Elevation', 'Temperature', 'Moisture', 'Flow'];

type Stop = readonly [number, number, number, number];

const ELEVATION_STOPS: readonly Stop[] = [
  [0.0, 70, 120, 90],
  [0.25, 140, 170, 90],
  [0.5, 190, 170, 110],
  [0.75, 140, 110, 90],
  [1.0, 250, 250, 250],
];
const TEMPERATURE_STOPS: readonly Stop[] = [
  [0.0, 40, 70, 200],
  [0.35, 120, 200, 230],
  [0.55, 240, 240, 180],
  [0.75, 240, 150, 60],
  [1.0, 190, 30, 30],
];
const MOISTURE_STOPS: readonly Stop[] = [
  [0.0, 200, 160, 100],
  [0.4, 190, 200, 110],
  [0.7, 60, 160, 110],
  [1.0, 30, 70, 170],
];
const FLOW_STOPS: readonly Stop[] = [
  [0.0, 20, 20, 24],
  [0.5, 40, 90, 140],
  [0.8, 80, 190, 230],
  [1.0, 240, 255, 255],
];

/** Writes RGBA8 colours for every tile into `out` (length = width * height * 4). */
export function colorizeWorld(world: World, mode: ViewMode, out: Uint8Array): void {
  switch (mode) {
    case ViewMode.Terrain:
      return colorTerrain(world, out, true);
    case ViewMode.Biomes:
      return colorTerrain(world, out, false);
    case ViewMode.Elevation:
      return colorLayer(world, out, (i) => (world.elevation[i] - world.seaLevel) / (1 - world.seaLevel), ELEVATION_STOPS, true);
    case ViewMode.Temperature:
      return colorLayer(world, out, (i) => world.temperature[i], TEMPERATURE_STOPS, true);
    case ViewMode.Moisture:
      return colorLayer(world, out, (i) => world.moisture[i], MOISTURE_STOPS, true);
    case ViewMode.Flow: {
      let max = 1;
      for (let i = 0; i < world.flow.length; i++) if (world.flow[i] > max) max = world.flow[i];
      const lmax = Math.log1p(max);
      return colorLayer(world, out, (i) => Math.log1p(world.flow[i]) / lmax, FLOW_STOPS, false);
    }
  }
}

/** Full look: biome colours, vegetation specks, hill shading and water depth. */
function colorTerrain(world: World, out: Uint8Array, detailed: boolean): void {
  const { width: W, height: H, elevation, water, waterDepth, biome } = world;
  const rgb: [number, number, number] = [0, 0, 0];

  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const w = water[i];
      let shade = 1;

      if (!detailed) {
        set(rgb, BIOME_COLORS[biome[i]]);
      } else if (w === WaterType.Ocean) {
        // Fade to deep ocean towards the map border so the world blends into the outside colour.
        const border = Math.min(x, y, W - 1 - x, H - 1 - y);
        const depthT = Math.sqrt(clamp01(waterDepth[i] / 0.3));
        mix(rgb, OCEAN_SHALLOW, OCEAN_DEEP, Math.max(depthT, 1 - border / 48));
        shade = 1 + (hash01(x, y, 3) - 0.5) * 0.04;
      } else if (w === WaterType.Lake) {
        mix(rgb, LAKE_SHALLOW, LAKE_DEEP, Math.sqrt(clamp01(waterDepth[i] / 0.06)));
        shade = 1 + (hash01(x, y, 3) - 0.5) * 0.04;
      } else if (w === WaterType.River) {
        set(rgb, RIVER);
        shade = 1 + (hash01(x, y, 3) - 0.5) * 0.05;
      } else {
        set(rgb, BIOME_COLORS[biome[i]]);
        applySpeck(rgb, biome[i] as Biome, x, y);
        shade = hillShade(elevation, W, H, x, y) * (1 + (hash01(x, y, 7) - 0.5) * 0.07);
      }

      const o = i * 4;
      out[o] = clampByte(rgb[0] * shade);
      out[o + 1] = clampByte(rgb[1] * shade);
      out[o + 2] = clampByte(rgb[2] * shade);
      out[o + 3] = 255;
    }
  }
}

/** Single scalar layer through a colour ramp; optionally ocean drawn dark so land reads clearly. */
function colorLayer(
  world: World,
  out: Uint8Array,
  value: (i: number) => number,
  stops: readonly Stop[],
  dimOcean: boolean,
): void {
  const { width: W, height: H, elevation, water } = world;
  const rgb: [number, number, number] = [0, 0, 0];
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      let shade = 1;
      if (dimOcean && water[i] === WaterType.Ocean) {
        set(rgb, [28, 34, 44]);
      } else {
        gradient(rgb, stops, clamp01(value(i)));
        if (water[i] === WaterType.None) shade = hillShade(elevation, W, H, x, y);
      }
      const o = i * 4;
      out[o] = clampByte(rgb[0] * shade);
      out[o + 1] = clampByte(rgb[1] * shade);
      out[o + 2] = clampByte(rgb[2] * shade);
      out[o + 3] = 255;
    }
  }
}

const LIGHT = (() => {
  const l = [-1, -1, 1.4];
  const len = Math.hypot(l[0], l[1], l[2]);
  return [l[0] / len, l[1] / len, l[2] / len];
})();
const HILL_EXAGGERATION = 30;

/** Lambert shading from the elevation slope, light from the top-left. Flat ground = 1. */
function hillShade(e: Float32Array, W: number, H: number, x: number, y: number): number {
  const xl = x > 0 ? x - 1 : x;
  const xr = x < W - 1 ? x + 1 : x;
  const yu = y > 0 ? y - 1 : y;
  const yd = y < H - 1 ? y + 1 : y;
  const dzdx = ((e[y * W + xr] - e[y * W + xl]) / Math.max(1, xr - xl)) * HILL_EXAGGERATION;
  const dzdy = ((e[yd * W + x] - e[yu * W + x]) / Math.max(1, yd - yu)) * HILL_EXAGGERATION;
  const len = Math.hypot(dzdx, dzdy, 1);
  const dot = (-dzdx * LIGHT[0] - dzdy * LIGHT[1] + LIGHT[2]) / len;
  const flat = LIGHT[2];
  return Math.max(0.55, Math.min(1.35, 1 + (dot - flat) * 1.1));
}

function applySpeck(rgb: [number, number, number], b: Biome, x: number, y: number): void {
  const specks = BIOME_SPECKS[b];
  if (!specks) return;
  let r = hash01(x, y, 11);
  for (const s of specks) {
    if (r < s.chance) {
      set(rgb, s.color);
      return;
    }
    r -= s.chance;
  }
}

function gradient(out: [number, number, number], stops: readonly Stop[], t: number): void {
  for (let k = 1; k < stops.length; k++) {
    const b = stops[k];
    if (t <= b[0] || k === stops.length - 1) {
      const a = stops[k - 1];
      const f = clamp01((t - a[0]) / (b[0] - a[0]));
      out[0] = a[1] + (b[1] - a[1]) * f;
      out[1] = a[2] + (b[2] - a[2]) * f;
      out[2] = a[3] + (b[3] - a[3]) * f;
      return;
    }
  }
}

function set(out: [number, number, number], c: RGB): void {
  out[0] = c[0];
  out[1] = c[1];
  out[2] = c[2];
}

function mix(out: [number, number, number], a: RGB, b: RGB, t: number): void {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
}

function clampByte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}
