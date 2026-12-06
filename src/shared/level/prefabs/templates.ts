import type { PrefabDef } from '../prefab';

/**
 * Hand-editable templates in the same matrix style as chimney.ts.
 * Edit the ASCII rows directly to change width/height, spikes, slopes, and ledges.
 */

/** Climb up through alternating ledges. */
export const chimneyUpTemplate: PrefabDef = {
    id: 'chimney-up-template',
    minDifficulty: 0.1,
    weight: 1.4,
    rows: [
        '............',
        '#..........B',
        '#.....######',
        '#........###',
        '#........###',
        '#........###',
        '#........###',
        '#........###',
        '####.....###',
        '#........###',
        '#........###',
        '........####',
        '...........#',
        'A.......####',
        '############',
    ],
};

/** Drop down through alternating ledges. */
export const chimneyDownTemplate: PrefabDef = {
    id: 'chimney-down-template',
    minDifficulty: 0.12,
    weight: 1.3,
    rows: [
        '....########',
        'A.......####',
        '#.......####',
        '#.......####',
        '#.....######',
        '#.........##',
        '#..........#',
        '#..###.....#',
        '#..........#',
        '#..........#',
        '#....#######',
        '#...........',
        '#..........B',
        '############',
    ],
};

/** Vertical section with a spike pit near the bottom. */
export const verticalShaftTemplate: PrefabDef = {
    id: 'vertical-shaft-template',
    minDifficulty: 0.1,
    weight: 3.8,
    rows: [
        '############..',
        '#.............',
        '#............B',
        '#............#',
        '#.#........#.#',
        '#......#.....#',
        '#^#........#^#',
        '##..........##',
        '#..#..#......#',
        '#............#',
        '#..#..##.....#',
        '#............#',
        '#......##....#',
        '.............#',
        'A.....###....#',
        '#^^^^^^^^^^^^#',
    ],
};

/** Horizontal section with floor spikes in the center. */
export const horizontalSpikesTemplate: PrefabDef = {
    id: 'horizontal-spikes-template',
    minDifficulty: 0.1,
    weight: 3.9,
    rows: [
        '####################',
        '...................#',
        '...................#',
        '...................#',
        'A..................#',
        '#...#....#.....#...#',
        '#..................#',
        '#.....^^^^^^^.......',
        '#.....#######.......',
        '#..................B',
        '#...####...####...##',
        '####################',
    ],
};

/** Slope-based section with a rise and a return. */
export const slopeWaveTemplate: PrefabDef = {
    id: 'slope-wave-template',
    minDifficulty: 0.08,
    weight: 5,
    open: true,
    rows: [
        '########################',
        '#......................#',
        '#......................#',
        '#......................#',
        '........................',
        '......./####\\...........',
        '....../######\\..........',
        'A..../########\\........B',
        '#......................#',
        '#......................#',
        '#......................#',
        '######^^^^^^^^^#########',
    ],
};

/** "Green pipe" style chamber made of chunky pillars (#). */
export const pipeChamberTemplate: PrefabDef = {
    id: 'pipe-chamber-template',
    minDifficulty: 0.2,
    weight: 0.5,
    rows: [
        '########################',
        '........................',
        '........................',
        '........................',
        '........................',
        'A.....#.......#........B',
        '#....####....####....###',
        '########################',
    ],
};
