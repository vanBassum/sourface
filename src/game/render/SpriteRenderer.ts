import { type Camera2D, Texture2D, createProgram } from '@engine';
import { ART_PER_WORLD } from '../world/local/scale';
import type { GameAssets, SpriteRect } from './assets';
import type { DetailChunk } from './DetailRenderer';
import { CAMERA_GLSL } from './glsl';

const VERT = `#version 300 es
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec4 aRect; // left, top, width, height (world units)
layout(location = 2) in vec4 aUv;   // u0, v0, u1, v1
out vec2 vUv;
${CAMERA_GLSL}
void main() {
  vUv = mix(aUv.xy, aUv.zw, aCorner);
  gl_Position = worldToClip(aRect.xy + aCorner * aRect.zw);
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
uniform sampler2D uAtlas;
uniform float uAlpha;
uniform vec3 uTint;
out vec4 outColor;
void main() {
  vec4 c = texture(uAtlas, vUv); // premultiplied
  if (c.a < 0.01) discard;
  outColor = vec4(c.rgb * uTint, c.a) * uAlpha;
}`;

const FLOATS_PER_INSTANCE = 8;
const BYTES_PER_INSTANCE = FLOATS_PER_INSTANCE * 4;

/** A sprite that moves (a person, a thought bubble): given anew every frame. */
export interface Actor {
  sprite: SpriteRect;
  /** Ground contact point in world units; also the depth it is sorted on. */
  x: number;
  y: number;
  flip?: boolean;
  /** Art pixels the sprite is raised above its ground point. */
  lift?: number;
  /** Drawn on top of everything instead of depth-sorted, and not darkened at night. */
  overlay?: boolean;
}

const WHITE: readonly [number, number, number] = [1, 1, 1];

