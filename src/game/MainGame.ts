import { Camera2D, type EngineContext, type Game, smoothstep } from '@engine';
import { CameraController } from './CameraController';
import { ChunkCache } from './ChunkCache';
import { type GameAssets, loadAssets } from './render/assets';
import { ViewMode, colorizeWorld } from './render/colorize';
import { type DetailChunk, DetailRenderer } from './render/DetailRenderer';
import { OCEAN_DEEP } from './render/palette';
import { SpriteRenderer } from './render/SpriteRenderer';
import { WorldRenderer } from './render/WorldRenderer';
import { randomSeed, readCameraFromUrl, readIntParam, readSeedFromUrl, writeSeedToUrl } from './seed';
import { Hud } from './ui/Hud';
import type { World } from './world/World';
import { generateWorld } from './world/gen/generateWorld';
import { LocalTerrain, newLocalTile } from './world/local/LocalTerrain';
import { CHUNK_SIZE, LOCAL_SCALE } from './world/local/scale';

const VIEW_KEYS = ['Digit1', 'Digit2', 'Digit3', 'Digit4', 'Digit5', 'Digit6'];

// Zoom thresholds in CSS pixels per world tile (a local tile is 1/16 of that).
/** The world map softens (bilinear) before the local terrain fades in. */
const MAP_SMOOTH: readonly [number, number] = [6, 16];
/** Start generating local chunks. */
const DETAIL_LOAD_ZOOM = 12;
/** Cross-fade from the world map to local terrain. */
const DETAIL_FADE: readonly [number, number] = [16, 28];
/** Cross-fade from object colour dots to sprites. */
const SPRITE_FADE: readonly [number, number] = [56, 104];
/** Ragged tile borders appear once art pixels approach screen pixels. */
const JITTER_FADE: readonly [number, number] = [96, 200];
/** Milliseconds per frame spent generating chunks. */
const CHUNK_BUDGET_MS = 8;
const CHUNK_CAPACITY = 700;
/** World tiles shown along the shorter screen axis when jumping to a village. */
const VILLAGE_VIEW_SPAN = 4.5;

/**
 * World sandbox: generate a seeded world and look around, from the whole continent down to single trees.
 * No gameplay yet.
 */
export class MainGame implements Game {
  private readonly camera = new Camera2D();
  private readonly controller = new CameraController(this.camera);
  private renderer!: WorldRenderer;
  private detail!: DetailRenderer;
  private sprites!: SpriteRenderer;
  private assets!: GameAssets;
  private hud!: Hud;
  private world!: World;
  private local!: LocalTerrain;
  private chunks: ChunkCache<DetailChunk> | null = null;
  private visible: DetailChunk[] = [];
  private pending = 0;
  private colors = new Uint8Array(0);
  private viewMode: ViewMode = ViewMode.Terrain;
  private grid = true;
  private genMs = 0;
  private time = 0;
  private hover: { x: number; y: number } | null = null;
  private hoverLocal: { x: number; y: number } | null = null;
  private readonly localTile = newLocalTile();
  /** Index of the village last jumped to. */
  private villageIndex = 0;

  async init(ctx: EngineContext): Promise<void> {
    this.assets = await loadAssets();
    const gl = ctx.renderer.gl;
    this.renderer = new WorldRenderer(gl);
    this.detail = new DetailRenderer(gl, this.assets);
    this.sprites = new SpriteRenderer(gl, this.assets);
    this.hud = new Hud();
    this.camera.setViewport(ctx.renderer.width, ctx.renderer.height);
    this.regenerate(readSeedFromUrl() ?? randomSeed());
    this.gotoVillage(0);

    const cam = readCameraFromUrl();
    if (cam) {
      this.camera.x = cam.x;
      this.camera.y = cam.y;
      this.camera.setZoom(cam.zoom * dpr(), true);
    }
  }

  update(_dt: number, { input }: EngineContext): void {
    VIEW_KEYS.forEach((code, mode) => {
      if (input.wasPressed(code)) this.setViewMode(mode as ViewMode);
    });
    if (input.wasPressed('KeyR')) {
      this.regenerate(randomSeed());
      this.gotoVillage(0);
    }
    if (input.wasPressed('KeyV')) this.gotoVillage(this.villageIndex + 1);
    if (input.wasPressed('KeyG')) this.grid = !this.grid;
    if (input.wasPressed('KeyF')) this.controller.fitWorld();
    if (input.wasPressed('KeyH')) this.hud.toggle();
  }

