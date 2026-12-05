import type { PrefabDef } from '../prefab';

/**
 * Slide down one side, keep your speed through the bottom and shoot up the other side.
 * Item boxes at the bottom. (In these strings '\\' is a single backslash slope tile.)
 */
export const halfpipe: PrefabDef = {
    id: 'halfpipe',
    open: true,
    rows: [
        '......................',
        '......................',
        '......................',
        '......................',
        '......................',
        'A....................B',
        '#\\................../#',
        '##\\................/##',
        '###\\............../###',
        '####\\.....?....../####',
        '######################',
    ],
};
