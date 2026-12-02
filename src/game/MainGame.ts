import { Camera2D, type EngineContext, type Game, type Input, clamp, damp, smoothstep } from '@engine';
import { CameraController } from './CameraController';
import { ChunkCache } from './ChunkCache';
import { type GameAssets, loadAssets } from './render/assets';
import { ViewMode, colorizeWorld } from './render/colorize';
import { type DetailChunk, DetailRenderer } from './render/DetailRenderer';
import { OCEAN_DEEP } from './render/palette';
import { type Actor, SpriteRenderer } from './render/SpriteRenderer';
import { Lemonade, SUGAR_DEAL } from './play/Lemonade';
import { Town } from './play/Town';
import { WorldRenderer } from './render/WorldRenderer';
import { randomSeed, readCameraFromUrl, readIntParam, readSeedFromUrl, writeSeedToUrl } from './seed';
import { GameHud, formatMoney } from './ui/GameHud';
import { Hud } from './ui/Hud';
import type { World } from './world/World';
import { generateWorld } from './world/gen/generateWorld';
import { LocalTerrain, newLocalTile } from './world/local/LocalTerrain';
import { ART_PER_WORLD, CHUNK_SIZE, LOCAL_SCALE } from './world/local/scale';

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

/** Play view zoom in CSS pixels per world tile: default, and how far the wheel goes. */
const PLAY_ZOOM = 1024;
const PLAY_ZOOM_RANGE: readonly [number, number] = [320, 1536];
/** Where the ripe lemons hang in the tree: art pixels right of and above the foot of the trunk. */
const LEMON_SPOTS: readonly [number, number][] = [[-4, 18], [2, 19], [-1, 15], [4, 15], [-5, 13], [0, 11]];
const PROMPTS = { tree: 'Citroenen plukken', door: 'Suiker en water halen', stand: 'Limonade maken' };
const ART = 1 / ART_PER_WORLD;

