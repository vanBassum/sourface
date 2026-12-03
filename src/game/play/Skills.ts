import { SKILL } from './balance';

/**
 * What a worker is good at. Each stat grows by doing the work it belongs to; task preferences (what someone likes to
 * do) are a separate thing, still to come.
 */
export const STATS = ['charisma', 'strength', 'craft', 'stamina'] as const;
export type Stat = (typeof STATS)[number];
/** Levels from `SKILL.min` to `SKILL.max`; the fraction is progress towards the next level. */
export type Stats = Record<Stat, number>;

export const startingStats = (): Stats => ({ charisma: SKILL.min, strength: SKILL.min, craft: SKILL.min, stamina: SKILL.min });

/** How much better `level` makes one at its work: 1 at the lowest level, 2 at the highest, evenly in between. */
export const skillFactor = (level: number): number => 1 + (Math.floor(level) - SKILL.min) / (SKILL.max - SKILL.min);

/** Minutes of the matching work it takes to go from `level` to the next one: every level takes a bit longer. */
export const minutesToGrow = (level: number): number => SKILL.minutesPerLevel * (1 + SKILL.slowerPerLevel * (Math.floor(level) - SKILL.min));

/** The hourly wage, in cents, someone with `stats` asks: better people cost more, also as they grow. */
export function wageFor(stats: Stats): number {
  const levelsAbove = STATS.reduce((sum, s) => sum + Math.floor(stats[s]) - SKILL.min, 0);
  const wage = SKILL.baseWage * (1 + SKILL.wagePerLevel * levelsAbove);
  return Math.max(SKILL.minWage, Math.round(wage / 5) * 5);
}
