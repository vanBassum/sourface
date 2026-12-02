import { Rng, SimplexNoise2D, clamp, fbm, ridged, smoothstep } from '@engine';
import type { World } from '../World';
import type { WorldGenConfig } from './config';

/**
 * Fills `world.elevation` in three parts:
 * 1. Large warped continents; the sea threshold is absolute, so the ocean share varies per seed.
 * 2. Gentle rolling hills on land.
 * 3. A few dominant mountain ranges, each grown as a wandering ridge line across land.
 */
export function generateElevation(world: World, cfg: WorldGenConfig, rng: Rng): void {
  const { width: W, height: H } = world;
  const n = W * H;
  const scale = Math.max(W, H);

  const landness = continentField(W, H, cfg, rng);
  const hillsNoise = new SimplexNoise2D(rng.fork('hills'));
  const mountains = mountainField(W, H, landness, cfg, rng.fork('ranges'));

  // Raw height: negative = sea, positive = land.
  const raw = new Float32Array(n);
  let minRaw = 0;
  let maxRaw = 0;
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const i = y * W + x;
      const l = landness[i];
      let h = l;
      if (l > 0) {
        const hills = (fbm(hillsNoise, x / scale, y / scale, { octaves: 4, frequency: 6 }) * 0.5 + 0.5) * cfg.hillAmount;
        h += hills * smoothstep(0, 0.05, l) + mountains[i];
      }
      raw[i] = h;
      if (h < minRaw) minRaw = h;
      if (h > maxRaw) maxRaw = h;
    }
  }

  // Map to 0..1 with sea level fixed. Peaks are scaled by a floor so flat worlds don't get stretched.
  const sea = cfg.seaLevel;
  const landTop = Math.max(maxRaw, cfg.mountainHeight * 0.9);
  const out = world.elevation;
  for (let i = 0; i < n; i++) {
    const h = raw[i];
    out[i] = h < 0 ? sea * (1 - h / Math.min(-1e-6, minRaw)) : sea + (1 - sea) * Math.pow(Math.min(1, h / landTop), cfg.landExponent);
  }
}

/** Continent shape relative to the sea threshold: > 0 is land. */
function continentField(W: number, H: number, cfg: WorldGenConfig, rng: Rng): Float32Array {
  const scale = Math.max(W, H);
  const continent = new SimplexNoise2D(rng.fork('continent'));
  const warpX = new SimplexNoise2D(rng.fork('warpX'));
  const warpY = new SimplexNoise2D(rng.fork('warpY'));

  const field = new Float32Array(W * H);
  for (let y = 0; y < H; y++) {
    for (let x = 0; x < W; x++) {
      const nx = x / scale;
      const ny = y / scale;
      const wx = nx + cfg.warpStrength * fbm(warpX, nx, ny, { octaves: 3, frequency: 1.2 });
      const wy = ny + cfg.warpStrength * fbm(warpY, nx, ny, { octaves: 3, frequency: 1.2 });
      let h = fbm(continent, wx, wy, { octaves: 6, frequency: cfg.continentFrequency, gain: 0.48 }) * 0.5 + 0.5;

      // Push the map border under water so the world is surrounded by sea. The soft falloff uses
      // warped coordinates so coastlines don't trace the square map; a hard one guarantees sea at the edge.
      const soft = edgeDistance((wx * scale) / (W - 1), (wy * scale) / (H - 1), 0.3);
      const hard = edgeDistance(x / (W - 1), y / (H - 1), 0.5);
      h -= smoothstep(0.68, 1.1, soft) * cfg.edgeFalloff + smoothstep(0.88, 1.0, hard) * 0.5;
      field[y * W + x] = h;
    }
  }

  // Absolute threshold, only clamped so the ocean share stays within sane bounds.
  const sorted = Float32Array.from(field).sort();
  const at = (f: number) => sorted[Math.min(sorted.length - 1, Math.floor(f * sorted.length))];
  const threshold = clamp(cfg.seaThreshold, at(cfg.minOceanFraction), at(cfg.maxOceanFraction));
  for (let i = 0; i < field.length; i++) field[i] -= threshold;
  return field;
}

/**
 * Distance from the map centre for normalized coords (0..1): 0 = centre, 1 = edge.
 * `squareness` blends a round (0) and a square (1) shape.
 */
function edgeDistance(u: number, v: number, squareness: number): number {
  const dx = 2 * u - 1;
  const dy = 2 * v - 1;
  return squareness * Math.max(Math.abs(dx), Math.abs(dy)) + (1 - squareness) * Math.hypot(dx, dy);
}

