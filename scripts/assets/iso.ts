/**
 * A tiny 3D rasterizer for isometric pixel art.
 *
 * Models are built from flat faces in art pixels: X runs east (to the lower right on screen), Y south (to the
 * lower left), Z up. The projection is the game's 2:1 isometric view:
 *   screen x = X − Y,  screen y = (X + Y) / 2 − Z,
 * so one local tile (16 art pixels) is a diamond 32 pixels wide and 16 high. Points along (1, 1, 1) land on the
 * same pixel; the one with the largest X + Y + Z is nearest, which is what the depth buffer keeps.
 * The depth of every pixel goes into the sprite too, so the game can sort buildings against people per pixel.
 */
import { type RGBA, Img, outlineLayer, type Ramp } from './raster.ts';
import type { Sprite } from './sprites.ts';

export type V3 = readonly [number, number, number];

/**
 * Colour of a face at face pixel (u, v): u along the face's first edge (0..U-1), v along its second (0..V-1);
 * `p` is the model point (art pixels). Null leaves the pixel empty.
 */
export type FaceShader = (u: number, v: number, U: number, V: number, p: V3) => RGBA | null;

/**
 * One face as drawn (already turned), with its colour per face pixel, for the editor's 3D viewer.
 * `texels` is U×V RGBA, row v, column u; a fully transparent texel is a hole in the face.
 */
export interface IsoFace {
  o: V3;
  a: V3;
  b: V3;
  tri: boolean;
  U: number;
  V: number;
  texels: Uint8ClampedArray;
}

const MARGIN = 160;
const SIZE = 2 * MARGIN;

/**
 * How bright each way a face can face is lit (sun from the south-west, high up). Models bake these into their
 * colours; a turned model is relit by the ratio between where a face looks after the turn and before it.
 */
export const LIGHT = { top: 1.08, south: 1, east: 0.76, north: 0.58, west: 0.9 } as const;

/** Light on a face with (unit) normal n. */
export function faceLight(n: V3): number {
  return n[2] * n[2] * LIGHT.top + n[0] * n[0] * (n[0] > 0 ? LIGHT.east : LIGHT.west) + n[1] * n[1] * (n[1] > 0 ? LIGHT.south : LIGHT.north);
}

