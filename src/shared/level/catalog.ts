import { buildDesignedLevel } from './designedLevel';
import { DESIGNED_LEVELS } from './designed/index';
import type { Level } from './level';
import { generateRandomLevel } from './random';

/**
 * Every level the menus can offer. To add a hand-made level: create a file in designed/,
 * add it to designed/index.ts, done. Random courses take their seed from the match.
 */
export interface LevelEntry {
    id: string;
    name: string;
    description: string;
    /** random levels use the match seed; designed levels ignore it */
    random: boolean;
    build(seed: number): Level;
}

export const LEVELS: LevelEntry[] = [
    {
        id: 'random', name: 'Random', random: true,
        description: 'A new course every race: random sections mixed with hand-made pieces.',
        build: seed => generateRandomLevel(seed),
    },
    {
        id: 'random-short', name: 'Random (Sprint)', random: true,
        description: 'A shorter random course for quick races.',
        build: seed => ({ ...generateRandomLevel(seed, { length: 260 }), id: 'random-short', name: 'Random (Sprint)' }),
    },
    ...DESIGNED_LEVELS.map(def => ({
        id: def.id, name: def.name, random: false,
        description: def.description ?? '',
        build: () => buildDesignedLevel(def),
    })),
];

export function levelEntry(id: string): LevelEntry {
    return LEVELS.find(l => l.id === id) ?? LEVELS[0];
}

export function buildLevel(id: string, seed: number): Level {
    return levelEntry(id).build(seed);
}
