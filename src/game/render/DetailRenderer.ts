import { type Camera2D, Texture2D, clamp01, createProgram } from '@engine';
import { WaterType } from '../world/World';
import type { ChunkData } from '../world/local/LocalTerrain';
import { GROUND_NAMES, GroundType } from '../world/local/ground';
import { ART_PER_LOCAL, CHUNK_APRON, CHUNK_SIZE, LOCAL_SCALE } from '../world/local/scale';
import { OBJECT_COVER } from '../world/local/vegetation';
import type { GameAssets } from './assets';
import { slopeShade } from './colorize';
import { CAMERA_GLSL, HASH_GLSL } from './glsl';
import { BIOME_COLORS, GROUND_COLORS, LAKE_DEEP, LAKE_SHALLOW, OCEAN_DEEP, OCEAN_SHALLOW, RIVER, type RGB } from './palette';

const GROUND_COUNT = GROUND_NAMES.length;

const VERT = `#version 300 es
layout(location = 0) in vec2 aCorner;
uniform vec2 uOrigin;
uniform float uSize;
uniform float uLocalScale;
out vec2 vLocal;
${CAMERA_GLSL}
void main() {
  vLocal = uOrigin + aCorner * uSize;
  gl_Position = worldToClip(vLocal / uLocalScale);
}`;

const FRAG = `#version 300 es
precision highp float;
precision highp int;
in vec2 vLocal;
uniform sampler2D uGround;
uniform sampler2D uCover;
uniform sampler2D uTerrain;
uniform vec2 uOrigin;
uniform vec2 uTerrainSize;
uniform float uTileSize;
uniform float uVariants;
uniform float uArt;
uniform vec3 uAverage[${GROUND_COUNT}];
uniform float uJitter;
uniform float uCoverMix;
uniform float uAlpha;
uniform float uTime;
uniform vec2 uHover;
uniform vec3 uTint;
out vec4 outColor;
${HASH_GLSL}

/** Smooth value noise on an integer lattice, 0..1. */
float vnoise(vec2 p) {
  vec2 i = floor(p);
  vec2 f = fract(p);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(hash01(i), hash01(i + vec2(1.0, 0.0)), f.x), mix(hash01(i + vec2(0.0, 1.0)), hash01(i + vec2(1.0, 1.0)), f.x), f.y);
}

/** Ground texel under local point L, read through a smooth wobble so tile borders become soft curves. */
vec4 groundAt(vec2 L) {
  vec2 p = L * 2.3;
  vec2 wobble = vec2(vnoise(p), vnoise(p + vec2(913.0, 71.0))) - 0.5;
  vec2 Lj = L + wobble * uJitter * 0.7;
  ivec2 texel = clamp(ivec2(floor(Lj - uOrigin)) + ${CHUNK_APRON}, ivec2(0), textureSize(uGround, 0) - 1);
  return texelFetch(uGround, texel, 0);
}

int typeOf(vec4 g) {
  return int(g.a * 255.0 + 0.5) / 16;
}

void main() {
  vec2 L = vLocal;
  // Borders follow whole art pixels, so they stay crisp pixel art.
  vec2 artCentre = (floor(L * uArt) + 0.5) / uArt;
  vec4 g = groundAt(artCentre);
  int type = typeOf(g);

  // Terrain texture, tinted so its average equals the tile colour. Mipmaps fade it out when far away.
  // Sample texel centres: lookups exactly on a tile edge could otherwise round into the next atlas row.
  vec2 inTile = floor(fract(L) * uTileSize);
  if (type == ${GroundType.Water}) inTile.x = mod(inTile.x + floor(uTime * 2.0), uTileSize);
  inTile = clamp(inTile, 0.0, uTileSize - 1.0) + 0.5;
  float variant = floor(hash01(floor(L) + vec2(57.0, 11.0)) * uVariants);
  vec2 uv = (vec2(variant, float(type)) * uTileSize + inTile) / uTerrainSize;
  vec2 grad = L * uTileSize / uTerrainSize;
  vec3 pattern = textureGrad(uTerrain, uv, dFdx(grad), dFdy(grad)).rgb;
  vec3 c = pattern * g.rgb / max(uAverage[type], vec3(0.02));

  // Natural ground bordering a man-made one (road, square, garden) gets a darker rim, like a trodden edge.
  if (type < ${GroundType.Path} && type != ${GroundType.Water} && uJitter > 0.0) {
    float a = 1.0 / uArt;
    float rim = 0.0;
    if (typeOf(groundAt(artCentre + vec2(a, 0.0))) >= ${GroundType.Path}) rim = 1.0;
    if (typeOf(groundAt(artCentre - vec2(a, 0.0))) >= ${GroundType.Path}) rim = 1.0;
    if (typeOf(groundAt(artCentre + vec2(0.0, a))) >= ${GroundType.Path}) rim = 1.0;
    if (typeOf(groundAt(artCentre - vec2(0.0, a))) >= ${GroundType.Path}) rim = 1.0;
    c *= 1.0 - 0.18 * rim * uJitter;
  }

  // Far away, objects show as their average colour on the tile.
  vec4 cover = texelFetch(uCover, ivec2(floor(L - uOrigin)) + ${CHUNK_APRON}, 0);
  c = mix(c, cover.rgb, cover.a * uCoverMix);

  if (floor(L) == uHover) {
    vec2 f = fract(L);
    float w = max(1.0 / uArt, fwidth(L.x) * 1.5);
    if (min(min(f.x, f.y), min(1.0 - f.x, 1.0 - f.y)) < w) c = mix(c, vec3(1.0), 0.85);
  }
  outColor = vec4(c * uTint * uAlpha, uAlpha);
}`;

