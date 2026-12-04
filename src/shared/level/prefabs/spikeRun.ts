import type { PrefabDef } from '../prefab';

/** Low corridor with spike strips and a block to hop. */
export const spikeRun: PrefabDef = {
    id: 'spike-run',
    rows: [
        '####################',
        '....................',
        '....................',
        '....................',
        '.........##.........',
        'A...^^^..##..^^^...B',
        '####################',
    ],
};