/** Unit normal of the face spanned by a and b, on the side facing up (or towards the viewer for upright faces). */
export function normalOf(a: V3, b: V3): V3 {
  const n: V3 = [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
  const l = Math.hypot(n[0], n[1], n[2]) || 1;
  const k = n[2] < -1e-6 || (Math.abs(n[2]) <= 1e-6 && n[0] + n[1] < 0) ? -l : l;
  return [n[0] / k, n[1] / k, n[2] / k];
}

/** A model point turned a quarter `turn` times about the vertical: turn 1 brings the front (south) round to the east. */
export function turned(p: V3, turn: number): V3 {
  switch (turn & 3) {
    case 1:
      return [p[1], -p[0], p[2]];
    case 2:
      return [-p[0], -p[1], p[2]];
    case 3:
      return [-p[1], p[0], p[2]];
    default:
      return p;
  }
}

export class IsoCanvas {
  readonly img = new Img(SIZE, SIZE);
  /** Depth (X + Y + Z) per pixel; -Infinity where nothing was drawn. */
  readonly depth = new Float32Array(SIZE * SIZE).fill(-Infinity);
  /** Which face each pixel shows (for outlines between faces). */
  readonly face = new Int32Array(SIZE * SIZE).fill(-1);
  private faces = 0;
  /** Quarter turns the whole model is drawn with (see `turned`). */
  readonly turn: number;
  /**
   * When on, every face is also kept in 3D (for the editor). Off for asset generation: sampling the shaders again
   * draws extra random numbers, which would change the sprites.
   */
  static recordFaces = false;
  private readonly faces3d: IsoFace[] = [];

  constructor(turn = 0) {
    this.turn = turn & 3;
  }

  /** Screen position of a model point (the model origin lands on the canvas centre). */
  static screen(p: V3): [number, number] {
    return [p[0] - p[1] + MARGIN, (p[0] + p[1]) / 2 - p[2] + MARGIN];
  }

  /**
   * The parallelogram o + s·a + t·b (s, t in [0, 1]); or the triangle s + t ≤ 1 with `tri`.
   * The shader sees whole face pixels: u = floor(s·|a|), v = floor(t·|b|) (|a| in art pixels along the edge).
   */
  quad(o: V3, a: V3, b: V3, shader: FaceShader | RGBA, tri = false): void {
    const id = this.faces++;
    // Shaders see the model as it was made; the face is drawn (and relit) where the turn puts it.
    const to = turned(o, this.turn);
    const ta = turned(a, this.turn);
    const tb = turned(b, this.turn);
    let relight = 1;
    if (this.turn !== 0) {
      const n = normalOf(a, b);
      if (Math.abs(n[2]) > 1e-6) {
        relight = faceLight(turned(n, this.turn)) / faceLight(n);
      } else {
        // An upright face that shows after the turn is seen from outside: its outward side faces the viewer now.
        let tn = turned(n, this.turn);
        if (tn[0] + tn[1] < 0) tn = [-tn[0], -tn[1], 0];
        relight = faceLight(tn) / faceLight(turned(tn, 4 - this.turn));
      }
    }
    const [ox, oy] = IsoCanvas.screen(to);
    const ax = ta[0] - ta[1];
    const ay = (ta[0] + ta[1]) / 2 - ta[2];
    const bx = tb[0] - tb[1];
    const by = (tb[0] + tb[1]) / 2 - tb[2];
    const det = ax * by - ay * bx;
    if (Math.abs(det) < 1e-6) return;
    const xs = [ox, ox + ax, ox + bx, ox + ax + bx];
    const ys = [oy, oy + ay, oy + by, oy + ay + by];
    const x0 = Math.max(0, Math.floor(Math.min(...xs)) - 1);
    const x1 = Math.min(SIZE - 1, Math.ceil(Math.max(...xs)) + 1);
    const y0 = Math.max(0, Math.floor(Math.min(...ys)) - 1);
    const y1 = Math.min(SIZE - 1, Math.ceil(Math.max(...ys)) + 1);
    const U = Math.max(1, Math.round(Math.hypot(a[0], a[1], a[2])));
    const V = Math.max(1, Math.round(Math.hypot(b[0], b[1], b[2])));
    if (IsoCanvas.recordFaces) this.faces3d.push({ o: to, a: ta, b: tb, tri, U, V, texels: sampleFace(o, a, b, U, V, shader, relight) });
    const eps = 1e-4;
    for (let y = y0; y <= y1; y++) {
      for (let x = x0; x <= x1; x++) {
        const px = x + 0.5 - ox;
        const py = y + 0.5 - oy;
        const s = (px * by - py * bx) / det;
        const t = (ax * py - ay * px) / det;
        if (s < -eps || t < -eps || s > 1 + eps || t > 1 + eps) continue;
        if (tri && s + t > 1 + eps) continue;
        const d = to[0] + to[1] + to[2] + s * (ta[0] + ta[1] + ta[2]) + t * (tb[0] + tb[1] + tb[2]);
        const k = y * SIZE + x;
        if (d < this.depth[k] - 1e-3) continue;
        const c =
          typeof shader === 'function'
            ? shader(Math.min(U - 1, Math.floor(s * U)), Math.min(V - 1, Math.floor(t * V)), U, V, [o[0] + s * a[0] + t * b[0], o[1] + s * a[1] + t * b[1], o[2] + s * a[2] + t * b[2]])
            : shader;
        if (!c || c[3] === 0) continue;
        this.img.set(x, y, relight === 1 ? c : lit(c, relight));
        this.depth[k] = d;
        this.face[k] = id;
      }
    }
  }

  /**
   * An axis-aligned box from corner `p` (its north-west bottom corner) with size (w, d, h): top and four sides
   * (north and west only show on a turned model; without their own shaders they are the south and east ones, darker).
   */
  box(
    p: V3,
    w: number,
    d: number,
    h: number,
    shade: { top: FaceShader | RGBA; south: FaceShader | RGBA; east: FaceShader | RGBA; north?: FaceShader | RGBA; west?: FaceShader | RGBA },
  ): void {
    const [x, y, z] = p;
    // Hidden from the game's view, but the editor's 3D viewer looks at the model from all sides.
    if (this.turn !== 0 || IsoCanvas.recordFaces) {
      this.quad([x, y, z + h], [w, 0, 0], [0, 0, -h], shade.north ?? dim(shade.south, LIGHT.north / LIGHT.south));
      this.quad([x, y, z + h], [0, d, 0], [0, 0, -h], shade.west ?? dim(shade.east, LIGHT.west / LIGHT.east));
    }
    // South face: u along X (west to east), v down from the top.
    this.quad([x, y + d, z + h], [w, 0, 0], [0, 0, -h], shade.south);
    // East face: u along Y (north to south), v down from the top.
    this.quad([x + w, y, z + h], [0, d, 0], [0, 0, -h], shade.east);
    // Top: u along X, v along Y.
    this.quad([x, y, z + h], [w, 0, 0], [0, d, 0], shade.top);
  }

  /** Darkens the silhouette and, more gently, the seams where one face meets another in front of it. */
  outline(r: Ramp, seams = 0.82): void {
    const { img, face } = this;
    const seam: number[] = [];
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        const k = y * SIZE + x;
        if (face[k] < 0) continue;
        const below = y + 1 < SIZE ? face[k + SIZE] : -1;
        const right = x + 1 < SIZE ? face[k + 1] : -1;
        if ((below >= 0 && below !== face[k] && this.depth[k + SIZE] > this.depth[k] + 0.5) || (right >= 0 && right !== face[k] && this.depth[k + 1] > this.depth[k] + 0.5)) seam.push(k);
      }
    }
    for (const k of seam) {
      const c = img.get(k % SIZE, Math.floor(k / SIZE));
      img.set(k % SIZE, Math.floor(k / SIZE), [c[0] * seams, c[1] * seams, c[2] * seams, c[3]]);
    }
    outlineLayer(img, r);
  }

  /**
   * Crops to what was drawn and anchors the sprite at model point `anchor` (default the origin).
   * `shadow` darkens the ground under the model: a list of ground polygons (Z = 0, already turned), drawn behind everything.
   */
  sprite(name: string, anchor: V3 = [0, 0, 0], shadow: V3[][] = []): Sprite {
    const { img, depth } = this;
    let minX = SIZE;
    let minY = SIZE;
    let maxX = -1;
    let maxY = -1;
    const shade = new Uint8Array(SIZE * SIZE);
    for (const poly of shadow) markPolygon(poly.map((p) => IsoCanvas.screen(p)), shade);
    for (let y = 0; y < SIZE; y++) {
      for (let x = 0; x < SIZE; x++) {
        if (img.alpha(x, y) === 0 && !shade[y * SIZE + x]) continue;
        minX = Math.min(minX, x);
        maxX = Math.max(maxX, x);
        minY = Math.min(minY, y);
        maxY = Math.max(maxY, y);
      }
    }
    if (maxX < 0) throw new Error(`iso sprite ${name} is empty`);
    const w = maxX - minX + 1;
    const h = maxY - minY + 1;
    const out = new Img(w, h);
    const dep = new Float32Array(w * h).fill(Number.NaN);
    const ta = turned(anchor, this.turn);
    const [axs, ays] = IsoCanvas.screen(ta);
    const anchorDepth = ta[0] + ta[1] + ta[2];
    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const k = (y + minY) * SIZE + x + minX;
        if (img.alpha(x + minX, y + minY) > 0) {
          out.set(x, y, img.get(x + minX, y + minY));
          dep[y * w + x] = depth[k] - anchorDepth;
        } else if (shade[k]) {
          out.set(x, y, [18, 24, 30, 70]);
        }
      }
    }
    const model = IsoCanvas.recordFaces ? { faces: this.faces3d, anchor: ta } : undefined;
    return { name, img: out, ax: axs - minX, ay: ays - minY, depth: dep, model };
  }
}

