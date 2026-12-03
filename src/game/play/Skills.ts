import { NO_TRAIT, SKILL, TRAITS, type Trait, type TraitEffect } from './balance';

/**
 * What a worker is good at. Each stat grows by doing the work it belongs to; what someone likes to do (task
 * preferences) and their trait are a separate thing, see `Worker`.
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

export const traitEffect = (trait: Trait | null): TraitEffect => (trait ? TRAITS[trait] : NO_TRAIT);

/** The hourly wage, in cents, someone with `stats` and `trait` asks: better people cost more, also as they grow. */
export function wageFor(stats: Stats, trait: Trait | null): number {
  const levelsAbove = STATS.reduce((sum, s) => sum + Math.floor(stats[s]) - SKILL.min, 0);
  const wage = SKILL.baseWage * (1 + SKILL.wagePerLevel * levelsAbove) * traitEffect(trait).wage;
  return Math.max(SKILL.minWage, Math.round(wage / 5) * 5);
}
