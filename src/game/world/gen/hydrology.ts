import { MinHeap, hash01 } from '@engine';
import { WaterType, type World } from '../World';
import type { WorldGenConfig } from './config';
import { DIST8, DX8, DY8 } from './fields';

/** Marks ocean: tiles below sea level that connect (4-way) to the map edge. */
export function markOcean(world: World): void {
  const { width: W, height: H, elevation, water, waterDepth, seaLevel } = world;
  const queue = new Int32Array(W * H);
  let head = 0;
  let tail = 0;
  const visit = (i: number): void => {
    if (water[i] !== WaterType.Ocean && elevation[i] < seaLevel) {
      water[i] = WaterType.Ocean;
      waterDepth[i] = seaLevel - elevation[i];
      queue[tail++] = i;
    }
  };
  for (let x = 0; x < W; x++) {
    visit(x);
    visit((H - 1) * W + x);
  }
  for (let y = 0; y < H; y++) {
    visit(y * W);
    visit(y * W + W - 1);
  }
  while (head < tail) {
    const i = queue[head++];
    const x = i % W;
    const y = (i - x) / W;
    if (x > 0) visit(i - 1);
    if (x < W - 1) visit(i + 1);
    if (y > 0) visit(i - W);
    if (y < H - 1) visit(i + W);
  }
}

/**
 * Lakes, drainage and rivers.
 * 1. Priority-flood fills depressions; deep enough filled areas become lakes.
 * 2. Every land tile drains to its steepest lower neighbour on the filled surface.
 * 3. Rain (based on moisture) accumulates downstream; high flow becomes river.
 */
export function generateHydrology(world: World, cfg: WorldGenConfig): void {
  const { width: W, height: H, elevation, water, waterDepth, flow, moisture, seaLevel } = world;
  const n = W * H;
  const EPS = 1e-5;

  // --- 1. depression filling (Barnes et al. priority-flood + epsilon) ---
  const filled = Float64Array.from(elevation);
  const closed = new Uint8Array(n);
  const heap = new MinHeap(4096);

  for (let i = 0; i < n; i++) {
    const x = i % W;
    const y = (i - x) / W;
    if (water[i] === WaterType.Ocean) {
      filled[i] = seaLevel;
      closed[i] = 1;
      // Only ocean tiles that touch land need to seed the flood.
      for (let k = 0; k < 4; k++) {
        const nx = x + DX8[k];
        const ny = y + DY8[k];
        if (nx >= 0 && ny >= 0 && nx < W && ny < H && water[ny * W + nx] !== WaterType.Ocean) {
          heap.push(i, seaLevel);
          break;
        }
      }
    } else if (x === 0 || y === 0 || x === W - 1 || y === H - 1) {
      closed[i] = 1;
      heap.push(i, filled[i]);
    }
  }

  while (heap.size > 0) {
    const c = heap.pop();
    const cx = c % W;
    const cy = (c - cx) / W;
    for (let k = 0; k < 8; k++) {
      const nx = cx + DX8[k];
      const ny = cy + DY8[k];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      if (closed[j]) continue;
      closed[j] = 1;
      // Slightly random slope across filled flats, so drainage paths there wander instead of running straight.
      filled[j] = Math.max(elevation[j], filled[c] + EPS * (0.1 + 2 * hash01(nx, ny, 0x51ed)));
      heap.push(j, filled[j]);
    }
  }

  markLakes(world, cfg, filled);

  // --- 2. receivers (steepest descent on the filled surface) ---
  const receiver = new Int32Array(n).fill(-1);
  const land: number[] = [];
  for (let i = 0; i < n; i++) {
    if (water[i] === WaterType.Ocean) continue;
    land.push(i);
    const x = i % W;
    const y = (i - x) / W;
    let best = -1;
    let bestSlope = 0;
    for (let k = 0; k < 8; k++) {
      const nx = x + DX8[k];
      const ny = y + DY8[k];
      if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
      const j = ny * W + nx;
      const slope = (filled[i] - filled[j]) / DIST8[k];
      if (slope > bestSlope) {
        bestSlope = slope;
        best = j;
      }
    }
    receiver[i] = best;
  }
  world.downstream.set(receiver);

  // --- 3. flow accumulation, highest tiles first ---
  land.sort((a, b) => filled[b] - filled[a]);
  for (const i of land) flow[i] += 0.2 + moisture[i];
  for (const i of land) {
    const r = receiver[i];
    if (r >= 0) flow[r] += flow[i];
  }

  markRivers(world, cfg, receiver, filled);

  for (let i = 0; i < n; i++) {
    if (water[i] === WaterType.River) waterDepth[i] = 0.002 + Math.min(0.02, Math.log1p(flow[i]) * 0.001);
  }
}