/**
 * The lemonade game in a generated village, on top of the world sandbox:
 * M switches to the map, where you look around from the whole continent down to single trees.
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
  private gameHud!: GameHud;
  /** The lemonade game; null when the world has no village with room for the player's home. */
  private sim: Lemonade | null = null;
  /** Playing (camera follows the kid) or looking at the map. */
  private playing = false;
  private speed = 1;
  private playZoom = PLAY_ZOOM;
  private lastStride = 0;
  private actors: Actor[] = [];

  async init(ctx: EngineContext): Promise<void> {
    this.assets = await loadAssets();
    const gl = ctx.renderer.gl;
    this.renderer = new WorldRenderer(gl);
    this.detail = new DetailRenderer(gl, this.assets);
    this.sprites = new SpriteRenderer(gl, this.assets);
    this.hud = new Hud();
    this.gameHud = new GameHud({
      setSpeed: (speed) => (this.speed = speed),
      changePrice: (steps) => this.sim?.changePrice(steps),
      changeRecipe: (steps) => this.sim?.changeRecipe(steps),
    });
    this.camera.setViewport(ctx.renderer.width, ctx.renderer.height);
    this.regenerate(readSeedFromUrl() ?? randomSeed());

    const cam = readCameraFromUrl();
    if (cam) {
      this.setPlaying(false);
      this.camera.x = cam.x;
      this.camera.y = cam.y;
      this.camera.setZoom(cam.zoom * dpr(), true);
    }
  }

  update(dt: number, { input }: EngineContext): void {
    if (input.wasPressed('KeyM')) this.setPlaying(!this.playing);
    if (this.playing && this.sim) {
      this.updateGame(dt, input, this.sim);
      return;
    }
    VIEW_KEYS.forEach((code, mode) => {
      if (input.wasPressed(code)) this.setViewMode(mode as ViewMode);
    });
    if (input.wasPressed('KeyR')) this.regenerate(randomSeed());
    if (input.wasPressed('KeyV')) this.gotoVillage(this.villageIndex + 1);
    if (input.wasPressed('KeyG')) this.grid = !this.grid;
    if (input.wasPressed('KeyF')) this.controller.fitWorld();
    if (input.wasPressed('KeyH')) this.hud.toggle();
  }

  /** One step of the lemonade game: keys, then the simulation. */
  private updateGame(dt: number, input: Input, sim: Lemonade): void {
    if (input.wasPressed('KeyE') || input.wasPressed('Enter')) sim.interact();
    if (input.wasPressed('Space')) this.speed = this.speed === 0 ? 1 : 0;
    [1, 2, 4].forEach((speed, i) => {
      if (input.wasPressed(`Digit${i + 1}`) || input.wasPressed(`Numpad${i + 1}`)) this.speed = speed;
    });
    if (input.wasPressed('Minus') || input.wasPressed('NumpadSubtract')) sim.changePrice(-1);
    if (input.wasPressed('Equal') || input.wasPressed('NumpadAdd')) sim.changePrice(1);
    if (input.wasPressed('BracketLeft')) sim.changeRecipe(-1);
    if (input.wasPressed('BracketRight')) sim.changeRecipe(1);

    const down = (...codes: string[]): number => (codes.some((c) => input.isDown(c)) ? 1 : 0);
    const mx = down('KeyD', 'ArrowRight') - down('KeyA', 'ArrowLeft');
    const my = down('KeyS', 'ArrowDown') - down('KeyW', 'ArrowUp');
    sim.update(dt, this.speed, mx, my);
  }

  /** Camera on the kid, the HUD up to date, and this frame's moving sprites. */
  private frameGame(dt: number, input: Input, sim: Lemonade): void {
    const cam = this.camera;
    const { town, player } = sim;
    if (input.wheelDelta !== 0) this.playZoom = clamp(this.playZoom * Math.exp(-input.wheelDelta * 0.002), PLAY_ZOOM_RANGE[0], PLAY_ZOOM_RANGE[1]);
    cam.setZoom(this.playZoom * dpr());
    cam.update(dt);
    const t = damp(8, dt);
    cam.x += (town.worldX(player.x) - cam.x) * t;
    cam.y += (town.worldY(player.y - 1) - cam.y) * t;

    for (const text of sim.messages.splice(0)) this.gameHud.toast(text);
    if (sim.summary) {
      this.gameHud.showSummary(sim.summary);
      sim.summary = null;
    }
    const target = sim.target();
    this.gameHud.update(
      {
        day: sim.day,
        minutes: sim.minutes,
        speed: this.speed,
        money: sim.money,
        lemons: player.lemons,
        sugar: player.sugar,
        water: player.water,
        cups: sim.cups,
        price: sim.price,
        recipeSugar: sim.recipeSugar,
        sold: sim.today.sold,
        revenue: sim.today.revenue,
        prompt: this.prompt(sim, target),
      },
      dt,
    );
    this.buildActors(sim);
  }

  private prompt(sim: Lemonade, target: ReturnType<Lemonade['target']>): string {
    if (!target) return '';
    if (target === 'tree') return `${PROMPTS.tree} (${sim.ripeLemons} rijp)`;
    if (target === 'door' && sim.buyingSugar) return `Suiker kopen van mama (${SUGAR_DEAL.scoops} voor ${formatMoney(SUGAR_DEAL.cents)})`;
    return PROMPTS[target];
  }

  /** The sprites that move or change: people, thought bubbles, lemons in the tree, lemonade on the stand. */
  private buildActors(sim: Lemonade): void {
    const { town, player } = sim;
    const sprite = this.assets.sprite;
    const actors: Actor[] = (this.actors = []);
    /** Walk cycle: step, stand, step (mirrored), stand. */
    const walker = (name: string, x: number, y: number, stride: number, moving: boolean): void => {
      const phase = moving ? Math.floor(stride * 2.5) % 4 : 1;
      actors.push({ sprite: sprite(`${name}_${phase % 2 === 0 ? 'b' : 'a'}`), x: town.worldX(x), y: town.worldY(y), flip: phase === 2 });
    };

    walker('kid', player.x, player.y, player.stride, player.stride !== this.lastStride);
    this.lastStride = player.stride;

    for (const v of sim.villagers) {
      if (v.state === 'home' || v.state === 'inside') continue;
      const x = v.x + v.offX;
      const y = v.y + (v.state === 'queue' ? 0 : v.offY);
      walker(`person_${v.look}`, x, y, v.stride, v.state === 'walk');
      if (v.mood) actors.push({ sprite: sprite(`bubble_${v.mood}`), x: town.worldX(x), y: town.worldY(y), lift: 19, overlay: true });
    }

    const { tree, stand } = town.home;
    const treeX = town.worldX(tree.x + 0.5);
    // One art pixel in front of the tree (and of the stand below), so they are drawn over it.
    const treeY = town.worldY(tree.y + 0.8) + ART;
    for (let i = 0; i < sim.ripeLemons && i < LEMON_SPOTS.length; i++) {
      actors.push({ sprite: sprite('lemon'), x: treeX + LEMON_SPOTS[i][0] * ART, y: treeY, lift: LEMON_SPOTS[i][1] + 1 });
    }
    // On the table top, 12 art pixels above the stand's base.
    const standX = town.worldX(stand.x + 0.5);
    const standY = town.worldY(stand.y + 0.8) + ART;
    if (sim.cups > 0) actors.push({ sprite: sprite('pitcher'), x: standX - 8 * ART, y: standY, lift: 13 });
    for (let i = 0; i < Math.ceil(sim.cups / 2); i++) actors.push({ sprite: sprite('cup'), x: standX + (i * 4 - 2) * ART, y: standY, lift: 13 });
  }

  /** Switches between playing and the map. Without a game there is only the map. */
  private setPlaying(playing: boolean): void {
    this.playing = playing && this.sim !== null;
    this.gameHud.setVisible(this.playing);
    this.hud.setVisible(!this.playing);
    this.actors = [];
    if (this.playing && this.sim) {
      const { town, player } = this.sim;
      this.camera.x = town.worldX(player.x);
      this.camera.y = town.worldY(player.y - 1);
      this.camera.setZoom(this.playZoom * dpr(), true);
    }
  }

  /** Starts a new lemonade game in the first village that has room for the player's home. */
  private startGame(): void {
    this.sim = null;
    for (const site of this.world.villages) {
      const layout = this.local.villageAt(Math.floor(site.x * LOCAL_SCALE), Math.floor(site.y * LOCAL_SCALE));
      if (!layout?.home) continue;
      this.sim = new Lemonade(new Town(this.local, layout, layout.home), this.world.seed);
      break;
    }
    // Development aid: ?skip=<game minutes> starts the game that much later.
    for (let left = (readIntParam('skip', 0, 100000) ?? 0) * 30; this.sim && left > 0; left--) this.sim.update(1 / 60, 1, 0, 0);
    this.speed = 1;
    this.setPlaying(true);
    if (!this.sim) this.gotoVillage(0);
  }

  frame(dt: number, { input }: EngineContext): void {
    this.time += dt;
    if (this.playing && this.sim) this.frameGame(dt, input, this.sim);
    else this.controller.update(dt, input);
    const zoom = this.cssZoom();
    this.updateChunks(zoom);

    this.hover = null;
    this.hoverLocal = null;
    if (input.pointerInside && !this.playing) {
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
    this.sprites.draw(this.visible, this.camera, spriteAlpha, this.actors);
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
    this.gameHud.dispose();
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
    this.startGame();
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
