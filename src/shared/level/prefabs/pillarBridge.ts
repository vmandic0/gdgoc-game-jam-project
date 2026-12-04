import type { PrefabDef } from '../prefab';

/** Spike pit crossed by hopping on a floating block and a pillar. Has an item box. */
export const pillarBridge: PrefabDef = {
    id: 'pillar-bridge',
    minDifficulty: 0.3,
    rows: [
        '######################',
        '......................',
        '.........?............',
        '......................',
        'A.....##....##.......B',
        '####........##....####',
        '####^^^^^^^^##^^^^####',
        '######################',
    ],
};