/** Filled depressions that are deep and large enough become lakes. */
function markLakes(world: World, cfg: WorldGenConfig, filled: Float64Array): void {
  const { width: W, height: H, elevation, water, waterDepth } = world;
  const n = W * H;
  const candidate = new Uint8Array(n);
  for (let i = 0; i < n; i++) {
    if (water[i] === WaterType.None && filled[i] - elevation[i] > cfg.lakeMinDepth) candidate[i] = 1;
  }

  const seen = new Uint8Array(n);
  const component: number[] = [];
  for (let start = 0; start < n; start++) {
    if (!candidate[start] || seen[start]) continue;
    component.length = 0;
    component.push(start);
    seen[start] = 1;
    for (let c = 0; c < component.length; c++) {
      const i = component[c];
      const x = i % W;
      const y = (i - x) / W;
      for (let k = 0; k < 4; k++) {
        const nx = x + DX8[k];
        const ny = y + DY8[k];
        if (nx < 0 || ny < 0 || nx >= W || ny >= H) continue;
        const j = ny * W + nx;
        if (candidate[j] && !seen[j]) {
          seen[j] = 1;
          component.push(j);
        }
      }
    }
    if (component.length < cfg.lakeMinSize) continue;

    // Big basins only fill their lowest part (like a lake that evaporates before it overflows).
    const maxSize = Math.max(cfg.lakeMinSize, Math.floor(cfg.lakeMaxFraction * n));
    if (component.length > maxSize) {
      component.sort((a, b) => elevation[a] - elevation[b]);
      const level = elevation[component[maxSize]];
      for (let c = 0; c < maxSize; c++) {
        const i = component[c];
        water[i] = WaterType.Lake;
        waterDepth[i] = Math.max(0.001, level - elevation[i]);
      }
      continue;
    }
    for (const i of component) {
      water[i] = WaterType.Lake;
      waterDepth[i] = filled[i] - elevation[i];
    }
  }
}

function markRivers(world: World, cfg: WorldGenConfig, receiver: Int32Array, filled: Float64Array): void {
  const { width: W, height: H, water, flow } = world;
  const n = water.length;

  const sources: number[] = [];
  for (let i = 0; i < n; i++) {
    if (water[i] === WaterType.None && flow[i] >= cfg.riverThreshold) {
      water[i] = WaterType.River;
      sources.push(i);
    }
  }

  const makeRiver = (j: number): void => {
    if (water[j] === WaterType.None) water[j] = WaterType.River;
  };

  for (const i of sources) {
    const r = receiver[i];
    if (r < 0) continue;
    const x = i % W;
    const y = (i - x) / W;
    const rx = r % W;
    const ry = (r - rx) / W;

    // Diagonal step: fill one orthogonal tile so the river stays connected edge-to-edge.
    if (rx !== x && ry !== y) {
      const a = y * W + rx;
      const b = ry * W + x;
      const aWet = water[a] !== WaterType.None;
      const bWet = water[b] !== WaterType.None;
      if (!aWet && !bWet) makeRiver(filled[a] <= filled[b] ? a : b);
    }

    // Main streams get wider with flow: radius 1 above the threshold, radius 2 at 4× the threshold.
    const radius = flow[i] >= cfg.wideRiverThreshold * 4 ? 2 : flow[i] >= cfg.wideRiverThreshold ? 1 : 0;
    for (let dy = -radius; dy <= radius; dy++) {
      for (let dx = -radius; dx <= radius; dx++) {
        if (dx * dx + dy * dy > radius * radius) continue;
        const nx = x + dx;
        const ny = y + dy;
        if (nx >= 0 && ny >= 0 && nx < W && ny < H) makeRiver(ny * W + nx);
      }
    }
  }
}
