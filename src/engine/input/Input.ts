/** Keyboard state, polled by the game. Keys use `KeyboardEvent.code` (e.g. "KeyW", "Space"). */
export class Input {
  private readonly target: Window;
  private readonly down = new Set<string>();
  private readonly pressed = new Set<string>();
  private readonly released = new Set<string>();

  constructor(target: Window) {
    this.target = target;
    target.addEventListener('keydown', this.onDown);
    target.addEventListener('keyup', this.onUp);
    target.addEventListener('blur', this.onBlur);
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

  /** Called by the engine after each fixed update. */
  endFrame(): void {
    this.pressed.clear();
    this.released.clear();
  }

  dispose(): void {
    this.target.removeEventListener('keydown', this.onDown);
    this.target.removeEventListener('keyup', this.onUp);
    this.target.removeEventListener('blur', this.onBlur);
  }

  private onDown = (e: KeyboardEvent): void => {
    if (e.repeat) return;
    this.down.add(e.code);
    this.pressed.add(e.code);
  };
  private onUp = (e: KeyboardEvent): void => {
    this.down.delete(e.code);
    this.released.add(e.code);
  };
  private onBlur = (): void => {
    this.down.clear();
  };
}
