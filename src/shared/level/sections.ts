import type { Rng } from '../rng';
import { CORRIDOR_H, Cursor, GRID_H, newPlan, Plan, Rect } from './carver';

/**
 * Random section types for the generator. Each one is a self-contained builder: given where
 * the route currently is, it proposes a Plan. Add a new kind of section by adding an entry
 * to SECTION_TYPES; nothing else needs to change. The generator avoids picking the same type
 * twice in a row, keeps deadly holes away from the two pieces after one, and opens pieces to
 * the sky in stretches.
 */
export interface GenContext {
    /** 0 at the start of the course, 1 at the end */
    difficulty: number;
    /** a recent piece had a deadly hole: don't add more */
    calm: boolean;
    /** build this piece open to the sky (no ceiling) if the section supports it */
    open: boolean;
}

export interface SectionType {
    id: string;
    /** relative chance of being picked here (0 = never) */
    weight(cursor: Cursor, ctx: GenContext): number;
    build(cursor: Cursor, rng: Rng, ctx: GenContext): Plan;
}

const colAt = (c: Cursor, i: number) => c.col + c.dir * i;
/** Tile columns i .. i+w-1 along the cursor's heading, as a min/max pair. */
const cols = (c: Cursor, i: number, w: number): [number, number] => {
    const a = colAt(c, i), b = colAt(c, i + w - 1);
    return [Math.min(a, b), Math.max(a, b)];
};

function pickWeighted<T extends string>(rng: Rng, options: [T, number][]): T {
    const pool = options.filter(([, w]) => w > 0);
    let r = rng.next() * pool.reduce((a, [, w]) => a + w, 0);
    for (const [k, w] of pool) if ((r -= w) < 0) return k;
    return pool[pool.length - 1][0];
}

/** Picks `count` feature spots of width `w()` along a corridor, at least `gap` tiles apart. */
function spots(rng: Rng, len: number, count: number, w: () => number, gap: number): [number, number][] {
    const out: [number, number][] = [];
    let i = 3 + rng.int(0, 2);
    for (let k = 0; k < count; k++) {
        const width = w();
        if (i + width > len - 4) break;
        out.push([i, width]);
        i += width + gap + rng.int(0, 3);
    }
    return out;
}

/**
 * No hole is ever safe: spikes on the bottom, or no bottom at all (void).
 * `bottom` is the first row under the hole's open air.
 */
function deadlyBottom(p: Plan, rng: Rng, x0: number, x1: number, bottom: number) {
    if (rng.chance(0.5)) p.spikes.push({ x0, y0: bottom, x1, y1: bottom });
    else p.voids.push({ x0, y0: bottom, x1, y1: bottom + 1 });
}

type CorridorTheme = 'plain' | 'dips' | 'bumps' | 'pits' | 'stalactites' | 'platforms';

/**
 * Straight corridor. Gets at most one kind of feature, so pieces read clearly:
 * dips and pits (deadly holes), bumps (low walls), low ceilings or (outdoors) platforms over a
 * deadly drop. In calm pieces there are no holes, and bumps take the place of dips.
 */
