import { createRng, Rng } from '../rng';
import { Carver, Cursor, GRID_H, GRID_W, Plan } from './carver';
import type { Level } from './level';
import { PrefabDef, prefabPlan } from './prefab';
import { PREFABS } from './prefabs';
import { corridor, SECTION_TYPES, SectionType } from './sections';

export interface RandomLevelOptions {
    /** approximate route length in tiles */
    length?: number;
    /** chance (0..1) that each new piece is a hand-designed prefab instead of a random section */
    prefabChance?: number;
    prefabs?: PrefabDef[];
    sections?: SectionType[];
}

/**
 * Random course: start from solid ground and carve a route piece by piece (random sections
 * mixed with hand-designed prefabs), backing up out of dead ends. Pure function of the seed.
 */
export function generateRandomLevel(seed: number, opts: RandomLevelOptions = {}): Level {
    for (let attempt = 0; attempt < 50; attempt++) {
        const rng = createRng(seed * 31 + attempt * 7919);
        const level = tryGenerate(seed, rng, opts);
        if (level) return level;
    }
    throw new Error(`random level generation failed for seed ${seed}`);
}

function tryGenerate(seed: number, rng: Rng, opts: RandomLevelOptions): Level | null {
    const target = opts.length ?? 480;
    const prefabChance = opts.prefabChance ?? 0.25;
    const prefabs = opts.prefabs ?? PREFABS;
    const sections = opts.sections ?? SECTION_TYPES;

    const cv = new Carver();
    let cur: Cursor = { col: GRID_W / 2, floor: GRID_H / 2, dir: 1 };
    const start = corridor(cur, rng, 14, 0, false);
    const spawnCells: [number, number][] = [2, 4, 6, 8].map(k => [cur.col + k, cur.floor - 1]);
    cv.apply(start);
    cur = start.next;

    const cursors: Cursor[] = [];
    let backtracks = 0;
    while (cv.length < target) {
        const difficulty = cv.length / target;
        const placed = placeNext(cv, rng, cur, difficulty, prefabChance, prefabs, sections);
        if (placed) { cursors.push(cur); cur = placed.next; continue; }
        if (++backtracks > 200 || cursors.length < 2) return null;
        const n = Math.min(cursors.length - 1, rng.int(1, 3));
        for (let k = 0; k < n; k++) { cv.undo(); cur = cursors.pop()!; }
    }

    const fin = corridor(cur, rng, 18, 0, false);
    const a = cur.col + cur.dir * 8, b = cur.col + cur.dir * 17;
    fin.finish = { x0: Math.min(a, b), y0: cur.floor - 6, x1: Math.max(a, b), y1: cur.floor - 1 };
    if (!cv.fits(fin, cur)) return null;
    cv.apply(fin);
    return cv.toLevel({ id: 'random', name: 'Random', seed, spawnCells });
}

function placeNext(
    cv: Carver, rng: Rng, cur: Cursor, difficulty: number,
    prefabChance: number, prefabs: PrefabDef[], sections: SectionType[],
): Plan | null {
    const candidates: (() => Plan)[] = [];
    // Maybe a prefab first...
    const usable = prefabs.filter(p => (p.minDifficulty ?? 0) <= difficulty);
    if (usable.length && rng.chance(prefabChance)) {
        for (const def of weightedOrder(rng, usable.map(p => [p, p.weight ?? 1]))) candidates.push(() => prefabPlan(def, cur));
    }
    // ...then random sections in weighted random order, a few tries each.
    for (const type of weightedOrder(rng, sections.map(s => [s, s.weight(cur, difficulty)]))) {
        for (let t = 0; t < 12; t++) candidates.push(() => type.build(cur, rng, difficulty));
    }
    for (const make of candidates) {
        const p = make();
        if (cv.fits(p, cur)) { cv.apply(p); return p; }
    }
    return null;
}

function weightedOrder<T>(rng: Rng, items: [T, number][]): T[] {
    const pool = items.filter(([, w]) => w > 0), out: T[] = [];
    while (pool.length) {
        let r = rng.next() * pool.reduce((a, [, w]) => a + w, 0);
        let i = 0;
        while (i < pool.length - 1 && (r -= pool[i][1]) > 0) i++;
        out.push(pool[i][0]);
        pool.splice(i, 1);
    }
    return out;
}
