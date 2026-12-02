/** Tiny software raster for authoring pixel art in code. */

export type RGBA = readonly [number, number, number, number];
export type Ramp = readonly RGBA[];

export function hex(h: string, a = 255): RGBA {
  const v = Number.parseInt(h.replace('#', ''), 16);
  return [(v >> 16) & 255, (v >> 8) & 255, v & 255, a];
}

export function ramp(...hexes: string[]): Ramp {
  return hexes.map((h) => hex(h));
}

export const clamp = (v: number, lo: number, hi: number): number => (v < lo ? lo : v > hi ? hi : v);

const BAYER4 = [0, 8, 2, 10, 12, 4, 14, 6, 3, 11, 1, 9, 15, 7, 13, 5];

/** Ordered-dither threshold in (0, 1) for pixel (x, y). */
export function bayer(x: number, y: number): number {
  return (BAYER4[(y & 3) * 4 + (x & 3)] + 0.5) / 16;
}

/** Picks a ramp colour for light level `l` (0 dark .. 1 bright) with ordered dithering. */
export function shadeRamp(r: Ramp, l: number, x: number, y: number, dither = 0.8, noise = 0): RGBA {
  const v = clamp(l, 0, 1) * (r.length - 1) + (bayer(x, y) - 0.5) * dither + noise;
  return r[clamp(Math.round(v), 0, r.length - 1)];
}

export class Img {
  readonly w: number;
  readonly h: number;
  readonly data: Uint8ClampedArray;

  constructor(w: number, h: number) {
    this.w = w;
    this.h = h;
    this.data = new Uint8ClampedArray(w * h * 4);
  }

  inside(x: number, y: number): boolean {
    return x >= 0 && y >= 0 && x < this.w && y < this.h;
  }

  alpha(x: number, y: number): number {
    return this.inside(x, y) ? this.data[(y * this.w + x) * 4 + 3] : 0;
  }

  get(x: number, y: number): RGBA {
    const o = (y * this.w + x) * 4;
    const d = this.data;
    return [d[o], d[o + 1], d[o + 2], d[o + 3]];
  }

  set(x: number, y: number, c: RGBA): void {
    x = Math.floor(x);
    y = Math.floor(y);
    if (!this.inside(x, y)) return;
    const o = (y * this.w + x) * 4;
    this.data[o] = c[0];
    this.data[o + 1] = c[1];
    this.data[o + 2] = c[2];
    this.data[o + 3] = c[3];
  }

  /** Sets a pixel with wrap-around (for tileable textures). */
  setWrap(x: number, y: number, c: RGBA): void {
    this.set(((Math.floor(x) % this.w) + this.w) % this.w, ((Math.floor(y) % this.h) + this.h) % this.h, c);
  }

  /** Alpha-over blend. */
  blend(x: number, y: number, c: RGBA): void {
    x = Math.floor(x);
    y = Math.floor(y);
    if (!this.inside(x, y)) return;
    const o = (y * this.w + x) * 4;
    const d = this.data;
    const a = c[3] / 255;
    const da = d[o + 3] / 255;
    const outA = a + da * (1 - a);
    if (outA <= 0) return;
    for (let k = 0; k < 3; k++) d[o + k] = (c[k] * a + d[o + k] * da * (1 - a)) / outA;
    d[o + 3] = outA * 255;
  }

  fill(c: RGBA): void {
    for (let y = 0; y < this.h; y++) for (let x = 0; x < this.w; x++) this.set(x, y, c);
  }

  /** Draws `src` over this image at (dx, dy). */
  draw(src: Img, dx = 0, dy = 0): void {
    for (let y = 0; y < src.h; y++) {
      for (let x = 0; x < src.w; x++) {
        const c = src.get(x, y);
        if (c[3] > 0) this.blend(x + dx, y + dy, c);
      }
    }
  }

  /** Copies `src` into this image at (dx, dy), replacing pixels. */
  copy(src: Img, dx: number, dy: number): void {
    for (let y = 0; y < src.h; y++) for (let x = 0; x < src.w; x++) this.set(x + dx, y + dy, src.get(x, y));
  }
}

/** Soft drop shadow ellipse. */
export function shadow(img: Img, cx: number, cy: number, rx: number, ry: number, alpha = 80): void {
  for (let y = Math.floor(cy - ry); y <= Math.ceil(cy + ry); y++) {
    for (let x = Math.floor(cx - rx); x <= Math.ceil(cx + rx); x++) {
      const dx = (x + 0.5 - cx) / rx;
      const dy = (y + 0.5 - cy) / ry;
      if (dx * dx + dy * dy <= 1) img.blend(x, y, [18, 24, 30, alpha]);
    }
  }
}

/**
 * Darkens the silhouette edge of a layer: edge pixels facing down/right get the darkest ramp colour,
 * edges facing up/left one step lighter. Classic pixel-art "selective outline".
 */
export function outlineLayer(img: Img, r: Ramp): void {
  const edges: [number, number, RGBA][] = [];
  for (let y = 0; y < img.h; y++) {
    for (let x = 0; x < img.w; x++) {
      if (img.alpha(x, y) < 128) continue;
      const downRight = img.alpha(x + 1, y) < 128 || img.alpha(x, y + 1) < 128;
      const upLeft = img.alpha(x - 1, y) < 128 || img.alpha(x, y - 1) < 128;
      if (downRight) edges.push([x, y, r[0]]);
      else if (upLeft) edges.push([x, y, r[Math.min(1, r.length - 1)]]);
    }
  }
  for (const [x, y, c] of edges) img.set(x, y, c);
}

/** Plots a 1px line (Bresenham). */
export function line(img: Img, x0: number, y0: number, x1: number, y1: number, c: RGBA | ((x: number, y: number) => RGBA)): void {
  x0 = Math.round(x0);
  y0 = Math.round(y0);
  x1 = Math.round(x1);
  y1 = Math.round(y1);
  const dx = Math.abs(x1 - x0);
  const dy = -Math.abs(y1 - y0);
  const sx = x0 < x1 ? 1 : -1;
  const sy = y0 < y1 ? 1 : -1;
  let err = dx + dy;
  for (;;) {
    img.set(x0, y0, typeof c === 'function' ? c(x0, y0) : c);
    if (x0 === x1 && y0 === y1) return;
    const e2 = 2 * err;
    if (e2 >= dy) {
      err += dy;
      x0 += sx;
    }
    if (e2 <= dx) {
      err += dx;
      y0 += sy;
    }
  }
}
