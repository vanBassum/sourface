import type { Lemonade } from './Lemonade';
import { CHAPTERS, type Chapter, type UnlockId, chapterOf, cupsSoldEver } from './progression';

/** Something the UI celebrates; see `Objectives.events`. */
export type ObjectiveEvent =
  | { kind: 'objective'; index: number }
  /** `items` became available with the chapter that starts now. */
  | { kind: 'chapter'; chapter: number; title: string; items: readonly UnlockId[] };

/** What is kept of the objectives in a saved game. */
export interface ObjectivesSave {
  chapter: number;
  done: number[];
  soldBeforeChapter: number;
}

/** The player's way through the chapters of progression.yaml. An objective stays done once reached. */
export class Objectives {
  chapter = 0;
  /** Objectives of the current chapter that were reached. */
  readonly done = new Set<number>();
  /** Cups sold before the current chapter began, so an objective can count only this chapter's. */
  soldBeforeChapter = 0;
  /** What was reached since the UI last looked; the UI takes them out. */
  readonly events: ObjectiveEvent[] = [];

  get current(): Chapter | null {
    return CHAPTERS[this.chapter] ?? null;
  }

  /** The chapter after this one, whose items finishing this one brings. */
  get next(): Chapter | null {
    return CHAPTERS[this.chapter + 1] ?? null;
  }

  /** Whether the player has reached the chapter that brings `id`. */
  isAvailable(id: UnlockId): boolean {
    return chapterOf(id) <= this.chapter;
  }

  update(sim: Lemonade): void {
    const chapter = this.current;
    // A last chapter without objectives yet is where the player stays.
    if (!chapter || chapter.objectives.length === 0) return;
    chapter.objectives.forEach((objective, index) => {
      if (this.done.has(index)) return;
      const p = objective.progress(sim);
      if (p.now < p.goal) return;
      this.done.add(index);
      this.events.push({ kind: 'objective', index });
    });
  }

  /** Every objective of the current chapter is reached: the next chapter starts at bedtime. */
  get complete(): boolean {
    const chapter = this.current;
    return !!chapter && chapter.objectives.length > 0 && this.done.size >= chapter.objectives.length;
  }

  /**
   * Bedtime: a complete chapter makes way for the next. Not the moment its last objective is reached: a new chapter
   * changes what the player can do, which is easier to take in between days than halfway through one.
   */
  startNextChapter(sim: Lemonade): void {
    const chapter = this.current;
    if (!chapter || !this.complete) return;
    this.events.push({ kind: 'chapter', chapter: this.chapter, title: chapter.title, items: this.next?.items ?? [] });
    this.chapter++;
    this.done.clear();
    this.soldBeforeChapter = cupsSoldEver(sim);
  }

  /** Starts `chapter` afresh, skipping (or going back past) the objectives in between. */
  jumpTo(chapter: number, sim: Lemonade): void {
    this.chapter = Math.max(0, Math.min(chapter, CHAPTERS.length - 1));
    this.done.clear();
    this.soldBeforeChapter = cupsSoldEver(sim);
  }

  save(): ObjectivesSave {
    return { chapter: this.chapter, done: [...this.done], soldBeforeChapter: this.soldBeforeChapter };
  }

  load(data: ObjectivesSave): void {
    this.chapter = data.chapter;
    this.soldBeforeChapter = data.soldBeforeChapter;
    this.done.clear();
    // progression.yaml may have lost objectives since the game was saved: an old index must not count as reached.
    const count = this.current?.objectives.length ?? 0;
    for (const i of data.done) if (i < count) this.done.add(i);
  }
}
