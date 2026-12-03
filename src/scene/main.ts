/**
 * 3D look test: a small village in low-poly 3D with real sunlight and shadows, to compare against the pixel-art
 * game. Nothing here is used by the game.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { Rng } from '@engine/math/Rng';
import { type HouseSpec, Person, broadleafTree, bush, fence, house, mat, pineTree, stall, well, windowGlass } from './models';

function element<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} not found`);
  return el as T;
}

const view = element<HTMLCanvasElement>('view');
const styleSelect = element<HTMLSelectElement>('style');
const cameraSelect = element<HTMLSelectElement>('camera');
const timeSlider = element<HTMLInputElement>('time');
const timeLabel = element<HTMLSpanElement>('timeLabel');
const playToggle = element<HTMLInputElement>('play');
const shadowToggle = element<HTMLInputElement>('shadows');

const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
const scene = new THREE.Scene();

// --- the village ---

const WORLD = 44;
const rng = new Rng(7);

function ground(): THREE.Mesh {
  const geometry = new THREE.PlaneGeometry(WORLD, WORLD, 88, 88);
  geometry.rotateX(-Math.PI / 2);
  const colors: number[] = [];
  const grass = [new THREE.Color('#5f9a3e'), new THREE.Color('#6aa544'), new THREE.Color('#578f3a')];
  for (let i = 0; i < geometry.attributes.position.count; i++) {
    const c = grass[rng.int(0, grass.length)];
    colors.push(c.r, c.g, c.b);
  }
  geometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  return new THREE.Mesh(geometry, new THREE.MeshStandardMaterial({ vertexColors: true, flatShading: true, roughness: 1 }));
}

/** A flat strip of dirt from a to b, `width` wide. */
function path(a: THREE.Vector2, b: THREE.Vector2, width: number): THREE.Mesh {
  const length = a.distanceTo(b) + width;
  const strip = new THREE.Mesh(new THREE.BoxGeometry(length, 0.04, width), mat('#a78558'));
  strip.position.set((a.x + b.x) / 2, 0.02, (a.y + b.y) / 2);
  strip.rotation.y = -Math.atan2(b.y - a.y, b.x - a.x);
  return strip;
}

function field(x: number, z: number, w: number, d: number): THREE.Group {
  const g = new THREE.Group();
  const soil = new THREE.Mesh(new THREE.BoxGeometry(w, 0.06, d), mat('#6e4e32'));
  soil.position.y = 0.03;
  g.add(soil);
  for (let row = 0; row < d * 2; row++) {
    for (let col = 0; col < w * 2; col++) {
      const crop = new THREE.Mesh(new THREE.IcosahedronGeometry(0.12, 0), mat(row % 3 ? '#6fae48' : '#8cc152'));
      crop.position.set(-w / 2 + 0.25 + col * 0.5, 0.12, -d / 2 + 0.25 + row * 0.5);
      g.add(crop);
    }
  }
  g.position.set(x, 0, z);
  return g;
}

function place(object: THREE.Object3D, x: number, z: number, turnY = 0): void {
  object.position.set(x, object.position.y, z);
  object.rotation.y = turnY;
  scene.add(object);
}

