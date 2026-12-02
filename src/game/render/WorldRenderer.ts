import { type Camera2D, FullscreenTriangle, Texture2D, createProgram } from '@engine';
import type { RGB } from './palette';

const VERT = `#version 300 es
layout(location = 0) in vec2 aPos;
uniform vec2 uViewport;
out vec2 vScreen;
void main() {
  vec2 uv = aPos * 0.5 + 0.5;
  vScreen = vec2(uv.x, 1.0 - uv.y) * uViewport;
  gl_Position = vec4(aPos, 0.0, 1.0);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vScreen;
uniform sampler2D uTiles;
uniform vec2 uViewport;
uniform vec2 uCenter;
uniform float uZoom;
uniform vec2 uWorldSize;
uniform vec3 uOutside;
uniform float uGrid;
uniform vec2 uHover;
uniform float uSmooth;
out vec4 outColor;

// Manual bilinear filtering (the tile texture itself uses nearest).
vec3 smoothTile(vec2 world) {
  vec2 p = world - 0.5;
  vec2 f = fract(p);
  ivec2 i0 = ivec2(floor(p));
  ivec2 hi = ivec2(uWorldSize) - 1;
  vec3 a = texelFetch(uTiles, clamp(i0, ivec2(0), hi), 0).rgb;
  vec3 b = texelFetch(uTiles, clamp(i0 + ivec2(1, 0), ivec2(0), hi), 0).rgb;
  vec3 c = texelFetch(uTiles, clamp(i0 + ivec2(0, 1), ivec2(0), hi), 0).rgb;
  vec3 d = texelFetch(uTiles, clamp(i0 + ivec2(1, 1), ivec2(0), hi), 0).rgb;
  return mix(mix(a, b, f.x), mix(c, d, f.x), f.y);
}

void main() {
  vec2 world = uCenter + (vScreen - uViewport * 0.5) / uZoom;
  if (world.x < 0.0 || world.y < 0.0 || world.x >= uWorldSize.x || world.y >= uWorldSize.y) {
    outColor = vec4(uOutside, 1.0);
    return;
  }
  ivec2 tile = ivec2(floor(world));
  vec3 c = texelFetch(uTiles, tile, 0).rgb;
  // Zoomed in, the map softens so it blends into the local terrain instead of showing blocks.
  if (uSmooth > 0.0) c = mix(c, smoothTile(world), uSmooth);

  // Tile grid, faded in when tiles are big enough on screen.
  vec2 f = fract(world);
  float px = 1.0 / uZoom;
  float edge = max(step(f.x, px), step(f.y, px));
  c *= 1.0 - 0.10 * edge * uGrid * smoothstep(10.0, 24.0, uZoom);

  // Hovered tile outline.
  if (all(equal(vec2(tile), uHover))) {
    float w = max(px * 2.0, 0.04);
    float border = 1.0 - step(w, f.x) * step(w, f.y) * step(f.x, 1.0 - w) * step(f.y, 1.0 - w);
    c = mix(c, vec3(1.0), border * 0.85);
  }

  outColor = vec4(c, 1.0);
}`;

/** Draws the world as one texel per tile through a single fullscreen pass. */
export class WorldRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly tri: FullscreenTriangle;
  private readonly tex: Texture2D;
  private readonly u: Record<string, WebGLUniformLocation | null>;
  private worldW = 0;
  private worldH = 0;

  constructor(gl: WebGL2RenderingContext) {
    this.gl = gl;
    this.program = createProgram(gl, VERT, FRAG);
    this.tri = new FullscreenTriangle(gl);
    this.tex = new Texture2D(gl, { filter: 'nearest' });
    const names = ['uTiles', 'uViewport', 'uCenter', 'uZoom', 'uWorldSize', 'uOutside', 'uGrid', 'uHover', 'uSmooth'];
    this.u = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(this.program, n)]));
  }

  /** Uploads tile colours (RGBA8, one pixel per tile). */
  setTiles(width: number, height: number, rgba: Uint8Array): void {
    this.worldW = width;
    this.worldH = height;
    this.tex.uploadRGBA8(width, height, rgba);
  }

  /** `smooth` 0..1 blends from crisp tiles to bilinear filtering. */
  render(camera: Camera2D, opts: { grid: boolean; hover: { x: number; y: number } | null; outside: RGB; smooth?: number }): void {
    const { gl, u } = this;
    gl.useProgram(this.program);
    this.tex.bind(0);
    gl.uniform1i(u.uTiles, 0);
    gl.uniform2f(u.uViewport, camera.viewportWidth, camera.viewportHeight);
    gl.uniform2f(u.uCenter, camera.x, camera.y);
    gl.uniform1f(u.uZoom, camera.zoom);
    gl.uniform2f(u.uWorldSize, this.worldW, this.worldH);
    gl.uniform3f(u.uOutside, opts.outside[0] / 255, opts.outside[1] / 255, opts.outside[2] / 255);
    gl.uniform1f(u.uGrid, opts.grid ? 1 : 0);
    gl.uniform2f(u.uHover, opts.hover ? opts.hover.x : -1, opts.hover ? opts.hover.y : -1);
    gl.uniform1f(u.uSmooth, opts.smooth ?? 0);
    this.tri.draw();
  }

  dispose(): void {
    this.tri.dispose();
    this.tex.dispose();
    this.gl.deleteProgram(this.program);
  }
}
