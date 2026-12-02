/** Shared GLSL snippets. */

/** `worldToClip(vec2 world)` using the Camera2D uniforms. */
export const CAMERA_GLSL = `
uniform vec2 uViewport;
uniform vec2 uCenter;
uniform float uZoom;
vec4 worldToClip(vec2 world) {
  vec2 screen = (world - uCenter) * uZoom + uViewport * 0.5;
  vec2 clip = screen / uViewport * 2.0 - 1.0;
  return vec4(clip.x, -clip.y, 0.0, 1.0);
}`;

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
