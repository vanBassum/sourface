import { Loop } from './Loop';
import { Renderer } from '../gfx/Renderer';
import { Input } from '../input/Input';

/** Everything a game gets access to from the engine. */
export interface EngineContext {
  readonly renderer: Renderer;
  readonly input: Input;
}

/** Contract a game implements. The engine knows nothing about game specifics. */
export interface Game {
  init?(ctx: EngineContext): void | Promise<void>;
  update(dt: number, ctx: EngineContext): void;
  render(alpha: number, ctx: EngineContext): void;
  resize?(width: number, height: number, ctx: EngineContext): void;
  dispose?(ctx: EngineContext): void;
}

export interface EngineOptions {
  /** Fixed update rate in Hz. Default 60. */
  tickRate?: number;
}

export class Engine implements EngineContext {
  readonly renderer: Renderer;
  readonly input: Input;
  private readonly loop: Loop;
  private game: Game | null = null;

  constructor(canvas: HTMLCanvasElement, opts: EngineOptions = {}) {
    this.renderer = new Renderer(canvas);
    this.input = new Input(window);
    this.loop = new Loop(
      {
        update: (dt) => {
          this.game?.update(dt, this);
          this.input.endFrame();
        },
        render: (alpha) => this.game?.render(alpha, this),
      },
      1 / (opts.tickRate ?? 60),
    );
    this.renderer.onResize = (w, h) => this.game?.resize?.(w, h, this);
  }

  async run(game: Game): Promise<void> {
    this.game = game;
    await game.init?.(this);
    game.resize?.(this.renderer.width, this.renderer.height, this);
    this.loop.start();
  }

  stop(): void {
    this.loop.stop();
    this.game?.dispose?.(this);
    this.game = null;
    this.input.dispose();
    this.renderer.dispose();
  }
}
