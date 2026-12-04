import { levelEntry } from '../../shared/level';
import { load, save } from './storage';

/** Time-trial records, per course. Random courses are keyed by seed (same seed = same course). */
const courseKey = (levelId: string, seed: number) => (levelEntry(levelId).random ? `${levelId}#${seed}` : levelId);

export function bestTime(levelId: string, seed: number): number | null {
    return load<Record<string, number>>('best', {})[courseKey(levelId, seed)] ?? null;
}

/** Saves the time if it's a record. Returns true when it is. */
export function submitTime(levelId: string, seed: number, ticks: number): boolean {
    const all = load<Record<string, number>>('best', {});
    const k = courseKey(levelId, seed);
    if (all[k] !== undefined && all[k] <= ticks) return false;
    all[k] = ticks;
    save('best', all);
    return true;
}