  frame(dt: number, { input }: EngineContext): void {
    this.time += dt;
    this.controller.update(dt, input);
    const zoom = this.cssZoom();
    this.updateChunks(zoom);

    this.hover = null;
    this.hoverLocal = null;
    if (input.pointerInside) {
      const p = this.camera.screenToWorld(input.pointerX, input.pointerY);
      const tx = Math.floor(p.x);
      const ty = Math.floor(p.y);
      if (this.world.inBounds(tx, ty)) {
        this.hover = { x: tx, y: ty };
        if (this.showDetail(zoom)) this.hoverLocal = { x: Math.floor(p.x * LOCAL_SCALE), y: Math.floor(p.y * LOCAL_SCALE) };
      }
    }
    this.hud.setHover(this.world, this.hover);
    const h = this.hoverLocal;
    this.hud.setLocal(h ? { x: h.x, y: h.y, tile: this.local.sample(h.x, h.y, this.localTile), village: this.local.villageAt(h.x, h.y) } : null);
    this.hud.setDetail(zoom, this.chunks?.size ?? 0, this.pending);
  }

  render(_alpha: number, ctx: EngineContext): void {
    ctx.renderer.clear();
    const zoom = this.cssZoom();
    this.renderer.render(this.camera, {
      grid: this.grid && !this.showDetail(zoom),
      hover: this.hover,
      outside: OCEAN_DEEP,
      smooth: this.viewMode === ViewMode.Terrain ? smoothstep(MAP_SMOOTH[0], MAP_SMOOTH[1], zoom) : 0,
    });
    if (!this.showDetail(zoom)) return;

    const spriteAlpha = smoothstep(SPRITE_FADE[0], SPRITE_FADE[1], zoom);
    this.detail.draw(this.visible, this.camera, {
      alpha: smoothstep(DETAIL_FADE[0], DETAIL_FADE[1], zoom),
      coverMix: 1 - spriteAlpha,
      jitter: smoothstep(JITTER_FADE[0], JITTER_FADE[1], zoom),
      hover: this.hoverLocal,
      time: this.time,
    });
    this.sprites.draw(this.visible, this.camera, spriteAlpha);
  }

  resize(width: number, height: number): void {
    this.camera.setViewport(width, height);
    this.controller.onResize();
  }

  dispose(): void {
    this.chunks?.clear();
    this.renderer.dispose();
    this.detail.dispose();
    this.sprites.dispose();
    this.hud.dispose();
  }

  /** Requests the chunks under the camera (plus a margin) and keeps the ready ones for drawing. */
  private updateChunks(zoom: number): void {
    this.visible = [];
    this.pending = 0;
    if (!this.chunks || zoom < DETAIL_LOAD_ZOOM || this.viewMode !== ViewMode.Terrain) return;
    const cam = this.camera;
    const margin = 6; // local tiles: sprites (houses most of all) reach beyond their own tile
    const toChunk = (world: number, pad: number): number => Math.floor((world * LOCAL_SCALE + pad) / CHUNK_SIZE);
    const a = cam.screenToWorld(0, 0);
    const b = cam.screenToWorld(cam.viewportWidth, cam.viewportHeight);
    const x0 = Math.max(0, toChunk(a.x, -margin));
    const y0 = Math.max(0, toChunk(a.y, -margin));
    const x1 = Math.min(this.local.chunksX - 1, toChunk(b.x, margin));
    const y1 = Math.min(this.local.chunksY - 1, toChunk(b.y, margin));
    if (x1 < x0 || y1 < y0) return;
    const focusX = (cam.x * LOCAL_SCALE) / CHUNK_SIZE;
    const focusY = (cam.y * LOCAL_SCALE) / CHUNK_SIZE;
    const { ready, pending } = this.chunks.request(x0, y0, x1, y1, focusX, focusY, CHUNK_BUDGET_MS);
    this.visible = ready;
    this.pending = pending;
  }

  /** Jumps to village `index` (wrapping around), close enough to see the houses. Without villages: the whole world. */
  private gotoVillage(index: number): void {
    const villages = this.world.villages;
    if (villages.length === 0) {
      this.controller.fitWorld();
      return;
    }
    this.villageIndex = ((index % villages.length) + villages.length) % villages.length;
    const v = villages[this.villageIndex];
    // Never land in the zoom range where sprites are still fading in.
    this.controller.focus(v.x, v.y, VILLAGE_VIEW_SPAN, SPRITE_FADE[1] * 1.25 * dpr());
  }

  private showDetail(zoom: number): boolean {
    return this.viewMode === ViewMode.Terrain && zoom >= DETAIL_FADE[0];
  }

  /** CSS pixels per world tile. */
  private cssZoom(): number {
    return this.camera.zoom / dpr();
  }

  private regenerate(seed: string): void {
    const size = readIntParam('size', 64, 2048) ?? undefined;
    const t0 = performance.now();
    const { world, timings } = generateWorld(seed, size ? { width: size, height: size } : {});
    this.genMs = performance.now() - t0;
    console.info(`[world] seed=${seed}`, timings);

    this.world = world;
    this.local = new LocalTerrain(world);
    this.chunks?.clear();
    this.chunks = new ChunkCache((cx, cy) => this.detail.createChunk(this.local.generateChunk(cx, cy), world.width, world.height), CHUNK_CAPACITY);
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

function dpr(): number {
  return window.devicePixelRatio || 1;
}
