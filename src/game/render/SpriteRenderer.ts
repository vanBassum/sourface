import { type Camera2D, type Projection, Texture2D, createProgram } from '@engine';
import { ART_PER_WORLD } from '../world/local/scale';
import type { GameAssets, SpriteRect } from './assets';
import type { DetailChunk } from './DetailRenderer';
import { CAMERA_GLSL, CAMERA_UNIFORMS, setCameraUniforms } from './glsl';

/** Art pixels of depth the depth buffer spans (half in front of the screen centre, half behind). */
const DEPTH_RANGE = 262144;

const VERT = `#version 300 es
layout(location = 0) in vec2 aCorner;
layout(location = 1) in vec2 aAnchor; // ground point, world units
layout(location = 2) in vec4 aBox;    // left, top, width, height: screen art pixels from the anchor
layout(location = 3) in vec4 aUv;     // u0, v0, u1, v1
layout(location = 4) in float aRaise; // art pixels added to the depth (lift and bias)
uniform float uArt;
out vec2 vUv;
flat out float vDepth;
${CAMERA_GLSL}
void main() {
  vUv = mix(aUv.xy, aUv.zw, aCorner);
  // Anchors snap to whole art pixels on screen, so sprites line up pixel for pixel with each other.
  vec2 anchor = floor(uProj * aAnchor * uArt + 0.5);
  vec2 centre = uProj * uCenter * uArt;
  vec2 art = anchor - centre + aBox.xy + aCorner * aBox.zw;
  gl_Position = screenToClip(art * (uZoom / uArt) + uViewport * 0.5);
  // Nearness of the anchor in art pixels (X + Y + Z, see scripts/assets/iso.ts), relative to the screen centre.
  vDepth = 2.0 * (uProj * (aAnchor - uCenter) * uArt).y + aRaise;
}`;

const FRAG = `#version 300 es
precision highp float;
in vec2 vUv;
flat in float vDepth;
uniform sampler2D uAtlas;
uniform sampler2D uDepth;
uniform float uAlpha;
uniform vec3 uTint;
out vec4 outColor;
void main() {
  vec4 c = texture(uAtlas, vUv); // premultiplied
  if (c.a < 0.01) discard;
  // Per-pixel depth: buildings hide what stands behind them and not what stands in front.
  ivec2 size = textureSize(uDepth, 0);
  vec4 d = texelFetch(uDepth, clamp(ivec2(vUv * vec2(size)), ivec2(0), size - 1), 0);
  if (d.b > 0.5) {
    float offset = (floor(d.r * 255.0 + 0.5) * 256.0 + floor(d.g * 255.0 + 0.5) - 32768.0) / 8.0;
    gl_FragDepth = clamp(0.5 - (vDepth + offset) / ${DEPTH_RANGE.toFixed(1)}, 0.0, 1.0);
  } else {
    // Soft pixels (shadows) lie on the ground and never hide anything.
    gl_FragDepth = 1.0;
  }
  outColor = vec4(c.rgb * uTint, c.a) * uAlpha;
}`;

const FLOATS_PER_INSTANCE = 11;
const BYTES_PER_INSTANCE = FLOATS_PER_INSTANCE * 4;

/** A sprite that moves (a person, a thought bubble): given anew every frame. */
export interface Actor {
  sprite: SpriteRect;
  /** Ground contact point in world units; how far down the screen it lies is the depth it is sorted on. */
  x: number;
  y: number;
  flip?: boolean;
  /** Art pixels the sprite is raised above its ground point. */
  lift?: number;
  /** Art pixels the sprite is moved to the right on screen. */
  shift?: number;
  /** Added to the depth, in screen art pixels: a little more draws it in front of things at the same spot. */
  bias?: number;
  /** Drawn on top of everything instead of depth-sorted, and not darkened at night. */
  overlay?: boolean;
}

const WHITE: readonly [number, number, number] = [1, 1, 1];

