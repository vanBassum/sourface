import { type Camera2D, Texture2D, createProgram } from '@engine';
import { ART_PER_WORLD } from '../world/local/scale';
import type { GameAssets } from './assets';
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
out vec4 outColor;
void main() {
  vec4 c = texture(uAtlas, vUv); // premultiplied
  if (c.a < 0.01) discard;
  outColor = c * uAlpha;
}`;

const FLOATS_PER_INSTANCE = 8;

/** Draws the objects of visible chunks as instanced, y-sorted pixel-art sprites. */
export class SpriteRenderer {
  private readonly gl: WebGL2RenderingContext;
  private readonly program: WebGLProgram;
  private readonly vao: WebGLVertexArrayObject;
  private readonly corners: WebGLBuffer;
  private readonly instances: WebGLBuffer;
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

    const names = ['uViewport', 'uCenter', 'uZoom', 'uAtlas', 'uAlpha'];
    this.u = Object.fromEntries(names.map((n) => [n, gl.getUniformLocation(this.program, n)]));
  }

  draw(chunks: readonly DetailChunk[], camera: Camera2D, alpha: number): void {
    if (alpha <= 0) return;
    if (!sameChunks(chunks, this.lastChunks)) {
      this.rebuild(chunks);
      this.lastChunks = chunks.slice();
    }
    if (this.count === 0) return;

    const { gl, u } = this;
    gl.useProgram(this.program);
    gl.enable(gl.BLEND);
    gl.blendFunc(gl.ONE, gl.ONE_MINUS_SRC_ALPHA);
    gl.uniform2f(u.uViewport, camera.viewportWidth, camera.viewportHeight);
    gl.uniform2f(u.uCenter, camera.x, camera.y);
    gl.uniform1f(u.uZoom, camera.zoom);
    gl.uniform1f(u.uAlpha, alpha);
    gl.uniform1i(u.uAtlas, 0);
    this.atlas.bind(0);
    gl.bindVertexArray(this.vao);
    gl.drawArraysInstanced(gl.TRIANGLE_STRIP, 0, 4, this.count);
    gl.bindVertexArray(null);
    gl.disable(gl.BLEND);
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

    const { frames, sprites } = this.assets;
    const aw = sprites.width;
    const ah = sprites.height;
    const data = new Float32Array(total * FLOATS_PER_INSTANCE);
    let count = 0;
    for (const i of order) {
      const [objects, o] = refs[i];
      const frame = frames[objects[o + 2]];
      if (!frame) continue;
      const flip = objects[o + 3] > 0;
      const left = objects[o] - (flip ? frame.w - frame.ax : frame.ax) / ART_PER_WORLD;
      const top = objects[o + 1] - frame.ay / ART_PER_WORLD;
      const u0 = frame.x / aw;
      const u1 = (frame.x + frame.w) / aw;
      const k = count++ * FLOATS_PER_INSTANCE;
      data[k] = left;
      data[k + 1] = top;
      data[k + 2] = frame.w / ART_PER_WORLD;
      data[k + 3] = frame.h / ART_PER_WORLD;
      data[k + 4] = flip ? u1 : u0;
      data[k + 5] = frame.y / ah;
      data[k + 6] = flip ? u0 : u1;
      data[k + 7] = (frame.y + frame.h) / ah;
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
    this.gl.deleteVertexArray(this.vao);
    this.gl.deleteProgram(this.program);
  }
}

function sameChunks(a: readonly DetailChunk[], b: readonly DetailChunk[]): boolean {
  if (a.length !== b.length) return false;
  for (let i = 0; i < a.length; i++) if (a[i] !== b[i]) return false;
  return true;
}
