import { Camera2D, type EngineContext, type Game, ISOMETRIC, type Input, smoothstep } from '@engine';
import { CameraController } from './CameraController';
import { ChunkCache } from './ChunkCache';
import { type GameAssets, loadAssets } from './render/assets';
import { ViewMode, colorizeWorld } from './render/colorize';
import { type DetailChunk, DetailRenderer } from './render/DetailRenderer';
import { OCEAN_DEEP } from './render/palette';
import { GameView, daylight, villagerSpot, workerSpot } from './GameView';
import { ambientActors } from './render/Ambience';
import { type Actor, SpriteRenderer } from './render/SpriteRenderer';
import { UPGRADES, chapterOf, isUpgrade } from './play/progression';
import { Lemonade } from './play/Lemonade';
import { activityOf } from './play/Worker';
import { Town, surveyGround } from './play/Town';
import { WorldRenderer } from './render/WorldRenderer';
import { deleteSave, lastPlayedSeed, readSave, writeSave } from './saves';
import { randomSeed, readCameraFromUrl, readIntParam, readSeedFromUrl, writeSeedToUrl } from './seed';
import { CHEAT_SPEEDS, GameHud, type OverheadLabel, isWindowId } from './ui/GameHud';
import { REMARK_TEXT } from './ui/RecipeWorkshop';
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

/** Zoom in CSS pixels per world tile when the game starts. */
const PLAY_ZOOM = 1024;
const ART = 1 / ART_PER_WORLD;
/** Real seconds between automatic saves of the game. */
const SAVE_SECONDS = 5;
/** CSS pixels the pointer may move between press and release for it to count as a click. */
const CLICK_SLOP = 6;