/** Draws the objects of visible chunks as instanced, depth-sorted pixel-art sprites, with actors sorted in between. */
export class SpriteRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly corners: WebGLBuffer;
  private readonly instances: WebGLBuffer;
  private readonly actorBuffer: WebGLBuffer;
  private actorData = new Float32Array(64 * FLOATS_PER_INSTANCE);
  /** Depth of every static instance, in draw order (ascending). */
  private depths = new Float64Array(0);
  private readonly atlas: Texture2D;
  private readonly depthAtlas: Texture2D;
  private readonly assets: GameAssets;
  private readonly u: Record<string, WebGLUniformLocation | null>;
  private lastChunks: readonly DetailChunk[] = [];
  private projection: Projection = [1, 0, 0, 1];
  private count = 0;

  constructor(gl: WebGL2RenderingContext, assets: GameAssets) {
    this.gl = gl;
    this.assets = assets;
    this.program = createProgram(gl, VERT, FRAG);
    // Sprites sit on an 8px grid in the atlas, so 3 mip levels stay clean.
    this.atlas = new Texture2D(gl, { mipLevels: 3 });
    this.atlas.uploadImage(assets.sprites);
    this.depthAtlas = new Texture2D(gl);
    this.depthAtlas.uploadImage(assets.spriteDepth, true);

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
    for (const loc of [1, 2, 3, 4]) {
      gl.enableVertexAttribArray(loc);
      gl.vertexAttribDivisor(loc, 1);
    }
    this.pointAttributes(0);
    gl.bindVertexArray(null);

    const names = [...CAMERA_UNIFORMS, 'uArt', 'uAtlas', 'uDepth', 'uAlpha', 'uTint'];
    this.u = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(this.program, n)]));
  }

  /** `tint` multiplies the colour of everything but overlays (daylight). */
  draw(chunks: readonly DetailChunk[], camera: Camera2D, alpha: number, actors: readonly Actor[] = [], tint: readonly [number, number, number] = WHITE): void {
    if (alpha <= 0) return;
    if (!sameChunks(chunks, this.lastChunks) || camera.projection !== this.projection) {
      this.projection = camera.projection;
      this.rebuild(chunks);
      this.lastChunks = chunks.slice();
    }
    if (this.count === 0 && actors.length === 0) return;

    const { gl, u } = this;
    gl.useProgram(this.program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    setCameraUniforms(gl, u, camera);
    gl.uniform1f(u.uArt, ART_PER_WORLD);
    gl.uniform1f(u.uAlpha, alpha);
    gl.uniform3f(u.uTint, tint[0], tint[1], tint[2]);
    gl.uniform1i(u.uAtlas, 0);
    gl.uniform1i(u.uDepth, 1);
    this.atlas.bind(0);
    this.depthAtlas.bind(1);
    gl.bindVertexArray(this.vao);
    gl.enable(gl.DEPTH_TEST);
    gl.depthFunc(gl.LEQUAL);
    gl.depthMask(true);
    gl.clear(gl.DEPTH_BUFFER_BIT);

    // Depth-sorted actors first (back to front), overlays after them.
    const sorted: { a: Actor; d: number }[] = [];
    for (const a of actors) if (!a.overlay) sorted.push({ a, d: this.depth(a.x, a.y) + (a.bias ?? 0) });
    sorted.sort((p, q) => p.d - q.d);
    const depthCount = sorted.length;
    for (const a of actors) if (a.overlay) sorted.push({ a, d: Infinity });
    if (sorted.length * FLOATS_PER_INSTANCE > this.actorData.length) this.actorData = new Float32Array(sorted.length * 2 * FLOATS_PER_INSTANCE);
    sorted.forEach(({ a }, k) => this.writeInstance(this.actorData, k, a.sprite, a.x, a.y, a.flip ?? false, a.shift ?? 0, a.lift ?? 0, a.bias ?? 0));
    if (sorted.length > 0) {
      gl.bindBuffer(gl.ARRAY_BUFFER, this.actorBuffer);
      gl.bufferData(gl.ARRAY_BUFFER, this.actorData.subarray(0, sorted.length * FLOATS_PER_INSTANCE), gl.DYNAMIC_DRAW);
    }

    // Static sprites in runs, with the actors that stand between them.
    let done = 0;
    let a = 0;
    while (a < depthCount) {
      const split = this.firstInFront(sorted[a].d);
      this.drawRun(this.instances, done, split - done);
      done = Math.max(done, split);
      let b = a + 1;
      while (b < depthCount && this.firstInFront(sorted[b].d) === split) b++;
      this.drawRun(this.actorBuffer, a, b - a);
      a = b;
    }
    this.drawRun(this.instances, done, this.count - done);
    gl.uniform3f(u.uTint, 1, 1, 1);
    gl.disable(gl.DEPTH_TEST);
    this.drawRun(this.actorBuffer, depthCount, sorted.length - depthCount);

    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
  }

  /** Sort depth of a ground point: how far down the screen it lies, in art pixels. */
  private depth(x: number, y: number): number {
    const p = this.projection;
    return (p[2] * x + p[3] * y) * ART_PER_WORLD;
  }

  /** Index of the first static instance standing in front of depth `d`. */
  private firstInFront(d: number): number {
    let lo = 0;
    let hi = this.count;
    while (lo < hi) {
      const mid = (lo + hi) >> 1;
      if (this.depths[mid] <= d) lo = mid + 1;
      else hi = mid;
    }
    return lo;
  }

  /** Points the instance attributes at instance `first` of the bound buffer. */
  private pointAttributes(first: number): void {
    const gl = this.gl;
    const base = first * BYTES_PER_INSTANCE;
    gl.vertexAttribPointer(1, 2, gl.FLOAT, false, BYTES_PER_INSTANCE, base);
    gl.vertexAttribPointer(2, 4, gl.FLOAT, false, BYTES_PER_INSTANCE, base + 8);
    gl.vertexAttribPointer(3, 4, gl.FLOAT, false, BYTES_PER_INSTANCE, base + 24);
    gl.vertexAttribPointer(4, 1, gl.FLOAT, false, BYTES_PER_INSTANCE, base + 40);
  }

  private drawRun(buffer: WebGLBuffer, first: number, n: number): void {
    if (n <= 0) return;
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, buffer);
    this.pointAttributes(first);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, n);
  }

  /**
   * Writes instance `k`: the sprite with its anchor at world point (x, y), moved `shift` right and `lift` up on screen.
   * A lifted sprite is that much nearer (it stands on something); `bias` (screen art pixels) brings it nearer still.
   */
  private writeInstance(data: Float32Array, k: number, frame: SpriteRect, x: number, y: number, flip: boolean, shift = 0, lift = 0, bias = 0): void {
    const aw = this.assets.sprites.width;
    const ah = this.assets.sprites.height;
    const u0 = frame.x / aw;
    const u1 = (frame.x + frame.w) / aw;
    const o = k * FLOATS_PER_INSTANCE;
    data[o] = x;
    data[o + 1] = y;
    data[o + 2] = shift - (flip ? frame.w - frame.ax : frame.ax);
    data[o + 3] = -lift - frame.ay;
    data[o + 4] = frame.w;
    data[o + 5] = frame.h;
    data[o + 6] = flip ? u1 : u0;
    data[o + 7] = frame.y / ah;
    data[o + 8] = flip ? u0 : u1;
    data[o + 9] = (frame.y + frame.h) / ah;
    data[o + 10] = lift + 2 * bias;
  }

  /** Collects all objects of the given chunks, sorted back to front. */
  private rebuild(chunks: readonly DetailChunk[]): void {
    let total = 0;
    for (const c of chunks) total += c.objects.length / 4;
    const depths = new Float64Array(total);
    const refs: [Float32Array, number][] = new Array(total);
    let n = 0;
    for (const c of chunks) {
      for (let o = 0; o < c.objects.length; o += 4) {
        depths[n] = this.depth(c.objects[o], c.objects[o + 1]);
        refs[n++] = [c.objects, o];
      }
    }
    const order = Array.from({ length: total }, (_, i) => i).sort((a, b) => depths[a] - depths[b]);

    const { frames } = this.assets;
    const data = new Float32Array(total * FLOATS_PER_INSTANCE);
    this.depths = new Float64Array(total);
    let count = 0;
    for (const i of order) {
      const [objects, o] = refs[i];
      const frame = frames[objects[o + 2]];
      if (!frame) continue;
      this.depths[count] = depths[i];
      this.writeInstance(data, count++, frame, objects[o], objects[o + 1], objects[o + 3] > 0);
    }
    const gl = this.gl;
    gl.bindBuffer(gl.ARRAY_BUFFER, this.instances);
    gl.bufferData(gl.ARRAY_BUFFER, data.subarray(0, count * FLOATS_PER_INSTANCE), gl.DYNAMIC_DRAW);
    this.count = count;
  }

  dispose(): void {
    this.atlas.dispose();
    this.depthAtlas.dispose();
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
