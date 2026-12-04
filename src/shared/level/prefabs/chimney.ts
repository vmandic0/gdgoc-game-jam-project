import type { PrefabDef } from '../prefab';

/** Climb a chimney using alternating ledges, exit at the top right. */
export const chimney: PrefabDef = {
    id: 'chimney',
    minDifficulty: 0.15,
    rows: [
        '########',
        '#.......',
        '#.......',
        '#......B',
        '#...####',
        '#.....##',
        '#.....##',
        '#.##..##',
        '#.....##',
        '#.....##',
        '#...####',
        '#.....##',
        '#.....##',
        '......##',
        '......##',
        'A.....##',
        '########',
    ],
};