interface Range {
  xs: number[];
  ys: number[];
  peak: number;
  width: number;
}

/** Grows a few ridge lines over land and turns them into a mountain height field. */
function mountainField(W: number, H: number, landness: Float32Array, cfg: WorldGenConfig, rng: Rng): Float32Array {
  const scale = Math.max(W, H);
  const out = new Float32Array(W * H);
  const detail = new SimplexNoise2D(rng.fork('detail'));
  const isLand = (x: number, y: number, margin: number): boolean => {
    const ix = Math.round(x);
    const iy = Math.round(y);
    return ix >= 0 && iy >= 0 && ix < W && iy < H && landness[iy * W + ix] > margin;
  };

  const ranges: Range[] = [];
  const count = rng.int(cfg.mountainRanges[0], cfg.mountainRanges[1] + 1);
  for (let r = 0; r < count; r++) {
    // Start somewhere well inland.
    let sx = -1;
    let sy = -1;
    for (let attempt = 0; attempt < 200; attempt++) {
      const x = rng.range(0, W);
      const y = rng.range(0, H);
      if (isLand(x, y, 0.06)) {
        sx = x;
        sy = y;
        break;
      }
    }
    if (sx < 0) continue;

    // Walk in both directions from the start with a slowly turning heading.
    const length = rng.range(cfg.mountainLength[0], cfg.mountainLength[1]) * scale;
    const step = scale / 96;
    const heading = rng.range(0, Math.PI * 2);
    const halves = [heading, heading + Math.PI].map((h0) => {
      const xs: number[] = [];
      const ys: number[] = [];
      let x = sx;
      let y = sy;
      let h = h0;
      let turn = 0;
      for (let walked = 0; walked < length / 2; walked += step) {
        turn = turn * 0.8 + rng.range(-0.12, 0.12);
        h += turn;
        x += Math.cos(h) * step;
        y += Math.sin(h) * step;
        if (!isLand(x, y, 0.01)) break;
        xs.push(x);
        ys.push(y);
      }
      return { xs, ys };
    });
    const xs = [...halves[1].xs.reverse(), sx, ...halves[0].xs];
    const ys = [...halves[1].ys.reverse(), sy, ...halves[0].ys];
    if (xs.length < 6) continue;
    ranges.push({
      xs,
      ys,
      peak: cfg.mountainHeight * rng.range(0.7, 1.0),
      width: cfg.mountainWidth * scale * rng.range(0.75, 1.3),
    });
  }

  for (const range of ranges) {
    const { xs, ys, peak, width } = range;
    const reach = width * 3;
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;
    for (let k = 0; k < xs.length; k++) {
      minX = Math.min(minX, xs[k]);
      maxX = Math.max(maxX, xs[k]);
      minY = Math.min(minY, ys[k]);
      maxY = Math.max(maxY, ys[k]);
    }
    const x0 = Math.max(0, Math.floor(minX - reach));
    const x1 = Math.min(W - 1, Math.ceil(maxX + reach));
    const y0 = Math.max(0, Math.floor(minY - reach));
    const y1 = Math.min(H - 1, Math.ceil(maxY + reach));
    const segs = xs.length - 1;

    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        // Nearest point on the ridge polyline, with its position along the range (0..1).
        let best = Infinity;
        let bestT = 0;
        for (let k = 0; k < segs; k++) {
          const ax = xs[k];
          const ay = ys[k];
          const bx = xs[k + 1] - ax;
          const by = ys[k + 1] - ay;
          const len2 = bx * bx + by * by || 1;
          const u = clamp(((x - ax) * bx + (y - ay) * by) / len2, 0, 1);
          const px = ax + bx * u - x;
          const py = ay + by * u - y;
          const d2 = px * px + py * py;
          if (d2 < best) {
            best = d2;
            bestT = (k + u) / segs;
          }
        }
        const d = Math.sqrt(best);
        if (d > reach) continue;

        // Bell-shaped cross-section, tapered at the range ends, broken up by ridged detail.
        const taper = Math.sqrt(Math.sin(Math.PI * bestT));
        const nx = x / scale;
        const ny = y / scale;
        const rough = ridged(detail, nx, ny, { octaves: 5, frequency: 9 });
        const wobble = 1 + 0.35 * fbm(detail, nx * 3 + 50, ny * 3, { octaves: 2, frequency: 4 });
        const profile = Math.exp(-((d / (width * wobble)) ** 2));
        const h = peak * taper * profile * (0.45 + 0.55 * rough);
        const i = y * W + x;
        if (h > out[i]) out[i] = h;
      }
    }
  }
  return out;
}
