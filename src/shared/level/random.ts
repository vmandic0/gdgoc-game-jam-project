import { createRng, Rng } from '../rng';
import { Carver, Cursor, GRID_H, GRID_W, Plan } from './carver';
import type { Level } from './level';
import { PrefabDef, prefabPlan } from './prefab';
import { PREFABS } from './prefabs';
import { corridor, GenContext, SECTION_TYPES, SectionType } from './sections';

export interface RandomLevelOptions {
    /** approximate route length in tiles */
    length?: number;
    /** chance (0..1) that each new piece is a hand-designed prefab instead of a random section */
    prefabChance?: number;
    /** how many times one prefab may appear in a course */
    prefabMaxUses?: number;
    prefabs?: PrefabDef[];
    sections?: SectionType[];
}

/** Chance that a piece is open to the sky, after a closed / after an open piece (outdoor stretches). */
const OPEN_CHANCE = [0.25, 0.6];
/** Tiles from the invisible start border to the first spawn: ~30% of the screen width. */
const START_BACK = 14;
/** Open tiles beyond the border, so there's no wall to grab right behind it. */
const BEYOND_BORDER = 4;
/** Roof thickness (tiles) of closed pieces: thick enough that you can't climb on top of it. */
const ROOF_MIN = 4, ROOF_MAX = 6;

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

interface Placed { plan: Plan; from: Cursor; type: string; }

function tryGenerate(seed: number, rng: Rng, opts: RandomLevelOptions): Level | null {
    const target = opts.length ?? 480;
    const cv = new Carver();
    let cur: Cursor = { col: GRID_W / 2, floor: GRID_H / 2, dir: 1 };
    const border = { c: cur.col + BEYOND_BORDER, r: cur.floor };
    const start = corridor(cur, rng, BEYOND_BORDER + START_BACK + 12, { difficulty: 0, calm: true, open: true }, false);
    start.length = 14; // the run-up behind the spawns doesn't count towards the course length
    const spawnCells: [number, number][] = [0, 2, 4, 6].map(k => [border.c + START_BACK + k, border.r - 1]);
    cv.apply(start);
    cur = start.next;

    const placed: Placed[] = [{ plan: start, from: cur, type: 'start' }];
    let backtracks = 0;
    while (cv.length < target) {
        const p = placeNext(cv, rng, cur, cv.length / target, placed, opts);
        if (p) { placed.push(p); cur = p.plan.next; continue; }
        if (++backtracks > 200 || placed.length < 2) return null;
        const n = Math.min(placed.length - 1, rng.int(1, 3));
        for (let k = 0; k < n; k++) { cv.undo(); cur = placed.pop()!.from; }
    }

    for (const open of [true, false]) {
        const fin = corridor(cur, rng, 18, { difficulty: 1, calm: true, open }, false);
        const a = cur.col + cur.dir * 8, b = cur.col + cur.dir * 17;
        fin.finish = { x0: Math.min(a, b), y0: cur.floor - 6, x1: Math.max(a, b), y1: cur.floor - 1 };
        if (!place(cv, rng, fin, cur)) continue;
        return cv.toLevel({ id: 'random', name: 'Random', seed, spawnCells, border });
    }
    return null;
}

function placeNext(cv: Carver, rng: Rng, cur: Cursor, difficulty: number, placed: Placed[], opts: RandomLevelOptions): Placed | null {
    const prefabs = opts.prefabs ?? PREFABS;
    const sections = opts.sections ?? SECTION_TYPES;
    const last = placed[placed.length - 1], before = placed[placed.length - 2];
    const calm = last.plan.spikes.length > 0;
    const wantOpen = rng.chance(OPEN_CHANCE[last.plan.open ? 1 : 0]);
    const ctxs: GenContext[] = wantOpen
        ? [{ difficulty, calm, open: true }, { difficulty, calm, open: false }]
        : [{ difficulty, calm, open: false }];

    const candidates: { type: string; make: () => Plan }[] = [];
    // Maybe a prefab first (each one only a couple of times per course)...
    const uses = (id: string) => placed.filter(p => p.type === `prefab:${id}`).length;
    const usable = prefabs.filter(p => (p.minDifficulty ?? 0) <= difficulty && uses(p.id) < (opts.prefabMaxUses ?? 3)
        && last.type !== `prefab:${p.id}`);
    if (usable.length && rng.chance(opts.prefabChance ?? 0.4)) {
        for (const def of weightedOrder(rng, usable.map(p => [p, p.weight ?? 1]))) {
            candidates.push({ type: `prefab:${def.id}`, make: () => prefabPlan(def, cur, wantOpen && !!def.open) });
        }
    }
    // ...then random sections in weighted random order. Recently used types are much less likely.
    const direction = (id: string) => {
        if (['climb', 'ramp-up', 'stairs-up'].includes(id)) return 'up';
        if (['drop', 'ramp-down', 'stairs-down'].includes(id)) return 'down';
        if (['corridor', 'layered-corridor', 'hills', 'valley', 'spike-valley', 'ramp-jump'].includes(id)) return 'horizontal';
        return null;
    };
    let horizontalRun = 0;
    for (let i = placed.length - 1; i > 0 && direction(placed[i].type) === 'horizontal'; i--) horizontalRun++;
    const sloped = (id: string) => ['hills', 'valley', 'spike-valley', 'ramp-up', 'ramp-down', 'ramp-jump'].includes(id);
    let slopeRun = 0;
    for (let i = placed.length - 1; i > 0 && sloped(placed[i].type); i--) slopeRun++;
    const variety = (id: string) => (last.type === id ? 0.1 : 1) * (before?.type === id ? 0.4 : 1)
        * (sloped(id) ? 0.08 ** slopeRun : 1)
        * (direction(id) === 'horizontal' ? 0.35 ** horizontalRun : direction(id) && direction(id) === direction(last.type) ? 0.4 : 1);
    for (const type of weightedOrder(rng, sections.map(s => [s, s.weight(cur, ctxs[0]) * variety(s.id)]))) {
        for (const ctx of ctxs) {
            for (let t = 0; t < (ctx.open ? 6 : 8); t++) candidates.push({ type: type.id, make: () => type.build(cur, rng, ctx) });
        }
    }
    for (const { type, make } of candidates) {
        const plan = make();
        if (place(cv, rng, plan, cur)) return { plan, from: cur, type };
    }
    return null;
}

/**
 * Places a plan if it fits. Closed pieces get a roof with open sky above it when nothing else
 * is up there (tunnels under hills rather than holes in endless rock).
 */
function place(cv: Carver, rng: Rng, plan: Plan, cur: Cursor): boolean {
    const roofs = plan.open ? [undefined] : [rng.int(ROOF_MIN, ROOF_MAX), undefined];
    for (const roof of roofs) {
        plan.roof = roof;
        if (cv.fits(plan, cur)) { cv.apply(plan); return true; }
    }
    return false;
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