const one = { wallH: 1.5, rise: 1.6 } as const;
const two = { wallH: 2.4, rise: 1.7, twoStorey: true } as const;
const HOUSES: { spec: HouseSpec; x: number; z: number; facing: 'south' | 'north' | 'east' }[] = [
  { spec: { ...one, w: 4, d: 3, wall: '#e8d6ae', roof: '#b8523a', door: '#7a4e2e', timber: true, chimney: 0.15, doorCell: 1 }, x: -9, z: -3.5, facing: 'south' },
  { spec: { ...one, w: 4, d: 3, wall: '#e2c088', roof: '#c9a74c', door: '#366442', timber: true, hip: true, doorCell: 1 }, x: -3.5, z: -3.5, facing: 'south' },
  { spec: { ...one, w: 4, d: 3, wall: '#a89c8e', roof: '#3f4e60', door: '#38587c', chimney: 0.85, doorCell: 2 }, x: 8, z: -3.5, facing: 'south' },
  { spec: { ...two, w: 5, d: 3, wall: '#e8d6ae', roof: '#84603c', door: '#366442', timber: true, chimney: 0.1, doorCell: 2 }, x: -8.5, z: 4, facing: 'north' },
  { spec: { ...two, w: 3, d: 3, wall: '#e0b09c', roof: '#b8523a', door: '#38587c', timber: true, chimney: 0.7, doorCell: 1 }, x: 7, z: 4, facing: 'north' },
  { spec: { ...two, w: 5, d: 4, wall: '#e8d6ae', roof: '#b8523a', door: '#7a4e2e', timber: true, hip: true, chimney: 0.75, doorCell: 2 }, x: 12.5, z: 4.5, facing: 'north' },
  { spec: { ...one, wallH: 1.2, rise: 1.3, w: 3, d: 2, wall: '#8c6644', roof: '#925e38', door: '#366442', chimney: 0.85, doorCell: 1 }, x: -3, z: 9, facing: 'east' },
];
const FACING_TURN = { south: 0, north: Math.PI, east: Math.PI / 2 } as const;

scene.add(ground());
scene.add(path(new THREE.Vector2(-20, 0), new THREE.Vector2(20, 0), 1.6));
scene.add(path(new THREE.Vector2(2, 0), new THREE.Vector2(2, 20), 1.3));
scene.add(path(new THREE.Vector2(2, 0), new THREE.Vector2(2, -20), 1.3));
const plaza = new THREE.Mesh(new THREE.CylinderGeometry(3, 3, 0.06, 16), mat('#9a948a'));
plaza.position.set(2, 0.03, 0);
scene.add(plaza);

for (const h of HOUSES) place(house(h.spec), h.x, h.z, FACING_TURN[h.facing]);
place(well(), 2, 0);
place(stall('#f2cf4a'), 0, -2.2);
place(stall('#d8574a'), 4.2, 2.2, Math.PI);
scene.add(field(-8, 10, 5, 3));
scene.add(field(9, -10, 6, 3));

const F = (x: number, z: number): THREE.Vector2 => new THREE.Vector2(x, z);
scene.add(fence(F(-11.2, -1.2), F(-11.2, -6)));
scene.add(fence(F(-11.2, -6), F(-1.3, -6)));
scene.add(fence(F(-1.3, -6), F(-1.3, -1.2)));
scene.add(fence(F(-10.8, 8.2), F(-5.2, 8.2)));
scene.add(fence(F(-10.8, 8.2), F(-10.8, 11.8)));
scene.add(fence(F(5.6, -8.2), F(12.4, -8.2)));

/** Keeps trees off the roads, the plaza and the houses. */
function isFree(x: number, z: number): boolean {
  if (Math.abs(z) < 1.6 || Math.abs(x - 2) < 1.4 || Math.hypot(x - 2, z) < 3.6) return false;
  if (Math.abs(x) > WORLD / 2 - 1 || Math.abs(z) > WORLD / 2 - 1) return false;
  for (const h of HOUSES) {
    const across = h.facing === 'east' ? h.spec.d : h.spec.w;
    const along = h.facing === 'east' ? h.spec.w : h.spec.d;
    if (Math.abs(x - h.x) < across / 2 + 1.2 && Math.abs(z - h.z) < along / 2 + 1.2) return false;
  }
  if (Math.abs(x + 8) < 3.5 && Math.abs(z - 10) < 2.5) return false;
  if (Math.abs(x - 9) < 4 && Math.abs(z + 10) < 2.5) return false;
  return true;
}