/** The face's colour at the centre of each face pixel, shaded and relit as the rasterizer does it. */
function sampleFace(o: V3, a: V3, b: V3, U: number, V: number, shader: FaceShader | RGBA, relight: number): Uint8ClampedArray {
  const texels = new Uint8ClampedArray(U * V * 4);
  for (let v = 0; v < V; v++) {
    for (let u = 0; u < U; u++) {
      const s = (u + 0.5) / U;
      const t = (v + 0.5) / V;
      const c = typeof shader === 'function' ? shader(u, v, U, V, [o[0] + s * a[0] + t * b[0], o[1] + s * a[1] + t * b[1], o[2] + s * a[2] + t * b[2]]) : shader;
      if (!c || c[3] === 0) continue;
      const shaded = relight === 1 ? c : lit(c, relight);
      texels.set(shaded, (v * U + u) * 4);
    }
  }
  return texels;
}

/** Marks the pixels whose centres are inside a convex screen polygon. */
function markPolygon(pts: [number, number][], out: Uint8Array): void {
  const xs = pts.map((p) => p[0]);
  const ys = pts.map((p) => p[1]);
  for (let y = Math.max(0, Math.floor(Math.min(...ys))); y <= Math.min(SIZE - 1, Math.ceil(Math.max(...ys))); y++) {
    for (let x = Math.max(0, Math.floor(Math.min(...xs))); x <= Math.min(SIZE - 1, Math.ceil(Math.max(...xs))); x++) {
      let inside = true;
      let sign = 0;
      for (let i = 0; i < pts.length; i++) {
        const [x0, y0] = pts[i];
        const [x1, y1] = pts[(i + 1) % pts.length];
        const c = (x1 - x0) * (y + 0.5 - y0) - (y1 - y0) * (x + 0.5 - x0);
        if (c === 0) continue;
        if (sign === 0) sign = Math.sign(c);
        else if (Math.sign(c) !== sign) inside = false;
      }
      if (inside) out[y * SIZE + x] = 1;
    }
  }
}

/** The same shader (or colour) under another light. */
function dim(s: FaceShader | RGBA, k: number): FaceShader | RGBA {
  if (typeof s !== 'function') return lit(s, k);
  return (u, v, U, V, p) => {
    const c = s(u, v, U, V, p);
    return c ? lit(c, k) : null;
  };
}

/** Ground rectangle (Z = 0) as a shadow polygon. */
export function groundRect(x0: number, y0: number, x1: number, y1: number): V3[] {
  return [[x0, y0, 0], [x1, y0, 0], [x1, y1, 0], [x0, y1, 0]];
}

/** Scales a colour (light < 1 darker, > 1 lighter). */
export function lit(c: RGBA, light: number): RGBA {
  return [Math.min(255, c[0] * light), Math.min(255, c[1] * light), Math.min(255, c[2] * light), c[3]];
}