/** GPU side of one generated chunk. */
export class DetailChunk {
  readonly cx: number;
  readonly cy: number;
  readonly ground: Texture2D;
  readonly cover: Texture2D;
  /** [x, y, kind, flip] per object, world units. */
  readonly objects: Float32Array;
  readonly born = performance.now();

  constructor(gl: WebGL2RenderingContext, data: ChunkData, ground: Uint8Array, cover: Uint8Array) {
    this.cx = data.cx;
    this.cy = data.cy;
    this.objects = data.objects;
    this.ground = new Texture2D(gl);
    this.ground.uploadRGBA8(data.stride, data.stride, ground);
    this.cover = new Texture2D(gl);
    this.cover.uploadRGBA8(data.stride, data.stride, cover);
  }

  dispose(): void {
    this.ground.dispose();
    this.cover.dispose();
  }
}

export interface DetailDrawOptions {
  /** Overall opacity of the detail layer. */
  alpha: number;
  /** 0..1: how much objects show as flat colour (1 when sprites are not drawn). */
  coverMix: number;
  /** 0..1: strength of the ragged tile borders. */
  jitter: number;
  /** Hovered local tile. */
  hover: { x: number; y: number } | null;
  time: number;
  /** Multiplies every colour (daylight); white by default. */
  tint?: readonly [number, number, number];
}