/**
 * The lemonade game in a generated village, on top of the world sandbox. The player runs the stand and
 * looks around freely; the kid and the villagers act on their own.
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
  /** Playing (game HUD and simulation) or looking at the map. */
  private playing = false;
  private speed = 1;
  /** Real seconds the game ran unpaused: the clock of things moving in the world, which stand still in a pause. */
  private playTime = 0;
  private actors: Actor[] = [];
  /** Animals and other village life that needs no simulation. */
  private ambient: Actor[] = [];
  private view: GameView | null = null;
  private canvas!: HTMLCanvasElement;
  /** Pointer press being tracked for a click: distance moved since, in device pixels. */
  private press: { moved: number } | null = null;
  private saveTimer = SAVE_SECONDS;
  private startingOver = false;

  async init(ctx: EngineContext): Promise<void> {
    this.camera.projection = ISOMETRIC;
    this.assets = await loadAssets();
    const gl = ctx.renderer.gl;
    this.renderer = new WorldRenderer(gl);
    this.detail = new DetailRenderer(gl, this.assets);
    this.sprites = new SpriteRenderer(gl, this.assets);
    this.hud = new Hud();
    this.canvas = gl.canvas as HTMLCanvasElement;
    this.gameHud = new GameHud((speed) => (this.speed = speed), () => this.startOver());
    this.camera.setViewport(ctx.renderer.width, ctx.renderer.height);
    // Without a seed in the URL, the world played last continues.
    this.regenerate(readSeedFromUrl() ?? lastPlayedSeed() ?? randomSeed());
    window.addEventListener('pagehide', () => this.saveGame());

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
    if (input.wasPressed('Space')) this.speed = this.speed === 0 ? 1 : 0;
    // Cheat for testing: keys 1, 2, 3 for the faster speeds.
    CHEAT_SPEEDS.forEach((speed, i) => {
      if (input.wasPressed(`Digit${i + 1}`) || input.wasPressed(`Numpad${i + 1}`)) this.speed = speed;
    });
    if (input.wasPressed('Escape')) this.gameHud.show(null);
    sim.update(dt, this.speed);
  }

  /** Free camera, clicks on the world, the HUD up to date, and this frame's moving sprites. */
  private frameGame(dt: number, input: Input, sim: Lemonade): void {
    this.controller.update(dt, input);
    this.handlePointer(input, sim);
    for (const text of sim.messages.splice(0)) this.gameHud.toast(text);
    if (sim.summary) {
      this.gameHud.showSummary(sim.summary);
      sim.summary = null;
    }
    this.gameHud.update(sim, this.speed, dt);
    this.gameHud.setLabels(this.overheadLabels(sim));
    if (this.speed > 0) this.playTime += dt;
    this.actors = this.view?.actors(sim, this.playTime) ?? [];
    if ((this.saveTimer -= dt) <= 0) this.saveGame();
  }

  /**
   * Floating above heads: what each worker is doing (above the door while they are inside), and what a customer
   * says about the cup they just tasted. A label that would cover another goes up.
   */
  private overheadLabels(sim: Lemonade): OverheadLabel[] {
    const { town } = sim;
    const labels: OverheadLabel[] = [];
    const above = (at: { x: number; y: number }, artHeight: number): { x: number; y: number } => {
      const foot = this.camera.worldToScreen(town.worldX(at.x), town.worldY(at.y));
      const x = foot.x / dpr();
      let y = (foot.y - artHeight * ART * this.camera.zoom) / dpr();
      while (labels.some((l) => Math.abs(l.x - x) < 120 && Math.abs(l.y - y) < 24)) y -= 26;
      return { x, y };
    };
    for (const w of sim.workers) {
      const act = activityOf(w, w === sim.kid);
      labels.push({ text: act.text, progress: act.progress, says: false, ...above(workerSpot(w, w === sim.kid), w.inside ? 30 : 24) });
    }
    for (const v of sim.villagers) {
      if (!v.saying || v.state === 'home' || v.state === 'inside') continue;
      // Over their thought bubble.
      labels.push({ text: REMARK_TEXT[v.saying], progress: null, says: true, ...above(villagerSpot(v), 36) });
    }
    return labels;
  }

  private saveGame(): void {
    this.saveTimer = SAVE_SECONDS;
    if (this.sim && !this.startingOver) writeSave(this.world.seed, this.sim.save());
  }

  /** Throws the saved game away and reloads the page, which then starts this world afresh. */
  private startOver(): void {
    // The reload's pagehide would save the game again.
    this.startingOver = true;
    deleteSave(this.world.seed);
    location.reload();
  }

  /** A short press without dragging is a click on whatever is under the pointer; the cursor shows what can be clicked. */
  private handlePointer(input: Input, sim: Lemonade): void {
    if (!this.view) return;
    const under = input.pointerInside ? this.pickAt(input.pointerX, input.pointerY, sim) : null;
    this.canvas.style.cursor = under ? 'pointer' : '';
    if (input.isPointerDown(0)) {
      if (!this.press) this.press = { moved: 0 };
      this.press.moved += Math.hypot(input.pointerDeltaX, input.pointerDeltaY);
      return;
    }
    if (!this.press) return;
    const click = this.press.moved < CLICK_SLOP * dpr();
    this.press = null;
    if (click && under) this.gameHud.inspect(under);
  }

  private pickAt(px: number, py: number, sim: Lemonade): ReturnType<GameView['pick']> {
    const { town } = sim;
    const cam = this.camera;
    // Everything in art pixels on screen, relative to the pointer.
    const toArt = 1 / (cam.zoom * ART);
    const at = (cx: number, cy: number): { x: number; y: number } => {
      const s = cam.worldToScreen(town.worldX(cx), town.worldY(cy));
      return { x: (s.x - px) * toArt, y: (s.y - py) * toArt };
    };
    return this.view?.pick(sim, at) ?? null;
  }

  /** Switches between playing and the map. Without a game there is only the map. */
  private setPlaying(playing: boolean): void {
    this.playing = playing && this.sim !== null;
    this.gameHud.setVisible(this.playing);
    this.hud.setVisible(!this.playing);
    this.actors = [];
    if (this.playing && this.sim) {
      // Look at the stand.
      const { town } = this.sim;
      const { stand } = town.home;
      this.camera.x = town.worldX(stand.x - 2.5);
      this.camera.y = town.worldY(stand.y - 2.5);
      // Development aid: ?zoom=<CSS pixels per world tile> starts the game zoomed in or out.
      this.camera.setZoom((readIntParam('zoom', 16, 4096) ?? PLAY_ZOOM) * dpr(), true);
    }
  }

  /**
   * Starts the lemonade game in the first village that has room for the player's home: the saved game of this
   * world if there is one (`?new` throws it away), otherwise a new one.
   */
  private startGame(): void {
    this.sim = null;
    this.view = null;
    const params = new URLSearchParams(location.search);
    const seed = this.world.seed;
    if (params.has('new')) deleteSave(seed);
    this.sim = this.gameInFirstVillage(seed);
    if (this.sim) {
      this.view = new GameView(this.assets, this.sim);
      this.applyDevelopmentAids(this.sim, params);
    }
    this.speed = 1;
    this.setPlaying(true);
    const menu = params.get('menu');
    if (this.sim && menu && isWindowId(menu)) this.gameHud.show(menu);
    if (!this.sim) this.gotoVillage(0);
  }

  /** A game in the first village with room for it, continued from this world's saved game if there is one. */
  private gameInFirstVillage(seed: string): Lemonade | null {
    for (const site of this.world.villages) {
      const layout = this.local.villageAt(Math.floor(site.x * LOCAL_SCALE), Math.floor(site.y * LOCAL_SCALE));
      // The game needs a home for the player, a well (the only water) and a market (the only shop) on the square.
      if (!layout?.home || !layout.well || !layout.market) continue;
      const home = layout.home;
      const ground = surveyGround(this.local, layout);
      const newGame = (): Lemonade => new Lemonade(new Town(layout, home, ground), seed);
      const sim = newGame();
      const saved = readSave(seed);
      if (!saved) return sim;
      try {
        sim.load(saved);
        return sim;
      } catch (e) {
        console.warn('[save] could not continue the saved game, starting a new one', e);
        return newGame();
      }
    }
    return null;
  }

  /**
   * Development aids in the URL: ?build=jug,shed,... builds for free (moving on to the upgrade's chapter if it comes
   * later); ?skip=<game minutes> starts the game that much later. (?menu=<window> opens a window, see `startGame`.)
   */
  private applyDevelopmentAids(sim: Lemonade, params: URLSearchParams): void {
    for (const id of params.get('build')?.split(',') ?? []) {
      if (!isUpgrade(id) || sim.built[id]) continue;
      const goals = sim.objectives;
      goals.chapter = Math.max(goals.chapter, chapterOf(id));
      sim.money += UPGRADES[id].cost;
      sim.build(id);
    }
    for (let left = (readIntParam('skip', 0, 100000) ?? 0) * 30; left > 0; left--) sim.update(1 / 60, 1);
  }

  frame(dt: number, { input }: EngineContext): void {
    this.time += dt;
    if (this.playing && this.sim) this.frameGame(dt, input, this.sim);
    else this.controller.update(dt, input);
    const zoom = this.cssZoom();
    this.updateChunks(zoom);
    this.updateAmbience(zoom);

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
    const tint = this.playing && this.sim ? daylight(this.sim.minutes) : undefined;
    this.detail.draw(this.visible, this.camera, {
      alpha: smoothstep(DETAIL_FADE[0], DETAIL_FADE[1], zoom),
      coverMix: 1 - spriteAlpha,
      jitter: smoothstep(JITTER_FADE[0], JITTER_FADE[1], zoom),
      hover: this.hoverLocal,
      time: this.time,
      tint,
    });
    this.sprites.draw(this.visible, this.camera, spriteAlpha, this.ambient.length > 0 ? [...this.actors, ...this.ambient] : this.actors, tint);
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

  /** Animals in the villages on screen, once sprites are showing. */
  private updateAmbience(zoom: number): void {
    this.ambient = [];
    if (!this.showDetail(zoom) || zoom < SPRITE_FADE[0]) return;
    const b = this.camera.visibleBounds();
    const villages = this.local.villagesWithin(Math.floor(b.x0 * LOCAL_SCALE), Math.floor(b.y0 * LOCAL_SCALE), Math.ceil(b.x1 * LOCAL_SCALE), Math.ceil(b.y1 * LOCAL_SCALE));
    ambientActors(this.assets, villages, this.time, this.ambient);
  }

  /** Requests the chunks under the camera (plus a margin) and keeps the ready ones for drawing. */
  private updateChunks(zoom: number): void {
    this.visible = [];
    this.pending = 0;
    if (!this.chunks || zoom < DETAIL_LOAD_ZOOM || this.viewMode !== ViewMode.Terrain) return;
    const cam = this.camera;
    const margin = 6; // local tiles: sprites (houses most of all) reach beyond their own tile
    const toChunk = (world: number, pad: number): number => Math.floor((world * LOCAL_SCALE + pad) / CHUNK_SIZE);
    const b = cam.visibleBounds();
    const x0 = Math.max(0, toChunk(b.x0, -margin));
    const y0 = Math.max(0, toChunk(b.y0, -margin));
    const x1 = Math.min(this.local.chunksX - 1, toChunk(b.x1, margin));
    const y1 = Math.min(this.local.chunksY - 1, toChunk(b.y1, margin));
    if (x1 < x0 || y1 < y0) return;
    const focusX = (cam.x * LOCAL_SCALE) / CHUNK_SIZE;
    const focusY = (cam.y * LOCAL_SCALE) / CHUNK_SIZE;
    // The view is turned, so only part of that box is on screen: keep the chunks whose (padded) square shows.
    const pad = margin / LOCAL_SCALE;
    const size = CHUNK_SIZE / LOCAL_SCALE;
    const onScreen = (cx: number, cy: number): boolean => {
      const corners = [
        cam.worldToScreen(cx * size - pad, cy * size - pad),
        cam.worldToScreen((cx + 1) * size + pad, cy * size - pad),
        cam.worldToScreen(cx * size - pad, (cy + 1) * size + pad),
        cam.worldToScreen((cx + 1) * size + pad, (cy + 1) * size + pad),
      ];
      return (
        Math.max(...corners.map((c) => c.x)) >= 0 &&
        Math.min(...corners.map((c) => c.x)) <= cam.viewportWidth &&
        Math.max(...corners.map((c) => c.y)) >= 0 &&
        Math.min(...corners.map((c) => c.y)) <= cam.viewportHeight
      );
    };
    const { ready, pending } = this.chunks.request(x0, y0, x1, y1, focusX, focusY, CHUNK_BUDGET_MS, onScreen);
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
    // The game in the old world stays where it was.
    if (this.sim) this.saveGame();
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
