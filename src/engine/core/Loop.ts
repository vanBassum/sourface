/**
 * Fixed-timestep game loop. `update` runs at a fixed rate (deterministic logic),
 * `frame` runs once per animation frame with the real elapsed time and an interpolation factor.
 */
export interface LoopCallbacks {
  update(dt: number): void;
  frame(dt: number, alpha: number): void;
}

export class Loop {
  private rafId = 0;
  private last = 0;
  private acc = 0;
  private running = false;
  private readonly cb: LoopCallbacks;
  readonly stepSeconds: number;
  private readonly maxFrameSeconds: number;

  constructor(cb: LoopCallbacks, stepSeconds = 1 / 60, maxFrameSeconds = 0.25) {
    this.cb = cb;
    this.stepSeconds = stepSeconds;
    this.maxFrameSeconds = maxFrameSeconds;
  }

  start(): void {
    if (this.running) return;
    this.running = true;
    this.last = performance.now();
    this.acc = 0;
    this.rafId = requestAnimationFrame(this.tick);
  }

  stop(): void {
    this.running = false;
    cancelAnimationFrame(this.rafId);
  }

  private tick = (now: number): void => {
    if (!this.running) return;
    const frame = Math.min((now - this.last) / 1000, this.maxFrameSeconds);
    this.last = now;
    this.acc += frame;
    while (this.acc >= this.stepSeconds) {
      this.cb.update(this.stepSeconds);
      this.acc -= this.stepSeconds;
    }
    this.cb.frame(frame, this.acc / this.stepSeconds);
    this.rafId = requestAnimationFrame(this.tick);
  };
}