export function corridor(c: Cursor, rng: Rng, len: number, ctx: GenContext, features = true): Plan {
    const H = ctx.open ? CORRIDOR_H : rng.int(5, 8);
    const [x0, x1] = cols(c, 0, len);
    const p = newPlan('corridor', { col: colAt(c, len), floor: c.floor, dir: c.dir }, ctx.open);
    p.air.push({ x0, y0: c.floor - H, x1, y1: c.floor - 1 });
    p.length = len;
    if (!features) return p;

    const d = ctx.difficulty;
    const theme = pickWeighted<CorridorTheme>(rng, [
        ['plain', 3],
        ['dips', ctx.calm ? 0 : 3],
        ['bumps', ctx.calm ? 5 : 2],
        ['pits', ctx.calm ? 0 : 1 + 2.5 * d],
        ['stalactites', !ctx.open && H >= 7 ? 2 : 0],
        ['platforms', ctx.open && len >= 16 && !ctx.calm && d > 0.35 ? 4 : 0],
    ]);
    p.kind = `corridor:${theme}`;
    const busy = new Set<number>();
    const mark = (i: number, w: number) => { for (let k = i - 1; k <= i + w; k++) busy.add(k); };

    if (theme === 'dips') {
        for (const [i, w] of spots(rng, len, rng.int(1, 2), () => rng.int(3, 6), 5)) {
            const [a, b] = cols(c, i, w);
            const depth = rng.int(2, 4);
            p.air.push({ x0: a, y0: c.floor, x1: b, y1: c.floor + depth - 1 });
            deadlyBottom(p, rng, a, b, c.floor + depth);
            mark(i, w);
        }
    } else if (theme === 'bumps') {
        for (const [i, w] of spots(rng, len, rng.int(1, 2), () => rng.int(1, 3), 6)) {
            const [a, b] = cols(c, i, w);
            p.fill.push({ x0: a, y0: c.floor - rng.int(1, 2), x1: b, y1: c.floor - 1 });
            mark(i, w);
        }
    } else if (theme === 'pits') {
        const maxPit = 2 + Math.round(3 * d);
        for (const [i, w] of spots(rng, len, d > 0.6 ? rng.int(1, 2) : 1, () => rng.int(2, maxPit), 6)) {
            const [a, b] = cols(c, i, w);
            p.air.push({ x0: a, y0: c.floor, x1: b, y1: c.floor + 2 });
            deadlyBottom(p, rng, a, b, c.floor + 3);
            mark(i, w);
        }
    } else if (theme === 'stalactites') {
        for (const [i, w] of spots(rng, len, rng.int(1, 3), () => rng.int(2, 4), 4)) {
            const [a, b] = cols(c, i, w);
            p.fill.push({ x0: a, y0: c.floor - H, x1: b, y1: c.floor - H + rng.int(1, H - 5) });
        }
    } else if (theme === 'platforms') {
        // A wide deadly drop with floating platforms at the old floor height.
        const depth = rng.int(3, 4);
        const [a, b] = cols(c, 4, len - 8);
        p.air.push({ x0: a, y0: c.floor, x1: b, y1: c.floor + depth - 1 });
        deadlyBottom(p, rng, a, b, c.floor + depth);
        for (let i = 4 + rng.int(3, 4); i < len - 7; i += rng.int(5, 7)) {
            const [pa, pb] = cols(c, i, rng.int(2, 3));
            p.fill.push({ x0: pa, y0: c.floor, x1: pb, y1: c.floor });
        }
        for (let k = 3; k <= len - 4; k++) busy.add(k);
    }

    if (len >= 10 && H >= 6 && rng.chance(0.4)) {
        let i = Math.floor(len / 2);
        while (busy.has(i) && i < len - 3) i++;
        if (!busy.has(i)) p.boxes.push([colAt(c, i), c.floor - 2]);
    }
    return p;
}

type Seg = ['flat', number] | ['up', number] | ['down', number] | ['gap', number, number];

/**
 * Ground made of flats and 45 degree slopes (and gaps), walked column by column.
 * 'up'/'down' change the floor by one tile per column; 'gap' is a pit of the given depth
 * with a deadly bottom that you have to jump over.
 */
