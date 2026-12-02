import { hash01 } from '@engine';
import { LOCAL_SCALE } from '../world/local/scale';
import type { Pen, VillageLayout } from '../world/local/village';
import type { GameAssets } from './assets';
import type { Actor } from './SpriteRenderer';

/** Seconds per stroll: walk to a new spot, then stand (and peck or graze) until the next one. */
const PERIOD = { chicken: 4.5, sheep: 11 } as const;
/** Part of a stroll spent walking. */
const WALKING = { chicken: 0.3, sheep: 0.22 } as const;
/** Walk-cycle steps per second. */
const STEPS = { chicken: 8, sheep: 4 } as const;

/**
 * Life in the villages that needs no simulation: farm animals wandering about their pens.
 * Everything is a pure function of time, so it costs nothing while nobody looks.
 */
export function ambientActors(assets: GameAssets, villages: readonly VillageLayout[], time: number, out: Actor[] = []): Actor[] {
  for (const v of villages) {
    v.pens.forEach((pen, p) => {
      for (let k = 0; k < pen.count; k++) out.push(animal(assets, v, pen, p, k, time));
    });
  }
  return out;
}

function animal(assets: GameAssets, v: VillageLayout, pen: Pen, p: number, k: number, time: number): Actor {
  const kind = pen.animal;
  const seed = v.x0 * 31 + v.y0 * 17 + p * 101 + k * 13;
  // Each animal keeps its own pace, so they don't all set off together.
  const t = (time / PERIOD[kind]) * (0.85 + hash01(seed, 1, 7) * 0.3) + hash01(seed, 2, 7) * 50;
  const n = Math.floor(t);
  const f = t - n;
  const [ax, ay] = spot(pen, seed, n);
  const [bx, by] = spot(pen, seed, n + 1);
  const walking = f < WALKING[kind];
  const m = walking ? smooth(f / WALKING[kind]) : 1;
  const x = ax + (bx - ax) * m;
  const y = ay + (by - ay) * m;
  // Standing still, chickens peck now and then; sheep keep their heads down grazing.
  const beat = Math.floor(time * STEPS[kind] + k);
  const alt = walking ? beat % 2 === 1 : kind === 'chicken' ? Math.sin(time * 5 + seed) > 0.4 : false;
  const look = kind === 'chicken' ? (k % 3 === 2 ? 'hen' : 'chicken') : 'sheep';
  return {
    sprite: assets.sprite(`${look}_${alt ? 'b' : 'a'}`),
    x: (v.x0 + x) / LOCAL_SCALE,
    y: (v.y0 + y) / LOCAL_SCALE,
    // Sprites face east.
    flip: bx < ax,
  };
}

/** The n-th spot an animal strolls to, in cells of the village grid. */
function spot(pen: Pen, seed: number, n: number): [number, number] {
  const w = pen.x1 - pen.x0 + 1;
  const h = pen.y1 - pen.y0 + 1;
  return [pen.x0 + 0.2 + hash01(seed, n, 11) * (w - 0.4), pen.y0 + 0.3 + hash01(seed, n, 12) * (h - 0.5)];
}

function smooth(t: number): number {
  return t * t * (3 - 2 * t);
}
