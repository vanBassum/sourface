/**
 * Low-poly models for the 3D scene test: houses, trees, fences, stalls, a well and people.
 * One unit is one game tile (16 art pixels). X runs east, Z south, Y up; fronts face south (+Z).
 * Everything is built from flat-shaded primitives so real light and shadows do the shading.
 */
import * as THREE from 'three';
import { Rng } from '@engine/math/Rng';

const materials = new Map<string, THREE.MeshStandardMaterial>();

/** A shared flat-shaded material per colour (and per side), so a scene full of models stays cheap. */
export function mat(color: string, doubleSided = false): THREE.MeshStandardMaterial {
  const key = `${color}|${doubleSided}`;
  let m = materials.get(key);
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, flatShading: true, roughness: 0.9, side: doubleSided ? THREE.DoubleSide : THREE.FrontSide });
    materials.set(key, m);
  }
  return m;
}

/** Window glass: glows warm at night (see main.ts). */
export const windowGlass = new THREE.MeshStandardMaterial({ color: '#7fa8c4', roughness: 0.3, emissive: '#ffc766', emissiveIntensity: 0 });

function box(w: number, h: number, d: number, material: THREE.Material, x = 0, y = 0, z = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  return mesh;
}

function trianglesGeometry(points: THREE.Vector3[]): THREE.BufferGeometry {
  const geometry = new THREE.BufferGeometry().setFromPoints(points);
  geometry.computeVertexNormals();
  return geometry;
}

const v = (x: number, y: number, z: number): THREE.Vector3 => new THREE.Vector3(x, y, z);

// --- houses ---

export interface HouseSpec {
  /** Footprint in tiles: width along X (the front), depth along Z. */
  w: number;
  d: number;
  wallH: number;
  /** Ridge height above the top of the walls. */
  rise: number;
  wall: string;
  roof: string;
  door: string;
  /** Half-timbering: dark beams over the walls. */
  timber?: boolean;
  /** Hipped roof (four slopes) instead of a gable; needs w ≥ d. */
  hip?: boolean;
  /** Chimney position along the width, 0 (west) .. 1 (east). */
  chimney?: number;
  /** Two storeys of windows. */
  twoStorey?: boolean;
  /** Tile column (from the west) the door is in. */
  doorCell: number;
}

const OVERHANG = 0.3;
const BEAM = '#3b2618';
const STONE = '#8a8580';
const FRAME = '#e9e1cf';

/**
 * Gable roof over a w × d footprint, ridge along X, its base at the top of the walls (y = 0).
 * Returns the slopes and the two wall-coloured gable triangles separately.
 */
function gableRoof(w: number, d: number, rise: number): { slopes: THREE.BufferGeometry; gables: THREE.BufferGeometry } {
  const W = w / 2 + OVERHANG;
  const D = d / 2 + OVERHANG;
  // The slope continues past the walls, so its eaves sit a little lower than the wall top.
  const eaveY = -OVERHANG * (rise / (d / 2));
  const slopes = trianglesGeometry([
    // South slope.
    v(-W, eaveY, D), v(W, eaveY, D), v(W, rise, 0),
    v(-W, eaveY, D), v(W, rise, 0), v(-W, rise, 0),
    // North slope.
    v(W, eaveY, -D), v(-W, eaveY, -D), v(-W, rise, 0),
    v(W, eaveY, -D), v(-W, rise, 0), v(W, rise, 0),
  ]);
  const x = w / 2;
  const gables = trianglesGeometry([
    v(x, 0, d / 2), v(x, 0, -d / 2), v(x, rise, 0),
    v(-x, 0, -d / 2), v(-x, 0, d / 2), v(-x, rise, 0),
  ]);
  return { slopes, gables };
}

/** Hipped roof: four slopes, the ridge shortened by the depth at both ends. */
function hipRoof(w: number, d: number, rise: number): THREE.BufferGeometry {
  const W = w / 2 + OVERHANG;
  const D = d / 2 + OVERHANG;
  const eaveY = -OVERHANG * (rise / (d / 2));
  const sw = v(-W, eaveY, D);
  const se = v(W, eaveY, D);
  const ne = v(W, eaveY, -D);
  const nw = v(-W, eaveY, -D);
  const ridgeW = v(-W + D, rise, 0);
  const ridgeE = v(W - D, rise, 0);
  return trianglesGeometry([
    sw, se, ridgeE, sw, ridgeE, ridgeW,
    ne, nw, ridgeW, ne, ridgeW, ridgeE,
    se, ne, ridgeE,
    nw, sw, ridgeW,
  ]);
}