/** Draws the objects of visible chunks as instanced, y-sorted pixel-art sprites, with actors sorted in between. */
export class SpriteRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly corners: WebGLBuffer;
  private readonly instances: WebGLBuffer;
  private readonly actorBuffer: WebGLBuffer;
  private actorData = new Float32Array(64 * FLOATS_PER_INSTANCE);
  /** Ground y of every static instance, in draw order (ascending). */
  private ys = new Float64Array(0);
  private readonly atlas: Texture2D;
  private readonly assets: GameAssets;
  private readonly u: Record<string, WebGLUniformLocation | null>;
  private lastChunks: readonly DetailChunk[] = [];
  private count = 0;

  constructor(gl: WebGL2RenderingContext, assets: GameAssets) {
    this.gl = gl;
    this.assets = assets;
    this.program = createProgram(gl, VERT, FRAG);
    // Sprites sit on an 8px grid in the atlas, so 3 mip levels stay clean.
    this.atlas = new Texture2D(gl, { mipLevels: 3 });
    this.atlas.uploadImage(assets.sprites);

    this.vao = gl.createVertexArray();
    this.corners = gl.createBuffer();
    this.instances = gl.createBuffer();
    this.actorBuffer = gl.createBuffer();
    gl.bindVertexArray(this.vao);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.corners);
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([0, 0, 1, 0, 0, 1, 1, 1]), gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);
    gl.vertexAttribPointer(0, 2, gl.FLOAT, false, 0, 0);
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    const stride = FLOATS_PER_INSTANCE * 4;
    gl.enableVertexAttribArray(1);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, stride, 0);
    gl.vertexAttribDivisor(1, 1);
    gl.enableVertexAttribArray(2);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, stride, 16);
    gl.vertexAttribDivisor(2, 1);
    gl.bindVertexArray(null);

    const names = ['uViewport', 'uCenter', 'uZoom', 'uAtlas', 'uAlpha', 'uTint'];
    this.u = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(this.program, n)]));
  }

  /** `tint` multiplies the colour of everything but overlays (daylight). */
  draw(chunks: readonly DetailChunk[], camera: Camera2D, alpha: number, actors: readonly Actor[] = [], tint: readonly [number, number, number] = WHITE): void {
    if (alpha <= 0) return;
    if (!sameChunks(chunks, this.lastChunks)) {
      this.rebuild(chunks);
      this.lastChunks = chunks.slice();
    }
    if (this.count === 0 && actors.length === 0) return;

    const { gl, u } = this;
    gl.useProgram(this.program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(u.uViewport, camera.viewportWidth, camera.viewportHeight);
    gl.uniform2f(u.uCenter, camera.x, camera.y);
    gl.uniform1f(u.uZoom, camera.zoom);
    gl.uniform1f(u.uAlpha, alpha);
    gl.uniform3f(u.uTint, tint[0], tint[1], tint[2]);
    gl.uniform1i(u.uAtlas, 0);
    this.atlas.bind(0);
    gl.bindVertexArray(this.vao);

    // Depth-sorted actors first (back to front), overlays after them.
    const sorted = actors.filter((a) => !a.overlay).sort((a, b) => a.y - b.y);
    const depthCount = sorted.length;
    for (const a of actors) if (a.overlay) sorted.push(a);
    if (sorted.length * FLOATS_PER_INSTANCE > this.actorData.length) this.actorData = new Float32Array(sorted.length * 2 * FLOATS_PER_INSTANCE);
    sorted.forEach((a, k) => {
      const x = Math.round(a.x * ART_PER_WORLD) / ART_PER_WORLD;
      const y = Math.round(a.y * ART_PER_WORLD) / ART_PER_WORLD;
      this.writeInstance(this.actorData, k, a.sprite, x, y - (a.lift ?? 0) / ART_PER_WORLD, a.flip ?? false);
    });
    if (sorted.length > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.actorBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.actorData.subarray(0, sorted.length * FLOATS_PER_INSTANCE), gl.DYNAMIC_DRAW);
    }

    // Static sprites in runs, with the actors that stand between them.
    let done = 0;
    let a = 0;
    while (a < depthCount) {
      const split = this.firstInFront(sorted[a].y);
      this.drawRun(this.instances, done, split - done);
      done = Math.max(done, split);
      let b = a + 1;
      while (b < depthCount && this.firstInFront(sorted[b].y) === split) b++;
      this.drawRun(this.actorBuffer, a, b - a);
      a = b;
    }
    this.drawRun(this.instances, done, this.count - done);
    gl.uniform3f(u.uTint, 1, 1, 1);
    this.drawRun(this.actorBuffer, depthCount, sorted.length - depthCount);

    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }

  /** Index of the first static instance standing in front of ground line `y`. */
  private firstInFront(y: number): number {
    let lo = 0;
    let hi = this.count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.ys[mid] <= y) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  private drawRun(buffer: WebGLBuffer, first: number, n: number): void {
    if (n <= 0) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    gl.vertexAttribPointer(1, 4, gl.FLOAT, false, BYTES_PER_INSTANCE, first * BYTES_PER_INSTANCE);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, BYTES_PER_INSTANCE, first * BYTES_PER_INSTANCE + 16);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }

  /** Writes instance `k`: the sprite with its anchor at world point (x, y). */
  private writeInstance(data: Float32Array, k: number, frame: SpriteRect, x: number, y: number, flip: boolean): void {
    const aw = this.assets.sprites.width;
    const ah = this.assets.sprites.height;
    const u0 = frame.x / aw;
    const u1 = (frame.x + frame.w) / aw;
    const o = k * FLOATS_PER_INSTANCE;
    data[o] = x - (flip ? frame.w - frame.ax : frame.ax) / ART_PER_WORLD;
    data[o + 1] = y - frame.ay / ART_PER_WORLD;
    data[o + 2] = frame.w / ART_PER_WORLD;
    data[o + 3] = frame.h / ART_PER_WORLD;
    data[o + 4] = flip ? u1 : u0;
    data[o + 5] = frame.y / ah;
    data[o + 6] = flip ? u0 : u1;
    data[o + 7] = (frame.y + frame.h) / ah;
  }

  /** Collects all objects of the given chunks, sorted back to front (by ground y). */
  private rebuild(chunks: readonly DetailChunk[]): void {
    let total = 0;
    for (const c of chunks) total += c.objects.length / 4;
    const ys = new Float64Array(total);
    const refs: [Float32Array, number][] = new Array(total);
    let n = 0;
    for (const c of chunks) {
      for (let o = 0; o < c.objects.length; o += 4) {
        ys[n] = c.objects[o + 1];
        refs[n++] = [c.objects, o];
      }
    }
    const order = Array.from({ length: total }, (_, i) => i).sort((a, b) => ys[a] - ys[b]);

    const { frames } = this.assets;
    const data = new Float32Array(total * FLOATS_PER_INSTANCE);
    this.ys = new Float64Array(total);
    let count = 0;
    for (const i of order) {
      const [objects, o] = refs[i];
      const frame = frames[objects[o + 2]];
      if (!frame) continue;
      this.ys[count] = ys[i];
      this.writeInstance(data, count++, frame, objects[o], objects[o + 1], objects[o + 3] > 0);
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * FLOATS_PER_INSTANCE), gl.DYNAMIC_DRAW);
    this.count = count;
  }

  dispose(): void {
    this.atlas.dispose();
    this.gl.deleteBuffer(this.corners);
    this.gl.deleteBuffer(this.instances);
    this.gl.deleteBuffer(this.actorBuffer);
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}

function sameChunks(a: readonly DetailChunk[], b: readonly DetailChunk[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
