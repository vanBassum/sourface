import type { Camera2D } from '@engine';

/** Shared GLSL snippets. */

/** `worldToClip(vec2 world)` and `screenToClip(vec2 screen)` using the Camera2D uniforms (see setCameraUniforms). */
export const CAMERA_GLSL = `
uniform vec2 uViewport;
uniform vec2 uCenter;
uniform float uZoom;
uniform mat2 uProj;
vec4 screenToClip(vec2 screen) {
  vec2 clip = screen / uViewport * 2.0 - 1.0;
  return vec4(clip.x, -clip.y, 0.0, 1.0);
}
vec4 worldToClip(vec2 world) {
  return screenToClip(uProj * (world - uCenter) * uZoom + uViewport * 0.5);
}`;

/** Uniform names CAMERA_GLSL needs. */
export const CAMERA_UNIFORMS = ['uViewport', 'uCenter', 'uZoom', 'uProj', 'uProjInv'] as const;

/** Sets the camera uniforms (any that the program does not use are skipped). */
export function setCameraUniforms(gl: WebGL2RenderingContext, u: Record<string, WebGLUniformLocation | null>, camera: Camera2D): void {
  gl.uniform2f(u.uViewport, camera.viewportWidth, camera.viewportHeight);
  gl.uniform2f(u.uCenter, camera.x, camera.y);
  gl.uniform1f(u.uZoom, camera.zoom);
  if (u.uProj) gl.uniformMatrix2fv(u.uProj, false, camera.projectionMat2());
  if (u.uProjInv) gl.uniformMatrix2fv(u.uProjInv, false, camera.inverseMat2());
}

/** `hash01(vec2 p)`: stateless hash of an integer coordinate to [0, 1). */
export const HASH_GLSL = `
float hash01(vec2 p) {
  uvec2 q = uvec2(ivec2(p));
  q = q * 1664525u + 1013904223u;
  q.x += q.y * 1664525u;
  q.y += q.x * 1664525u;
  q ^= q >> 16u;
  q.x += q.y * 1664525u;
  q.y += q.x * 1664525u;
  q ^= q >> 16u;
  return float(q.x ^ q.y) / 4294967296.0;
}`;
