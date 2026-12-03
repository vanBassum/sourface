import { type GameSave, SAVE_VERSION } from './play/Lemonade';

/** Saved games live in the browser, one per world seed; the seed played last is remembered for the next visit. */
const saveKey = (seed: string): string => `sourface:save:${seed}`;
const LAST_SEED_KEY = 'sourface:lastSeed';

/** The saved game of this world, if there is one that this version of the game can continue. */
export function readSave(seed: string): GameSave | null {
  try {
    const text = localStorage.getItem(saveKey(seed));
    const data = text ? (JSON.parse(text) as GameSave) : null;
    return data?.version === SAVE_VERSION ? data : null;
  } catch {
    return null;
  }
}

export function writeSave(seed: string, data: GameSave): void {
  try {
    localStorage.setItem(saveKey(seed), JSON.stringify(data));
    localStorage.setItem(LAST_SEED_KEY, seed);
  } catch {
    // Storage full or blocked: the game goes on without saving.
  }
}

export function deleteSave(seed: string): void {
  try {
    localStorage.removeItem(saveKey(seed));
  } catch {
    // Nothing to do without storage.
  }
}

/** The seed of the world played last, to continue there when the URL names none. */
export function lastPlayedSeed(): string | null {
  try {
    return localStorage.getItem(LAST_SEED_KEY);
  } catch {
    return null;
  }
}