/** A window with frame and sill on a wall facing +Z (rotate the result for other walls). */
function windowPane(x: number, y: number, z: number): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.42, 0.48, 0.04, mat(FRAME), 0, 0, 0));
  g.add(box(0.32, 0.38, 0.06, windowGlass, 0, 0, 0.01));
  g.add(box(0.03, 0.38, 0.08, mat(FRAME), 0, 0, 0.01));
  g.add(box(0.5, 0.05, 0.12, mat(FRAME), 0, -0.26, 0.04));
  g.position.set(x, y, z);
  return g;
}

/** Dark beams over the walls: corner posts, a post at every tile, and rails at the bottom, middle and top. */
function timberFrame(w: number, d: number, wallH: number, twoStorey: boolean): THREE.Group {
  const g = new THREE.Group();
  const t = 0.07;
  const beam = mat(BEAM);
  const railYs = [0.2, wallH - t / 2, ...(twoStorey ? [wallH / 2] : [])];
  for (const z of [d / 2, -d / 2]) {
    for (let i = 0; i <= w; i++) g.add(box(t, wallH, t, beam, -w / 2 + i, wallH / 2, z));
    for (const y of railYs) g.add(box(w + t, t, t, beam, 0, y, z));
  }
  for (const x of [w / 2, -w / 2]) {
    for (let i = 1; i < d; i++) g.add(box(t, wallH, t, beam, x, wallH / 2, -d / 2 + i));
    for (const y of railYs) g.add(box(t, t, d + t, beam, x, y, 0));
  }
  return g;
}

export function house(spec: HouseSpec): THREE.Group {
  const { w, d, wallH, rise } = spec;
  const g = new THREE.Group();
  g.add(box(w + 0.1, 0.18, d + 0.1, mat(STONE), 0, 0.09, 0));
  g.add(box(w, wallH, d, mat(spec.wall), 0, wallH / 2, 0));
  if (spec.timber) g.add(timberFrame(w, d, wallH, spec.twoStorey ?? false));

  const storeyYs = spec.twoStorey ? [wallH * 0.28, wallH * 0.75] : [wallH * 0.55];
  for (let cell = 0; cell < w; cell++) {
    const x = -w / 2 + cell + 0.5;
    storeyYs.forEach((y, storey) => {
      if (storey > 0 || cell !== spec.doorCell) g.add(windowPane(x, y, d / 2 + 0.02));
      const back = windowPane(x, y, -d / 2 - 0.02);
      back.rotation.y = Math.PI;
      g.add(back);
    });
  }
  for (const side of [1, -1]) {
    const pane = windowPane(side * (w / 2 + 0.02), storeyYs[storeyYs.length - 1], 0);
    pane.rotation.y = (side * Math.PI) / 2;
    g.add(pane);
  }

  const doorX = -w / 2 + spec.doorCell + 0.5;
  g.add(box(0.5, 0.82, 0.06, mat(FRAME), doorX, 0.41 + 0.15, d / 2 + 0.01));
  g.add(box(0.4, 0.75, 0.08, mat(spec.door), doorX, 0.375 + 0.15, d / 2 + 0.02));
  g.add(box(0.7, 0.1, 0.35, mat(STONE), doorX, 0.05, d / 2 + 0.2));

  const roof = new THREE.Group();
  roof.position.y = wallH;
  if (spec.hip) {
    roof.add(new THREE.Mesh(hipRoof(w, d, rise), mat(spec.roof, true)));
  } else {
    const { slopes, gables } = gableRoof(w, d, rise);
    roof.add(new THREE.Mesh(slopes, mat(spec.roof, true)));
    roof.add(new THREE.Mesh(gables, mat(spec.wall, true)));
  }
  g.add(roof);

  if (spec.chimney !== undefined) {
    const h = rise + 0.5;
    g.add(box(0.32, h, 0.32, mat(STONE), (spec.chimney - 0.5) * w * 0.8, wallH + h / 2, -d * 0.18));
  }
  return g;
}

// --- vegetation ---

const LEAVES = ['#4f8f38', '#5f9e3c', '#447f34', '#6aa844'];

export function broadleafTree(rng: Rng): THREE.Group {
  const g = new THREE.Group();
  const trunkH = rng.range(0.5, 0.8);
  g.add(box(0.14, trunkH, 0.14, mat('#6b4a2e'), 0, trunkH / 2, 0));
  const blobs = rng.int(2, 4);
  for (let i = 0; i < blobs; i++) {
    const r = rng.range(0.35, 0.55);
    const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat(LEAVES[rng.int(0, LEAVES.length)]));
    blob.position.set(rng.range(-0.25, 0.25), trunkH + r * 0.8 + i * 0.25, rng.range(-0.25, 0.25));
    blob.rotation.set(rng.next() * 3, rng.next() * 3, 0);
    g.add(blob);
  }
  return g;
}

