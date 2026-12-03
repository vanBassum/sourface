import type { Town } from './Town';

/** Someone walking a path of cells. Positions are in cells; `step` is the index into `path` of the cell walked to. */
export interface Walker {
  x: number;
  y: number;
  /** Cells walked: drives the walk cycle. */
  stride: number;
  /** May be a list the town gives to others too: never changed in place. */
  path: readonly number[];
  step: number;
}

/** Moves up to `distance` cells towards a point; returns what is left of the distance once there. */
export function stepTowards(v: Pick<Walker, 'x' | 'y' | 'stride'>, x: number, y: number, distance: number): number {
  const dx = x - v.x;
  const dy = y - v.y;
  const d = Math.hypot(dx, dy);
  if (d <= distance) {
    v.x = x;
    v.y = y;
    v.stride += d;
    return distance - d;
  }
  v.x += (dx / d) * distance;
  v.y += (dy / d) * distance;
  v.stride += distance;
  return 0;
}

/** Walks up to `distance` cells along the path; at its end once `step` has reached the path's length. */
export function walkAlong(town: Town, v: Walker, distance: number): void {
  while (distance > 0 && v.step < v.path.length) {
    const c = v.path[v.step];
    distance = stepTowards(v, town.cellX(c) + 0.5, town.cellY(c) + 0.5, distance);
    if (distance > 0) v.step++;
  }
}