for (let placed = 0, tries = 0; placed < 70 && tries < 2000; tries++) {
  const x = rng.range(-WORLD / 2, WORLD / 2);
  const z = rng.range(-WORLD / 2, WORLD / 2);
  if (!isFree(x, z)) continue;
  // More trees towards the edges, so the village sits in a clearing.
  if (rng.next() > Math.max(Math.abs(x), Math.abs(z)) / 12) continue;
  const tree = rng.next() < 0.3 ? pineTree(rng) : broadleafTree(rng);
  tree.scale.setScalar(rng.range(0.9, 1.4));
  place(tree, x, z, rng.next() * Math.PI * 2);
  placed++;
}
for (let placed = 0, tries = 0; placed < 40 && tries < 1000; tries++) {
  const x = rng.range(-16, 16);
  const z = rng.range(-14, 14);
  if (!isFree(x, z)) continue;
  place(bush(rng), x, z);
  placed++;
}

const SHIRTS = ['#c4473a', '#3f6fb0', '#d9a43a', '#5a8f4a', '#8a5aa8', '#e07a4a'];
const HAIR = ['#2e1c12', '#6b4a2e', '#c9a050', '#1c1c1c'];
/** People walk to and fro along the main road (or the cross road, `alongZ`). */
const walkers = Array.from({ length: 8 }, (_, i) => {
  const person = new Person(SHIRTS[i % SHIRTS.length], HAIR[i % HAIR.length]);
  scene.add(person.group);
  return { person, alongZ: i % 3 === 2, lane: rng.range(-0.45, 0.45), phase: rng.next() * Math.PI * 2, speed: rng.range(0.6, 1), reach: rng.range(6, 15) };
});

function moveWalkers(seconds: number): void {
  for (const w of walkers) {
    const t = seconds * w.speed * (1 / w.reach) + w.phase;
    const along = Math.sin(t) * w.reach;
    const heading = Math.cos(t) >= 0 ? 1 : -1;
    if (w.alongZ) {
      w.person.group.position.set(2 + w.lane, 0, along);
      w.person.group.rotation.y = heading > 0 ? 0 : Math.PI;
    } else {
      w.person.group.position.set(along, 0, w.lane);
      w.person.group.rotation.y = heading > 0 ? Math.PI / 2 : -Math.PI / 2;
    }
    w.person.pose(seconds * 8 * w.speed + w.phase);
  }
}

scene.traverse((object) => {
  if (object instanceof THREE.Mesh) {
    object.castShadow = true;
    object.receiveShadow = true;
  }
});

// --- light ---

const sun = new THREE.DirectionalLight('#ffffff', 3);
sun.castShadow = true;
sun.shadow.mapSize.set(4096, 4096);
const shadowRange = WORLD / 2 + 2;
Object.assign(sun.shadow.camera, { left: -shadowRange, right: shadowRange, top: shadowRange, bottom: -shadowRange, near: 1, far: 120 });
sun.shadow.bias = -0.0004;
sun.shadow.normalBias = 0.03;
scene.add(sun, sun.target);

const moon = new THREE.DirectionalLight('#8aa4d6', 0);
moon.position.set(-20, 30, -10);
scene.add(moon);

const sky = new THREE.HemisphereLight('#bcd8f0', '#5a6a3a', 1);
scene.add(sky);

const DAY_SKY = new THREE.Color('#9cc8e8');
const DUSK_SKY = new THREE.Color('#e8a070');
const NIGHT_SKY = new THREE.Color('#141c30');
const NOON_SUN = new THREE.Color('#fff6e8');
const LOW_SUN = new THREE.Color('#ffa860');

const clamp01 = (x: number): number => Math.min(1, Math.max(0, x));