/** Draws generated chunks: one quad per chunk, ground colour + pixel-art terrain texture. */
export class DetailRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly vbo: WebGLBuffer;
  private readonly terrain: Texture2D;
  private readonly assets: GameAssets;
  private readonly u: Record<string, WebGLUniformLocation | null>;

  constructor(gl: WebGL2RenderingContext, assets: GameAssets) {
    this.gl = gl;
    this.assets = assets;
    this.program = createProgram(gl, VERT, FRAG);
    this.vao = gl.createVertexArray();
    this.vbo = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.vbo);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindVertexArray(null);

    // Tiles are 16px aligned, so mip levels up to 4 never mix neighbouring tiles.
    this.terrain = new Texture2D(gl, { mipLevels: Math.log2(assets.tileSize) });
    this.terrain.uploadImage(assets.terrain);

    const names = [
      'uViewport', 'uCenter', 'uZoom', 'uOrigin', 'uSize', 'uLocalScale', 'uGround', 'uCover', 'uTerrain', 'uTerrainSize',
      'uTileSize', 'uVariants', 'uArt', 'uAverage', 'uJitter', 'uCoverMix', 'uAlpha', 'uTime', 'uHover', 'uTint',
    ];
    this.u = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(this.program, n)]));
  }

  /** Turns generated chunk data into colours and uploads them. */
  createChunk(data: ChunkData, worldW: number, worldH: number): DetailChunk {
    const n = data.stride * data.stride;
    const ground = new Uint8Array(n * 4);
    const cover = new Uint8Array(n * 4);
    const rgb: [number, number, number] = [0, 0, 0];
    const frames = this.assets.frames;
    const x0 = data.cx * CHUNK_SIZE - CHUNK_APRON;
    const y0 = data.cy * CHUNK_SIZE - CHUNK_APRON;

    for (let k = 0; k < n; k++) {
      const water = data.water[k];
      if (water === WaterType.Ocean) {
        // Same as the world map: deeper = darker, and fading to deep sea towards the map border.
        const wx = (x0 + (k % data.stride) + 0.5) / LOCAL_SCALE;
        const wy = (y0 + Math.floor(k / data.stride) + 0.5) / LOCAL_SCALE;
        const border = Math.min(wx, wy, worldW - wx, worldH - wy);
        mix(rgb, OCEAN_SHALLOW, OCEAN_DEEP, Math.max(Math.sqrt(clamp01(data.depth[k] / 0.3)), 1 - border / 48));
        foam(rgb, data.coast[k]);
      } else if (water === WaterType.Lake) {
        mix(rgb, LAKE_SHALLOW, LAKE_DEEP, Math.sqrt(clamp01(data.depth[k] / 0.06)));
        foam(rgb, data.coast[k]);
      } else if (water === WaterType.River) {
        mix(rgb, RIVER, RIVER, 0);
      } else {
        const shade = slopeShade(data.slopeX[k], data.slopeY[k]) * (1 + data.tone[k] * 0.05);
        const c = GROUND_OVERRIDE[data.ground[k]] ?? BIOME_COLORS[data.biome[k]];
        rgb[0] = c[0] * shade;
        rgb[1] = c[1] * shade;
        rgb[2] = c[2] * shade;
      }
      const o = k * 4;
      ground[o] = byte(rgb[0]);
      ground[o + 1] = byte(rgb[1]);
      ground[o + 2] = byte(rgb[2]);
      ground[o + 3] = data.ground[k] * 16;

      const kind = data.cover[k];
      const frame = kind >= 0 ? frames[kind] : null;
      if (frame) {
        cover[o] = byte(frame.avg[0]);
        cover[o + 1] = byte(frame.avg[1]);
        cover[o + 2] = byte(frame.avg[2]);
        cover[o + 3] = byte(OBJECT_COVER[kind] * 255);
      }
    }
    return new DetailChunk(this.gl, data, ground, cover);
  }

  draw(chunks: readonly DetailChunk[], camera: Camera2D, opts: DetailDrawOptions): void {
    if (chunks.length === 0 || opts.alpha <= 0) return;
    const { gl, u, assets } = this;
    gl.useProgram(this.program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.bindVertexArray(this.vao);

    gl.uniform2f(u.uViewport, camera.viewportWidth, camera.viewportHeight);
    gl.uniform2f(u.uCenter, camera.x, camera.y);
    gl.uniform1f(u.uZoom, camera.zoom);
    gl.uniform1f(u.uSize, CHUNK_SIZE);
    gl.uniform1f(u.uLocalScale, LOCAL_SCALE);
    gl.uniform2f(u.uTerrainSize, assets.terrain.width, assets.terrain.height);
    gl.uniform1f(u.uTileSize, assets.tileSize);
    gl.uniform1f(u.uVariants, assets.variants);
    gl.uniform1f(u.uArt, ART_PER_LOCAL);
    gl.uniform3fv(u.uAverage, assets.groundAverage.flatMap((c) => [c[0] / 255, c[1] / 255, c[2] / 255]));
    gl.uniform1f(u.uJitter, opts.jitter);
    gl.uniform1f(u.uCoverMix, opts.coverMix);
    gl.uniform1f(u.uTime, opts.time);
    const tint = opts.tint ?? [1, 1, 1];
    gl.uniform3f(u.uTint, tint[0], tint[1], tint[2]);
    gl.uniform2f(u.uHover, opts.hover ? opts.hover.x : -1e9, opts.hover ? opts.hover.y : -1e9);
    gl.uniform1i(u.uGround, 0);
    gl.uniform1i(u.uCover, 1);
    gl.uniform1i(u.uTerrain, 2);
    this.terrain.bind(2);

    const now = performance.now();
    for (const chunk of chunks) {
      const fadeIn = Math.min(1, (now - chunk.born) / 250);
      gl.uniform1f(u.uAlpha, opts.alpha * fadeIn);
      gl.uniform2f(u.uOrigin, chunk.cx * CHUNK_SIZE, chunk.cy * CHUNK_SIZE);
      chunk.ground.bind(0);
      chunk.cover.bind(1);
      gl.drawArrays(gl.TRIANGLE_STRIP, 0, 4);
    }
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }

  dispose(): void {
    this.terrain.dispose();
    this.gl.deleteBuffer(this.vbo);
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}

/** Fixed colour per ground type, where it has one. */
const GROUND_OVERRIDE: readonly (RGB | undefined)[] = GROUND_NAMES.map((name) => GROUND_COLORS[name]);

const FOAM: RGB = [196, 222, 230];

/** Light surf on the first stretch of water off the shore. */
function foam(rgb: [number, number, number], coast: number): void {
  const t = 1 - clamp01((coast - 0.5) / 0.05);
  if (t <= 0) return;
  const a = t * 0.45;
  rgb[0] += (FOAM[0] - rgb[0]) * a;
  rgb[1] += (FOAM[1] - rgb[1]) * a;
  rgb[2] += (FOAM[2] - rgb[2]) * a;
}

function mix(out: [number, number, number], a: RGB, b: RGB, t: number): void {
  out[0] = a[0] + (b[0] - a[0]) * t;
  out[1] = a[1] + (b[1] - a[1]) * t;
  out[2] = a[2] + (b[2] - a[2]) * t;
}

function byte(v: number): number {
  return v < 0 ? 0 : v > 255 ? 255 : v | 0;
}
