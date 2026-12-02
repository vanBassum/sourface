/**
 * Keyboard and pointer state, polled by the game.
 * - Keys use `KeyboardEvent.code` (e.g. "KeyW", "Space").
 * - Key edges (`wasPressed`/`wasReleased`) are cleared after each fixed update: read them in `update`.
 * - Pointer deltas and wheel are accumulated per animation frame: read them in `frame`.
 * - Pointer coordinates are canvas device pixels (same space as the drawing buffer).
 */
export class Input {
  pointerX = 0;
  pointerY = 0;
  pointerInside = false;
  pointerDeltaX = 0;
  pointerDeltaY = 0;
  /** Accumulated wheel scroll in pixels; positive = scroll down / zoom out. */
  wheelDelta = 0;

  private readonly target: Window;
  private readonly canvas: HTMLCanvasElement;
  private readonly down = new Set<string>();
  private readonly pressed = new Set<string>();
  private readonly released = new Set<string>();
  private readonly buttons = new Set<number>();

  constructor(target: Window, canvas: HTMLCanvasElement) {
    this.target = target;
    this.canvas = canvas;
    target.addEventListener('keydown', this.onKeyDown);
    target.addEventListener('keyup', this.onKeyUp);
    target.addEventListener('blur', this.onBlur);
    canvas.addEventListener('pointerdown', this.onPointerDown);
    canvas.addEventListener('pointermove', this.onPointerMove);
    canvas.addEventListener('pointerup', this.onPointerUp);
    canvas.addEventListener('pointercancel', this.onPointerUp);
    canvas.addEventListener('pointerleave', this.onPointerLeave);
    canvas.addEventListener('wheel', this.onWheel, { passive: false });
    canvas.addEventListener('contextmenu', this.onContextMenu);
  }

  isDown(code: string): boolean {
    return this.down.has(code);
  }
  /** True only in the first update after the key went down. */
  wasPressed(code: string): boolean {
    return this.pressed.has(code);
  }
  /** True only in the first update after the key went up. */
  wasReleased(code: string): boolean {
    return this.released.has(code);
  }
  /** 0 = primary, 1 = middle, 2 = secondary. */
  isPointerDown(button = 0): boolean {
    return this.buttons.has(button);
  }
  isAnyPointerDown(): boolean {
    return this.buttons.size > 0;
  }

  /** Called by the engine after each fixed update. */
  endUpdate(): void {
    this.pressed.clear();
    this.released.clear();
  }

  /** Called by the engine after each rendered frame. */
  endFrame(): void {
    this.pointerDeltaX = 0;
    this.pointerDeltaY = 0;
    this.wheelDelta = 0;
  }

  dispose(): void {
    const { target, canvas } = this;
    target.removeEventListener('keydown', this.onKeyDown);
    target.removeEventListener('keyup', this.onKeyUp);
    target.removeEventListener('blur', this.onBlur);
    canvas.removeEventListener('pointerdown', this.onPointerDown);
    canvas.removeEventListener('pointermove', this.onPointerMove);
    canvas.removeEventListener('pointerup', this.onPointerUp);
    canvas.removeEventListener('pointercancel', this.onPointerUp);
    canvas.removeEventListener('pointerleave', this.onPointerLeave);
    canvas.removeEventListener('wheel', this.onWheel);
    canvas.removeEventListener('contextmenu', this.onContextMenu);
  }

  private setPointer(e: PointerEvent | WheelEvent, trackDelta: boolean): void {
    const rect = this.canvas.getBoundingClientRect();
    const sx = rect.width > 0 ? this.canvas.width / rect.width : 1;
    const sy = rect.height > 0 ? this.canvas.height / rect.height : 1;
    const x = (e.clientX - rect.left) * sx;
    const y = (e.clientY - rect.top) * sy;
    if (trackDelta && this.pointerInside) {
      this.pointerDeltaX += x - this.pointerX;
      this.pointerDeltaY += y - this.pointerY;
    }
    this.pointerX = x;
    this.pointerY = y;
    this.pointerInside = true;
  }

  private onKeyDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    this.down.add(e.code);
    this.pressed.add(e.code);
  };
  private onKeyUp = (e: KeyboardEvent): void => {
    this.down.delete(e.code);
    this.released.add(e.code);
  };
  private onBlur = (): void => {
    this.down.clear();
    this.buttons.clear();
  };
  private onPointerDown = (e: PointerEvent): void => {
    this.canvas.setPointerCapture(e.pointerId);
    this.buttons.add(e.button);
    this.setPointer(e, false);
  };
  private onPointerMove = (e: PointerEvent): void => {
    this.setPointer(e, true);
  };
  private onPointerUp = (e: PointerEvent): void => {
    this.buttons.delete(e.button);
    if (this.canvas.hasPointerCapture(e.pointerId)) this.canvas.releasePointerCapture(e.pointerId);
  };
  private onPointerLeave = (): void => {
    if (this.buttons.size === 0) this.pointerInside = false;
  };
  private onWheel = (e: WheelEvent): void => {
    e.preventDefault();
    const scale = e.deltaMode === 1 ? 16 : e.deltaMode === 2 ? 100 : 1;
    this.wheelDelta += e.deltaY * scale;
    this.setPointer(e, false);
  };
  private onContextMenu = (e: Event): void => {
    e.preventDefault();
  };
}