export function pineTree(rng: Rng): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.12, 0.4, 0.12, mat('#5a3d26'), 0, 0.2, 0));
  const layers = rng.int(3, 5);
  for (let i = 0; i < layers; i++) {
    const r = 0.55 - i * 0.12;
    const cone = new THREE.Mesh(new THREE.ConeGeometry(r, 0.6, 7), mat(i % 2 ? '#2f6a44' : '#2a5e3c'));
    cone.position.y = 0.55 + i * 0.32;
    cone.rotation.y = rng.next() * Math.PI;
    g.add(cone);
  }
  return g;
}

export function bush(rng: Rng): THREE.Mesh {
  const r = rng.range(0.18, 0.3);
  const mesh = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 0), mat(LEAVES[rng.int(0, LEAVES.length)]));
  mesh.position.y = r * 0.7;
  return mesh;
}

// --- village things ---

/** A fence from a to b (ground points), posts about every half tile. */
export function fence(a: THREE.Vector2, b: THREE.Vector2): THREE.Group {
  const g = new THREE.Group();
  const wood = mat('#8c6644');
  const length = a.distanceTo(b);
  const posts = Math.max(1, Math.round(length / 0.5));
  for (let i = 0; i <= posts; i++) {
    const p = a.clone().lerp(b, i / posts);
    g.add(box(0.07, 0.45, 0.07, wood, p.x, 0.225, p.y));
  }
  const mid = a.clone().add(b).multiplyScalar(0.5);
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  for (const y of [0.18, 0.36]) {
    const rail = box(length, 0.04, 0.03, wood, mid.x, y, mid.y);
    rail.rotation.y = -angle;
    g.add(rail);
  }
  return g;
}

/** A market stall with a striped canopy in `stripe` and white. */
export function stall(stripe: string): THREE.Group {
  const g = new THREE.Group();
  const wood = mat('#86603a');
  g.add(box(1.6, 0.55, 0.6, wood, 0, 0.275, 0.2));
  g.add(box(1.7, 0.06, 0.7, mat('#a8804e'), 0, 0.58, 0.2));
  for (const x of [-0.8, 0.8]) for (const z of [-0.35, 0.45]) g.add(box(0.07, 1.4, 0.07, wood, x, 0.7, z));
  for (let i = 0; i < 6; i++) {
    const strip = box(1.8 / 6, 0.05, 1.1, mat(i % 2 ? '#f6f0e0' : stripe), -0.9 + (i + 0.5) * (1.8 / 6), 1.45, 0.1);
    strip.rotation.x = 0.25;
    g.add(strip);
  }
  const fruit = ['#f4dc4a', '#e8803a', '#d8574a'];
  for (let i = 0; i < 9; i++) {
    const s = new THREE.Mesh(new THREE.IcosahedronGeometry(0.07, 0), mat(fruit[i % 3]));
    s.position.set(-0.6 + (i % 5) * 0.3, 0.66, 0.05 + Math.floor(i / 5) * 0.25);
    g.add(s);
  }
  return g;
}

export function well(): THREE.Group {
  const g = new THREE.Group();
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.5, 0.5, 10), mat(STONE)));
  g.children[0].position.y = 0.25;
  const water = new THREE.Mesh(new THREE.CylinderGeometry(0.36, 0.36, 0.02, 10), mat('#3d6e8e'));
  water.position.y = 0.42;
  g.add(water);
  for (const x of [-0.42, 0.42]) g.add(box(0.07, 1.1, 0.07, mat('#6b4a2e'), x, 0.8, 0));
  const roof = new THREE.Mesh(new THREE.ConeGeometry(0.7, 0.45, 4), mat('#933c2c'));
  roof.position.y = 1.55;
  roof.rotation.y = Math.PI / 4;
  g.add(roof);
  return g;
}

/** A person; their legs swing with `walk` (radians of the stride). */
export class Person {
  readonly group = new THREE.Group();
  private readonly legs: THREE.Mesh[] = [];

  constructor(shirt: string, hair: string) {
    const legMat = mat('#3a3f52');
    for (const x of [-0.06, 0.06]) {
      const leg = box(0.08, 0.3, 0.08, legMat);
      leg.geometry.translate(0, -0.15, 0);
      leg.position.set(x, 0.3, 0);
      this.legs.push(leg);
      this.group.add(leg);
    }
    this.group.add(box(0.26, 0.32, 0.16, mat(shirt), 0, 0.46, 0));
    this.group.add(box(0.2, 0.2, 0.2, mat('#e8b88f'), 0, 0.73, 0));
    this.group.add(box(0.22, 0.08, 0.22, mat(hair), 0, 0.85, 0));
  }

  pose(walk: number): void {
    this.legs[0].rotation.x = Math.sin(walk) * 0.5;
    this.legs[1].rotation.x = -Math.sin(walk) * 0.5;
  }
}