export function terrain(c: Cursor, rng: Rng, kind: string, segs: Seg[], ctx: GenContext): Plan {
    const H = ctx.open ? CORRIDOR_H : rng.int(6, 7);
    const p = newPlan(kind, c, ctx.open);
    let col = c.col, floor = c.floor;
    const flats: [number, number][] = [];
    for (const seg of segs) {
        if (seg[0] === 'gap') {
            const [a, b] = cols({ col, floor, dir: c.dir }, 0, seg[1]);
            deadlyBottom(p, rng, a, b, floor + seg[2]);
        }
        for (let i = 0; i < seg[1]; i++, col += c.dir) {
            switch (seg[0]) {
                case 'flat':
                    p.air.push({ x0: col, y0: floor - H, x1: col, y1: floor - 1 });
                    flats.push([col, floor]);
                    break;
                case 'up': // slope tile sits on the old floor row's top; afterwards the floor is a row higher
                    p.slopes.push({ c: col, r: floor - 1, rise: c.dir });
                    p.air.push({ x0: col, y0: floor - 1 - H, x1: col, y1: floor - 2 });
                    floor -= 1;
                    break;
                case 'down':
                    p.slopes.push({ c: col, r: floor, rise: -c.dir as 1 | -1 });
                    p.air.push({ x0: col, y0: floor - H, x1: col, y1: floor - 1 });
                    floor += 1;
                    break;
                case 'gap':
                    p.air.push({ x0: col, y0: floor - H, x1: col, y1: floor + seg[2] - 1 });
                    break;
            }
        }
        p.length += seg[1];
    }
    p.next = { col, floor, dir: c.dir };
    if (flats.length >= 3 && rng.chance(0.35)) {
        const [bc, bf] = flats[Math.floor(flats.length / 2)];
        p.boxes.push([bc, bf - 2]);
    }
    return p;
}

/**
 * Vertical shaft: climb (wall-jump up) or drop, then a short landing corridor. Climbs start
 * with a short corridor so the shaft has solid walls on both sides whatever came before.
 */
export function shaft(c0: Cursor, rng: Rng, up: boolean, dist: number, width: number, exitDir: 1 | -1, ctx: GenContext): Plan {
    const lead = up ? 3 : 0;
    const c: Cursor = { ...c0, col: colAt(c0, lead) };
    const [x0, x1] = cols(c, 0, width);
    const newFloor = up ? c.floor - dist : c.floor + dist;
    const air: Rect = up
        ? { x0, y0: newFloor - CORRIDOR_H, x1, y1: c.floor - 1 }
        : { x0, y0: c.floor - CORRIDOR_H, x1, y1: newFloor - 1 };
    const p = newPlan(up ? 'climb' : 'drop', exitDir === c.dir
        ? { col: colAt(c, width), floor: newFloor, dir: exitDir }
        : { col: c.col - c.dir, floor: newFloor, dir: exitDir }, ctx.open && !up);
    p.air.push(air);
    if (lead) {
        const [l0, l1] = cols(c0, 0, lead);
        p.air.push({ x0: l0, y0: c.floor - CORRIDOR_H, x1: l1, y1: c.floor - 1 });
    }
    p.length = dist + width + lead;
    // Small ledges in tall, wide climbs give a breather between wall jumps.
    if (up && width >= 5 && dist >= 9) {
        let left = rng.chance(0.5);
        for (let r = c.floor - 4; r > newFloor + 2; r -= 4) {
            const w = rng.int(1, 2);
            p.fill.push(left ? { x0, y0: r, x1: x0 + w - 1, y1: r } : { x0: x1 - w + 1, y0: r, x1, y1: r });
            left = !left;
        }
    }
    // Include the landing so a shaft is only placed if its exit has room.
    const landing = corridor(p.next, rng, 6, { ...ctx, open: false }, false);
    p.air.push(...landing.air);
    p.next = landing.next;
    p.length += landing.length;
    return p;
}

/** Staircase of solid steps going up or down. `tall` adds one big step (wall-run it, or double jump). */
export function stairs(c: Cursor, rng: Rng, steps: number, up: boolean, ctx: GenContext, tall = false): Plan {
    const H = ctx.open ? CORRIDOR_H : rng.int(6, 7);
    const p = newPlan(up ? 'stairs-up' : 'stairs-down', c, ctx.open);
    const tallAt = tall ? rng.int(1, steps - 1) : -1;
    let col = c.col, floor = c.floor;
    for (let k = 0; k < steps; k++) {
        const w = rng.int(3, 6);
        if (k > 0) floor += (up ? -1 : 1) * (k === tallAt ? rng.int(3, 4) : rng.int(1, 2));
        const [x0, x1] = cols({ col, floor, dir: c.dir }, 0, w);
        p.air.push({ x0, y0: floor - H, x1, y1: floor - 1 });
        col += c.dir * w;
        p.length += w;
    }
    p.next = { col, floor, dir: c.dir };
    return p;
}