/** Sun and sky for an hour of the day: it rises in the east at 6, stands in the south at 12, sets in the west at 18. */
function setTime(hour: number): void {
  const angle = ((hour - 6) / 12) * Math.PI;
  const height = Math.sin(angle);
  const day = clamp01(height * 4);
  const low = 1 - clamp01(height * 2.5);
  sun.position.set(Math.cos(angle) * 30, Math.max(height, 0.05) * 40, 18);
  sun.intensity = 3.6 * day;
  sun.color.copy(NOON_SUN).lerp(LOW_SUN, low);
  moon.intensity = 0.5 * (1 - day);
  sky.intensity = 0.3 + 0.55 * day;
  const background = NIGHT_SKY.clone().lerp(DUSK_SKY, day).lerp(DAY_SKY, clamp01(height * 3 - 0.3));
  scene.background = background;
  windowGlass.emissiveIntensity = 1.6 * (1 - clamp01(height * 5 + 0.3));
  const h = Math.floor(hour);
  timeLabel.textContent = `${String(h).padStart(2, '0')}:${String(Math.floor((hour - h) * 60)).padStart(2, '0')}`;
}

// --- camera and view ---

const VIEW_HEIGHT = 18;
const iso = new THREE.OrthographicCamera(-1, 1, 1, -1, -200, 400);
const perspective = new THREE.PerspectiveCamera(40, 1, 0.1, 400);
let camera: THREE.Camera = iso;
let controls = makeControls(iso);

function makeControls(cam: THREE.Camera): OrbitControls {
  const c = new OrbitControls(cam, view);
  c.enableDamping = true;
  c.maxPolarAngle = Math.PI / 2 - 0.05;
  c.target.set(1, 0, 0);
  return c;
}

function useCamera(kind: string): void {
  controls.dispose();
  if (kind === 'perspective') {
    perspective.position.set(14, 12, 18);
    camera = perspective;
  } else {
    // The game's angle: points along (1, 1, 1) land on the same pixel.
    iso.position.set(1 + 40, 40, 40);
    iso.zoom = 1;
    camera = iso;
  }
  controls = makeControls(camera);
  resize();
}

/** Pixels per screen pixel in the chosen style: 1 for smooth low-poly, more for chunky pixel 3D. */
function pixelSize(): number {
  return Number(styleSelect.value);
}

function resize(): void {
  const w = view.clientWidth;
  const h = view.clientHeight;
  const size = pixelSize();
  renderer.setPixelRatio(size === 1 ? window.devicePixelRatio : 1 / size);
  renderer.setSize(w, h, false);
  view.classList.toggle('pixel', size > 1);
  const aspect = w / h;
  iso.left = (-VIEW_HEIGHT * aspect) / 2;
  iso.right = (VIEW_HEIGHT * aspect) / 2;
  iso.top = VIEW_HEIGHT / 2;
  iso.bottom = -VIEW_HEIGHT / 2;
  iso.updateProjectionMatrix();
  perspective.aspect = aspect;
  perspective.updateProjectionMatrix();
}

styleSelect.onchange = resize;
cameraSelect.onchange = () => useCamera(cameraSelect.value);
timeSlider.oninput = () => setTime(Number(timeSlider.value));
shadowToggle.onchange = () => (sun.castShadow = shadowToggle.checked);
new ResizeObserver(resize).observe(view);

// The controls can also be set from the URL, e.g. ?style=3&camera=perspective&time=19.
const params = new URLSearchParams(location.search);
styleSelect.value = params.get('style') ?? styleSelect.value;
cameraSelect.value = params.get('camera') ?? cameraSelect.value;
timeSlider.value = params.get('time') ?? timeSlider.value;

useCamera(cameraSelect.value);
setTime(Number(timeSlider.value));

const clock = new THREE.Clock();
renderer.setAnimationLoop(() => {
  const dt = clock.getDelta();
  if (playToggle.checked) {
    const hour = (Number(timeSlider.value) + dt * 0.5) % 24;
    timeSlider.value = String(hour);
    setTime(hour);
  }
  moveWalkers(clock.elapsedTime);
  controls.update();
  renderer.render(scene, camera);
});
