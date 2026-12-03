/**
 * Asset editor: shows the isometric models from scripts/assets/iso-models.ts in real 3D.
 * The models are generated in the browser with face recording on (see IsoCanvas.recordFaces), and each recorded
 * face becomes a textured quad. Light is baked into the face colours, so the materials are unlit.
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { type IsoFace, IsoCanvas, type V3 } from '../../scripts/assets/iso.ts';
import { makeIso } from '../../scripts/assets/iso-models.ts';
import type { Sprite } from '../../scripts/assets/sprites.ts';

const TILE = 16;
const GRID_TILES = 12;

function element<T extends HTMLElement>(id: string): T {
  const el = document.getElementById(id);
  if (!el) throw new Error(`#${id} not found`);
  return el as T;
}

const view = element<HTMLCanvasElement>('view');
const main = element<HTMLElement>('main');
const list = element<HTMLUListElement>('list');
const filter = element<HTMLInputElement>('filter');
const spin = element<HTMLInputElement>('spin');
const gridToggle = element<HTMLInputElement>('grid');
const spriteImg = element<HTMLCanvasElement>('spriteImg');

IsoCanvas.recordFaces = true;
const sprites = makeIso().filter((s) => s.model);

const renderer = new THREE.WebGLRenderer({ canvas: view, antialias: false });
renderer.setPixelRatio(window.devicePixelRatio);
const scene = new THREE.Scene();
scene.background = new THREE.Color('#2a2e36');

// Orthographic, like the game: no perspective, and depth is linear so the polygon offsets below stay tiny.
const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
camera.zoom = 3;
const controls = new OrbitControls(camera, view);
controls.enableDamping = true;

const grid = new THREE.GridHelper(GRID_TILES * TILE, GRID_TILES, '#5a6070', '#3c414c');
scene.add(grid);

const model = new THREE.Group();
scene.add(model);

/** Model coordinates (X east, Y south, Z up) to three.js (Y up); this is a rotation, so faces keep their winding. */
function toThree(p: V3): THREE.Vector3 {
  return new THREE.Vector3(p[0], p[2], p[1]);
}

function faceMesh(face: IsoFace, drawOrder: number, anchor: V3): THREE.Mesh {
  const o = toThree([face.o[0] - anchor[0], face.o[1] - anchor[1], face.o[2] - anchor[2]]);
  const a = toThree(face.a);
  const b = toThree(face.b);
  const corners = [o, o.clone().add(a), o.clone().add(b), o.clone().add(a).add(b)];
  const geometry = new THREE.BufferGeometry();
  geometry.setFromPoints(corners);
  // DataTexture rows run top to bottom (flipY off), so uv (s, t) is face pixel (s·U, t·V).
  geometry.setAttribute('uv', new THREE.Float32BufferAttribute([0, 0, 1, 0, 0, 1, 1, 1], 2));
  geometry.setIndex(face.tri ? [0, 1, 2] : [0, 1, 2, 1, 3, 2]);

  const texture = new THREE.DataTexture(face.texels, face.U, face.V, THREE.RGBAFormat);
  texture.magFilter = THREE.NearestFilter;
  texture.minFilter = THREE.NearestFilter;
  texture.colorSpace = THREE.SRGBColorSpace;
  texture.needsUpdate = true;

  // Models paint details (windows, beams) as faces lying on top of earlier ones; in the 2D rasterizer the later
  // face wins a tie, so here every later face is pulled slightly towards the camera.
  const material = new THREE.MeshBasicMaterial({
    map: texture,
    side: THREE.DoubleSide,
    alphaTest: 0.5,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -drawOrder,
  });
  return new THREE.Mesh(geometry, material);
}

function clearModel(): void {
  for (const child of [...model.children]) {
    const mesh = child as THREE.Mesh<THREE.BufferGeometry, THREE.MeshBasicMaterial>;
    mesh.geometry.dispose();
    mesh.material.map?.dispose();
    mesh.material.dispose();
    model.remove(mesh);
  }
}

function drawSprite(sprite: Sprite): void {
  const { img } = sprite;
  spriteImg.width = img.w;
  spriteImg.height = img.h;
  spriteImg.style.width = `${img.w * 2}px`;
  spriteImg.style.height = `${img.h * 2}px`;
  const ctx = spriteImg.getContext('2d');
  if (!ctx) return;
  ctx.putImageData(new ImageData(new Uint8ClampedArray(img.data), img.w, img.h), 0, 0);
}

function show(sprite: Sprite): void {
  if (!sprite.model) return;
  clearModel();
  model.rotation.set(0, 0, 0);
  sprite.model.faces.forEach((face, i) => model.add(faceMesh(face, i, sprite.model!.anchor)));
  drawSprite(sprite);
  for (const li of list.children) li.classList.toggle('on', li.textContent === sprite.name);
  history.replaceState(null, '', `#${sprite.name}`);

  const bounds = new THREE.Box3().setFromObject(model);
  controls.target.copy(bounds.getCenter(new THREE.Vector3()));
  controls.update();
}

/** Look from the game's angle: the game draws points along (1, 1, 1) on the same pixel. */
function gameView(): void {
  const distance = 500;
  camera.position.copy(controls.target).add(new THREE.Vector3(1, 1, 1).normalize().multiplyScalar(distance));
  camera.up.set(0, 1, 0);
  controls.update();
}

function fillList(): void {
  const query = filter.value.trim().toLowerCase();
  list.replaceChildren(
    ...sprites
      .filter((s) => s.name.toLowerCase().includes(query))
      .map((s) => {
        const li = document.createElement('li');
        li.textContent = s.name;
        li.onclick = () => show(s);
        return li;
      }),
  );
}

function resize(): void {
  const { clientWidth: w, clientHeight: h } = main;
  renderer.setSize(w, h, false);
  camera.left = -w / 2;
  camera.right = w / 2;
  camera.top = h / 2;
  camera.bottom = -h / 2;
  camera.updateProjectionMatrix();
}

filter.oninput = fillList;
gridToggle.onchange = () => (grid.visible = gridToggle.checked);
element<HTMLButtonElement>('gameView').onclick = gameView;
new ResizeObserver(resize).observe(main);

fillList();
resize();
const fromHash = sprites.find((s) => s.name === decodeURIComponent(location.hash.slice(1)));
show(fromHash ?? sprites[0]);
gameView();

renderer.setAnimationLoop(() => {
  if (spin.checked) model.rotation.y += 0.01;
  controls.update();
  renderer.render(scene, camera);
});
