import spritesUrl from '@assets/sprites.png';
import spritesDepthUrl from '@assets/sprites_depth.png';
import spritesMeta from '@assets/sprites.json';
import terrainUrl from '@assets/terrain.png';
import terrainMeta from '@assets/terrain.json';
import { GROUND_NAMES } from '../world/local/ground';
import { OBJECT_SPRITES } from '../world/local/vegetation';
import type { RGB } from './palette';

/** Where a sprite sits in the atlas. */
export interface SpriteRect {
  /** Rectangle in the atlas (pixels). */
  x: number;
  y: number;
  w: number;
  h: number;
  /** Ground contact point inside the rectangle. */
  ax: number;
  ay: number;
}

export interface SpriteFrame extends SpriteRect {
  /** Average colour of the opaque pixels. */
  avg: RGB;
}

/** Pixel-art assets, resolved against the game's ground types and object kinds. */
export interface GameAssets {
  terrain: HTMLImageElement;
  tileSize: number;
  variants: number;
  /** Average colour per GroundType (0..255). */
  groundAverage: RGB[];
  sprites: HTMLImageElement;
  /** Depth of every sprite pixel (see scripts/gen-assets.ts): 16 bits in red and green, blue 255 where set. */
  spriteDepth: HTMLImageElement;
  /** Frame per object kind (index into OBJECT_SPRITES); null if the atlas lacks it. */
  frames: (SpriteFrame | null)[];
  /** Any sprite of the atlas by name (for things that move: people, bubbles). */
  sprite(name: string): SpriteRect;
}

export async function loadAssets(): Promise<GameAssets> {
  const [terrain, sprites, spriteDepth] = await Promise.all([loadImage(terrainUrl), loadImage(spritesUrl), loadImage(spritesDepthUrl)]);

  const types: readonly string[] = terrainMeta.types;
  if (GROUND_NAMES.some((name, i) => types[i] !== name)) {
    throw new Error(`terrain.json types [${types.join(', ')}] do not match ground types [${GROUND_NAMES.join(', ')}]`);
  }
  const { tileSize, variants } = terrainMeta;
  const terrainPixels = pixels(terrain);
  const groundAverage = GROUND_NAMES.map((_, row) => average(terrainPixels, terrain.width, 0, row * tileSize, tileSize * variants, tileSize));

  const spritePixels = pixels(sprites);
  const meta: Record<string, SpriteRect> = spritesMeta.sprites;
  const frames = OBJECT_SPRITES.map((name) => {
    const f = meta[name];
    if (!f) {
      console.warn(`[assets] sprite "${name}" missing from sprites.json`);
      return null;
    }
    return { ...f, avg: average(spritePixels, sprites.width, f.x, f.y, f.w, f.h) };
  });

  const sprite = (name: string): SpriteRect => {
    const f = meta[name];
    if (!f) throw new Error(`Sprite "${name}" missing from sprites.json`);
    return f;
  };
  return { terrain, tileSize, variants, groundAverage, sprites, spriteDepth, frames, sprite };
}

function loadImage(url: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.onload = () => resolve(img);
    img.onerror = () => reject(new Error(`Failed to load ${url}`));
    img.src = url;
  });
}

function pixels(img: HTMLImageElement): Uint8ClampedArray {
  const canvas = document.createElement('canvas');
  canvas.width = img.width;
  canvas.height = img.height;
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('2D canvas unavailable');
  ctx.drawImage(img, 0, 0);
  return ctx.getImageData(0, 0, img.width, img.height).data;
}

/** Alpha-weighted average colour of a rectangle. */
function average(data: Uint8ClampedArray, stride: number, x0: number, y0: number, w: number, h: number): RGB {
  let r = 0;
  let g = 0;
  let b = 0;
  let a = 0;
  for (let y = y0; y < y0 + h; y++) {
    for (let x = x0; x < x0 + w; x++) {
      const o = (y * stride + x) * 4;
      const wgt = data[o + 3];
      r += data[o] * wgt;
      g += data[o + 1] * wgt;
      b += data[o + 2] * wgt;
      a += wgt;
    }
  }
  return a > 0 ? [r / a, g / a, b / a] : [0, 0, 0];
}
