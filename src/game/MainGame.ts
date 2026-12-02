import { Camera2D, type EngineContext, type Game } from '@engine';
import { CameraController } from './CameraController';
import { ViewMode, colorizeWorld } from './render/colorize';
import { OCEAN_DEEP } from './render/palette';
import { WorldRenderer } from './render/WorldRenderer';
import { randomSeed, readIntParam, readSeedFromUrl, writeSeedToUrl } from './seed';
import { Hud } from './ui/Hud';
import type { World } from './world/World';
import { generateWorld } from './world/gen/generateWorld';

const VIEW_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];

/** World sandbox: generate a seeded world and look around. No gameplay yet. */
export class MainGame implements Game {
  private readonly camera = new Camera2D();
  private readonly controller = new CameraController(this.camera);
  private renderer!: WorldRenderer;
  private hud!: Hud;
  private world!: World;
  private colors = new Uint8Array(0);
  private viewMode: ViewMode = ViewMode.Terrain;
  private grid = true;
  private genMs = 0;
  private hover: { x: number; y: number } | null = null;

  init(ctx: EngineContext): void {
    this.renderer = new WorldRenderer(ctx.renderer.gl);
    this.hud = new Hud();
    this.camera.setViewport(ctx.renderer.width, ctx.renderer.height);
    this.regenerate(readSeedFromUrl() ?? randomSeed());
  }

  update(_dt: number, { input }: EngineContext): void {
    VIEW_KEYS.forEach((code, mode) => {
      if (input.wasPressed(code)) this.setViewMode(mode as ViewMode);
    });
    if (input.wasPressed('KeyR')) this.regenerate(randomSeed());
    if (input.wasPressed('KeyG')) this.grid = !this.grid;
    if (input.wasPressed('KeyF')) this.controller.fitWorld();
    if (input.wasPressed('KeyH')) this.hud.toggle();
  }

  frame(dt: number, { input }: EngineContext): void {
    this.controller.update(dt, input);

    this.hover = null;
    if (input.pointerInside) {
      const p = this.camera.screenToWorld(input.pointerX, input.pointerY);
      const tx = Math.floor(p.x);
      const ty = Math.floor(p.y);
      if (this.world.inBounds(tx, ty)) this.hover = { x: tx, y: ty };
    }
    this.hud.setHover(this.world, this.hover);
  }

  render(_alpha: number, ctx: EngineContext): void {
    ctx.renderer.clear();
    this.renderer.render(this.camera, { grid: this.grid, hover: this.hover, outside: OCEAN_DEEP });
  }

  resize(width: number, height: number): void {
    this.camera.setViewport(width, height);
    this.controller.onResize();
  }

  dispose(): void {
    this.renderer.dispose();
    this.hud.dispose();
  }

  private regenerate(seed: string): void {
    const size = readIntParam('size', 64, 2048) ?? undefined;
    const t0 = performance.now();
    const { world, timings } = generateWorld(seed, size ? { width: size, height: size } : {});
    this.genMs = performance.now() - t0;
    console.info(`[world] seed=${seed}`, timings);

    this.world = world;
    this.colors = new Uint8Array(world.size * 4);
    writeSeedToUrl(seed);
    this.controller.setWorldSize(world.width, world.height);
    this.controller.fitWorld();
    this.recolor();
  }

  private setViewMode(mode: ViewMode): void {
    if (mode === this.viewMode) return;
    this.viewMode = mode;
    this.recolor();
  }

  private recolor(): void {
    colorizeWorld(this.world, this.viewMode, this.colors);
    this.renderer.setTiles(this.world.width, this.world.height, this.colors);
    this.hud.setStatus(this.world, this.viewMode, this.genMs);
  }
}
