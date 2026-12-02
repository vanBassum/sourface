import { clamp, damp } from '../math/scalar';

/**
 * Linear map from world offsets to screen offsets (before zoom), row-major:
 * screenX = a·x + b·y, screenY = c·x + d·y.
 */
export type Projection = readonly [a: number, b: number, c: number, d: number];

/** Plain top-down view: world x right, world y down. */
export const TOP_DOWN: Projection = [1, 0, 0, 1];
/**
 * Classic 2:1 isometric view: world x runs to the lower right, world y to the lower left,
 * and a world square becomes a diamond twice as wide as it is tall.
 */
export const ISOMETRIC: Projection = [1, -1, 0.5, 0.5];

/**
 * 2D camera. `x`/`y` is the world point at the screen centre, `zoom` is screen pixels per world unit
 * (along the screen x axis of the projection). The projection turns world offsets into screen offsets;
 * everything in world space stays in world space, only the view changes.
 * Zoom is smoothed; while zooming, the world point under the zoom anchor stays under the cursor.
 */
export class Camera2D {
  x = 0;
  y = 0;
  zoom = 1;
  viewportWidth = 1;
  viewportHeight = 1;
  minZoom = 0.05;
  maxZoom = 64;
  /** Higher is snappier. */
  zoomSharpness = 14;

  private targetZoom = 1;
  private anchor: { sx: number; sy: number; wx: number; wy: number } | null = null;
  private proj: Projection = TOP_DOWN;
  private inv: Projection = TOP_DOWN;

  setViewport(width: number, height: number): void {
    this.viewportWidth = width;
    this.viewportHeight = height;
  }

  get projection(): Projection {
    return this.proj;
  }

  set projection(p: Projection) {
    const det = p[0] * p[3] - p[1] * p[2];
    if (Math.abs(det) < 1e-9) throw new Error('Camera2D: projection is not invertible');
    this.proj = p;
    this.inv = [p[3] / det, -p[1] / det, -p[2] / det, p[0] / det];
  }

  /** The projection as a GLSL mat2 (column-major). */
  projectionMat2(): Float32Array {
    const p = this.proj;
    return new Float32Array([p[0], p[2], p[1], p[3]]);
  }

  /** The inverse projection as a GLSL mat2 (column-major). */
  inverseMat2(): Float32Array {
    const p = this.inv;
    return new Float32Array([p[0], p[2], p[1], p[3]]);
  }

  get zoomTarget(): number {
    return this.targetZoom;
  }

  /** Projects a world offset to a screen offset (before zoom). */
  project(wx: number, wy: number): { x: number; y: number } {
    const p = this.proj;
    return { x: p[0] * wx + p[1] * wy, y: p[2] * wx + p[3] * wy };
  }

  /** Turns a screen offset in pixels into the world offset that appears that far away. */
  screenDeltaToWorld(dx: number, dy: number): { x: number; y: number } {
    const p = this.inv;
    return { x: (p[0] * dx + p[1] * dy) / this.zoom, y: (p[2] * dx + p[3] * dy) / this.zoom };
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    const d = this.screenDeltaToWorld(sx - this.viewportWidth / 2, sy - this.viewportHeight / 2);
    return { x: this.x + d.x, y: this.y + d.y };
  }

  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    const s = this.project(wx - this.x, wy - this.y);
    return { x: s.x * this.zoom + this.viewportWidth / 2, y: s.y * this.zoom + this.viewportHeight / 2 };
  }

  /** World-space bounding box of everything on screen. */
  visibleBounds(): { x0: number; y0: number; x1: number; y1: number } {
    const w = this.viewportWidth;
    const h = this.viewportHeight;
    const corners = [this.screenToWorld(0, 0), this.screenToWorld(w, 0), this.screenToWorld(0, h), this.screenToWorld(w, h)];
    return {
      x0: Math.min(...corners.map((c) => c.x)),
      y0: Math.min(...corners.map((c) => c.y)),
      x1: Math.max(...corners.map((c) => c.x)),
      y1: Math.max(...corners.map((c) => c.y)),
    };
  }

  /** Moves the camera by a world-space offset. */
  panBy(dx: number, dy: number): void {
    this.x += dx;
    this.y += dy;
    if (this.anchor) {
      this.anchor.wx += dx;
      this.anchor.wy += dy;
    }
  }

  /** Smoothly zooms by `factor`, keeping the world point under screen point (sx, sy) fixed. */
  zoomAt(sx: number, sy: number, factor: number): void {
    const w = this.screenToWorld(sx, sy);
    this.anchor = { sx, sy, wx: w.x, wy: w.y };
    this.targetZoom = clamp(this.targetZoom * factor, this.minZoom, this.maxZoom);
  }

  /** Sets zoom around the screen centre. */
  setZoom(zoom: number, immediate = false): void {
    this.anchor = null;
    this.targetZoom = clamp(zoom, this.minZoom, this.maxZoom);
    if (immediate) this.zoom = this.targetZoom;
  }

  update(dt: number): void {
    this.targetZoom = clamp(this.targetZoom, this.minZoom, this.maxZoom);
    if (this.zoom === this.targetZoom) {
      this.anchor = null;
      return;
    }
    const lt = Math.log(this.targetZoom);
    let lz = Math.log(this.zoom);
    lz += (lt - lz) * damp(this.zoomSharpness, dt);
    this.zoom = Math.abs(lt - lz) < 1e-4 ? this.targetZoom : Math.exp(lz);
    if (this.anchor) {
      const a = this.anchor;
      const d = this.screenDeltaToWorld(a.sx - this.viewportWidth / 2, a.sy - this.viewportHeight / 2);
      this.x = a.wx - d.x;
      this.y = a.wy - d.y;
    }
  }
}
