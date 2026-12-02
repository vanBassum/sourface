import type { Game, EngineContext, RGBA } from '@engine';

const BACKGROUND: RGBA = [0.08, 0.09, 0.12, 1];

/** Game logic lives here. Empty for now: just clears the screen. */
export class MainGame implements Game {
  update(_dt: number, _ctx: EngineContext): void {}

  render(_alpha: number, ctx: EngineContext): void {
    ctx.renderer.clear(BACKGROUND);
  }
}
