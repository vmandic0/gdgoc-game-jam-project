import type { PrefabDef } from '../prefab';

export interface HalfpipeOptions {
    id: string;
    /** total width in tiles (must be at least 2 * depth + 4) */
    width: number;
    /** how many tiles deep the pipe is (height of each slope) */
    depth: number;
    /** width in tiles of a spike strip on the bottom (0 = none). It is centered. */
    spikes?: number;
    minDifficulty?: number;
    weight?: number;
}

/**
 * Builds a halfpipe with any width / depth, optionally with spikes along the bottom.
 * Slide down one side, keep your speed through the bottom and shoot up the other side.
 */
export function makeHalfpipe(o: HalfpipeOptions): PrefabDef {
    const { width, depth } = o;
    const spikes = o.spikes ?? 0;
    const inner = (i: number) => width - 2 * i - 2; // open tiles between the slopes in slope row i
    if (depth < 1 || inner(depth) < 2) throw new Error(`halfpipe '${o.id}': width must be >= 2 * depth + 4`);
    if (spikes && (spikes > inner(depth) - 2 || spikes < 1)) throw new Error(`halfpipe '${o.id}': spikes must fit with 1 safe tile each side`);

    const rows: string[] = [];
    for (let i = 0; i < 5; i++) rows.push('.'.repeat(width));
    rows.push('A' + '.'.repeat(width - 2) + 'B');
    for (let i = 1; i <= depth; i++) {
        let mid = '.'.repeat(inner(i));
        if (i === depth && spikes) {
            const left = Math.floor((inner(i) - spikes) / 2);
            mid = '.'.repeat(left) + '^'.repeat(spikes) + '.'.repeat(inner(i) - left - spikes);
        }
        rows.push('#'.repeat(i) + '\\' + mid + '/' + '#'.repeat(i));
    }
    rows.push('#'.repeat(width));
    return { id: o.id, open: true, rows, minDifficulty: o.minDifficulty, weight: o.weight };
}

// Edit these numbers to change the shapes. Add a new makeHalfpipe(...) line + list it in prefabs/index.ts.
export const halfpipe = makeHalfpipe({ id: 'halfpipe', width: 22, depth: 4, weight: 0.9 });
export const halfpipeWide = makeHalfpipe({ id: 'halfpipe-wide', width: 34, depth: 4, minDifficulty: 0.2, weight: 0.55 });
export const halfpipeDeep = makeHalfpipe({ id: 'halfpipe-deep', width: 26, depth: 8, minDifficulty: 0.2, weight: 0.5 });
export const halfpipeSpikes = makeHalfpipe({ id: 'halfpipe-spikes', width: 30, depth: 4, spikes: 6, minDifficulty: 0.3, weight: 0.45 });
export const halfpipeDeepSpikes = makeHalfpipe({ id: 'halfpipe-deep-spikes', width: 38, depth: 7, spikes: 10, minDifficulty: 0.5, weight: 0.35 });
