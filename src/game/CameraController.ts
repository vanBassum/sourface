import { type Camera2D, type Input, clamp, damp } from '@engine';

const PAN_KEYS = {
  left: ['KeyA', 'ArrowLeft'],
  right: ['KeyD', 'ArrowRight'],
  up: ['KeyW', 'ArrowUp'],
  down: ['KeyS', 'ArrowDown'],
} as const;

/**
 * Turns input into smooth camera motion:
 * - WASD / arrows: pan with acceleration and glide.
 * - Drag (any mouse button): grab-pan, with a fling when released.
 * - Wheel or Q/E: zoom towards the cursor.
 */
export class CameraController {
  /** Keyboard pan speed in screen pixels per second. */
  panSpeed = 900;
  private vx = 0;
  private vy = 0;
  private worldW = 1;
  private worldH = 1;
  private readonly camera: Camera2D;

  constructor(camera: Camera2D) {
    this.camera = camera;
  }

  setWorldSize(width: number, height: number): void {
    this.worldW = width;
    this.worldH = height;
    this.updateZoomLimits();
  }

  /** Shows the whole world, centred. */
  fitWorld(): void {
    const cam = this.camera;
    cam.x = this.worldW / 2;
    cam.y = this.worldH / 2;
    cam.setZoom(this.fitZoom() * 0.95, true);
    this.vx = this.vy = 0;
  }

  /** Centres on a world point, showing about `span` world tiles along the shorter screen axis (zoomed in to at least `minZoom`). */
  focus(x: number, y: number, span: number, minZoom = 0): void {
    const cam = this.camera;
    cam.x = x;
    cam.y = y;
    cam.setZoom(Math.max(minZoom, Math.min(cam.viewportWidth, cam.viewportHeight) / span), true);
    this.vx = this.vy = 0;
  }

  onResize(): void {
    this.updateZoomLimits();
  }

  update(dt: number, input: Input): void {
    const cam = this.camera;

    // Zoom: wheel around the cursor, Q/E around the screen centre.
    if (input.wheelDelta !== 0) {
      cam.zoomAt(input.pointerX, input.pointerY, Math.exp(-input.wheelDelta * 0.002));
    }
    const zoomKeys = (input.isDown('KeyE') ? 1 : 0) - (input.isDown('KeyQ') ? 1 : 0);
    if (zoomKeys !== 0) {
      cam.zoomAt(cam.viewportWidth / 2, cam.viewportHeight / 2, Math.exp(zoomKeys * 3 * dt));
    }

    if (input.isAnyPointerDown()) {
      // Grab-pan: the world sticks to the cursor. Track velocity for the fling.
      const { x: dx, y: dy } = cam.screenDeltaToWorld(-input.pointerDeltaX, -input.pointerDeltaY);
      cam.panBy(dx, dy);
      if (dt > 0) {
        const t = damp(25, dt);
        this.vx += (dx / dt - this.vx) * t;
        this.vy += (dy / dt - this.vy) * t;
      }
    } else {
      const kx = (anyDown(input, PAN_KEYS.right) ? 1 : 0) - (anyDown(input, PAN_KEYS.left) ? 1 : 0);
      const ky = (anyDown(input, PAN_KEYS.down) ? 1 : 0) - (anyDown(input, PAN_KEYS.up) ? 1 : 0);
      const len = Math.hypot(kx, ky) || 1;
      const speed = this.panSpeed * (input.isDown('ShiftLeft') ? 2.5 : 1);
      // Keys pan along the screen, whatever the projection.
      const { x: tx, y: ty } = cam.screenDeltaToWorld((kx / len) * speed, (ky / len) * speed);
      const keysActive = kx !== 0 || ky !== 0;
      const t = damp(keysActive ? 10 : 5, dt);
      this.vx += (tx - this.vx) * t;
      this.vy += (ty - this.vy) * t;
      cam.panBy(this.vx * dt, this.vy * dt);
    }

    cam.update(dt);
    this.clampToWorld();
  }

  private clampToWorld(): void {
    const cam = this.camera;
    const nx = clamp(cam.x, 0, this.worldW);
    const ny = clamp(cam.y, 0, this.worldH);
    if (nx !== cam.x) this.vx = 0;
    if (ny !== cam.y) this.vy = 0;
    cam.panBy(nx - cam.x, ny - cam.y);
  }

  private fitZoom(): number {
    const cam = this.camera;
    // Screen size of the world's bounding box at zoom 1, through the projection.
    const corners = [cam.project(this.worldW, 0), cam.project(0, this.worldH), cam.project(this.worldW, this.worldH), { x: 0, y: 0 }];
    const w = Math.max(...corners.map((c) => c.x)) - Math.min(...corners.map((c) => c.x));
    const h = Math.max(...corners.map((c) => c.y)) - Math.min(...corners.map((c) => c.y));
    return Math.min(cam.viewportWidth / w, cam.viewportHeight / h);
  }

  private updateZoomLimits(): void {
    const cam = this.camera;
    cam.minZoom = this.fitZoom() * 0.5;
    // Deepest zoom: one art pixel of the local terrain = 4 CSS pixels.
    cam.maxZoom = Math.max(cam.minZoom * 2, 1024 * (window.devicePixelRatio || 1));
  }
}

function anyDown(input: Input, codes: readonly string[]): boolean {
  for (const c of codes) if (input.isDown(c)) return true;
  return false;
}