/** Exit direction for shafts: the route trends rightward overall so it rarely boxes itself in. */
const exitFor = (c: Cursor, rng: Rng): 1 | -1 => (rng.chance(c.dir === 1 ? 0.6 : 0.85) ? 1 : -1);
/** >0 when the route is low on the grid (prefer going up), <0 when high. */
const drift = (c: Cursor) => (c.floor - GRID_H / 2) / 60;
const upWeight = (c: Cursor, w: number) => Math.max(w * 0.2, w + w * 0.7 * drift(c));
const downWeight = (c: Cursor, w: number) => Math.max(w * 0.2, w - w * 0.7 * drift(c));

export const SECTION_TYPES: SectionType[] = [
    {
        id: 'corridor',
        weight: () => 26,
        build: (c, rng, ctx) => corridor(c, rng, rng.int(ctx.open ? 10 : 7, 22), ctx),
    },
    {
        // Rolling hills: slopes up and down. Speed builds on the way down.
        id: 'hills',
        weight: (_, ctx) => (ctx.open ? 18 : 9),
        build: (c, rng, ctx) => {
            const segs: Seg[] = [['flat', rng.int(1, 3)]];
            for (let k = rng.int(2, 4); k > 0; k--) {
                segs.push([rng.chance(0.5) ? 'up' : 'down', rng.int(2, 4)], ['flat', rng.int(1, 4)]);
            }
            return terrain(c, rng, 'hills', segs, ctx);
        },
    },
    {
        // Down one slope and up the other: carry your speed through the bottom.
        id: 'valley',
        weight: () => 12,
        build: (c, rng, ctx) => {
            const k = rng.int(3, 6);
            return terrain(c, rng, 'valley', [
                ['flat', 2], ['down', k], ['flat', rng.int(0, 4)], ['up', Math.max(2, k + rng.int(-2, 1))], ['flat', 2],
            ], ctx);
        },
    },
    {
        id: 'ramp-up',
        weight: c => upWeight(c, 10),
        build: (c, rng, ctx) => terrain(c, rng, 'ramp-up', [
            ['flat', rng.int(1, 3)], ['up', rng.int(3, 7)], ['flat', rng.int(2, 4)],
        ], ctx),
    },
    {
        id: 'ramp-down',
        weight: c => downWeight(c, 10),
        build: (c, rng, ctx) => terrain(c, rng, 'ramp-down', [
            ['flat', rng.int(1, 3)], ['down', rng.int(3, 7)], ['flat', rng.int(2, 4)],
        ], ctx),
    },
    {
        // Run up a ramp and fly over a deadly gap.
        id: 'ramp-jump',
        weight: (_, ctx) => (ctx.calm ? 0 : ctx.open ? 9 : 4),
        build: (c, rng, ctx) => terrain(c, rng, 'ramp-jump', [
            ['flat', rng.int(3, 5)], ['up', rng.int(2, 3)], ['gap', rng.int(4, 7), rng.int(3, 4)], ['flat', rng.int(5, 7)],
        ], ctx),
    },
    {
        id: 'climb',
        weight: c => upWeight(c, 14),
        build: (c, rng, ctx) => {
            const exit = exitFor(c, rng);
            // Climbing up and doubling back over the corridor you came from needs a tall shaft:
            // the solver shows 7-9 tiles is impossible (no wall to jump off).
            return shaft(c, rng, true, rng.int(exit === c.dir ? 7 : 11, 16), rng.int(4, 6), exit, ctx);
        },
    },
    {
        id: 'drop',
        weight: c => downWeight(c, 11),
        build: (c, rng, ctx) => shaft(c, rng, false, rng.int(6, 14), rng.int(4, 6), exitFor(c, rng), ctx),
    },
    {
        id: 'stairs-up',
        weight: c => upWeight(c, 8),
        build: (c, rng, ctx) => stairs(c, rng, rng.int(3, 5), true, ctx, rng.chance(0.4)),
    },
    {
        id: 'stairs-down',
        weight: c => downWeight(c, 8),
        build: (c, rng, ctx) => stairs(c, rng, rng.int(3, 5), false, ctx),
    },
];
