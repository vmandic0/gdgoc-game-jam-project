import type { PrefabDef } from '../prefab';

/**
 * Long straight run with a mid spike strip and a raised right-side climb to the exit.
 */
export const spikeRun: PrefabDef = {
    id: 'spike-run',
    minDifficulty: 0.18,
    weight: 1.2,
    rows: [
        '......................',
        '......................',
        '.....................B',
        '...............#######',
        '....................##',
        '..............####..##',
        'A...................##',
        '#..............##...##',
        '#####^^^^^^###########',
    ],
};
