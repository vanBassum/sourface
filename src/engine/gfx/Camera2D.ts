import { clamp, damp } from '../math/scalar';

/**
 * 2D camera. `x`/`y` is the world point at the screen centre, `zoom` is screen pixels per world unit.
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

  setViewport(width: number, height: number): void {
    this.viewportWidth = width;
    this.viewportHeight = height;
  }

  get zoomTarget(): number {
    return this.targetZoom;
  }

  screenToWorld(sx: number, sy: number): { x: number; y: number } {
    return {
      x: this.x + (sx - this.viewportWidth / 2) / this.zoom,
      y: this.y + (sy - this.viewportHeight / 2) / this.zoom,
    };
  }

  worldToScreen(wx: number, wy: number): { x: number; y: number } {
    return {
      x: (wx - this.x) * this.zoom + this.viewportWidth / 2,
      y: (wy - this.y) * this.zoom + this.viewportHeight / 2,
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
      this.x = a.wx - (a.sx - this.viewportWidth / 2) / this.zoom;
      this.y = a.wy - (a.sy - this.viewportHeight / 2) / this.zoom;
    }
  }
}
