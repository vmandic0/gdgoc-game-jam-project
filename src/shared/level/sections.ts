import type { Rng } from '../rng';
import { CORRIDOR_H as CH, Cursor, GRID_H, Plan, Rect } from './carver';

/**
 * Random section types for the generator. Each one is a self-contained builder: given where
 * the route currently is, it proposes a Plan. Add a new kind of section by adding an entry
 * to SECTION_TYPES; nothing else needs to change.
 */
export interface SectionType {
    id: string;
    /** relative chance of being picked here (0 = never) */
    weight(cursor: Cursor, difficulty: number): number;
    build(cursor: Cursor, rng: Rng, difficulty: number): Plan;
}

const span = (c: Cursor, len: number): [number, number] => {
    const a = c.col, b = c.col + c.dir * (len - 1);
    return [Math.min(a, b), Math.max(a, b)];
};

/** Straight corridor with optional spike pits, bumps and an item box. */
export function corridor(c: Cursor, rng: Rng, len: number, difficulty: number, features = true): Plan {
    const [x0, x1] = span(c, len);
    const p: Plan = {
        kind: 'corridor', air: [{ x0, y0: c.floor - CH, x1, y1: c.floor - 1 }], spikes: [], fill: [], boxes: [],
        next: { col: c.col + c.dir * len, floor: c.floor, dir: c.dir }, length: len,
    };
    const col = (i: number) => c.col + c.dir * i;
    const range = (i: number, w: number): [number, number] => {
        const a = col(i), b = col(i + w - 1);
        return [Math.min(a, b), Math.max(a, b)];
    };
    if (features) {
        const pitChance = 0.2 + 0.15 * difficulty;
        const maxPit = 3 + Math.round(3 * difficulty);
        let i = 4;
        while (i < len - 5) {
            const roll = rng.next();
            if (roll < pitChance) {
                const w = rng.int(2, maxPit);
                if (i + w > len - 4) break;
                const [a, b] = range(i, w);
                p.air.push({ x0: a, y0: c.floor, x1: b, y1: c.floor + 2 });
                p.spikes.push({ x0: a, y0: c.floor + 3, x1: b, y1: c.floor + 3 });
                i += w + 3;
            } else if (roll < pitChance + 0.12) {
                const h = rng.int(1, 2), w = rng.int(1, 3);
                const [a, b] = range(i, w);
                p.fill.push({ x0: a, y0: c.floor - h, x1: b, y1: c.floor - 1 });
                i += w + 3;
            } else {
                i++;
            }
        }
        if (len >= 12 && rng.chance(0.3)) p.boxes.push([col(Math.floor(len / 2)), c.floor - 3]);
    }
    return p;
}

/** Vertical shaft: climb (wall-jump up) or drop, then a short landing corridor. */
export function shaft(c: Cursor, rng: Rng, up: boolean, dist: number, width: number, exitDir: 1 | -1): Plan {
    const [x0, x1] = span(c, width);
    const newFloor = up ? c.floor - dist : c.floor + dist;
    const air: Rect = up
        ? { x0, y0: newFloor - CH, x1, y1: c.floor - 1 }
        : { x0, y0: c.floor - CH, x1, y1: newFloor - 1 };
    const p: Plan = {
        kind: up ? 'climb' : 'drop', air: [air], spikes: [], fill: [], boxes: [],
        next: exitDir === c.dir
            ? { col: c.col + c.dir * width, floor: newFloor, dir: exitDir }
            : { col: c.col - c.dir, floor: newFloor, dir: exitDir },
        length: dist + width,
    };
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
    const landing = corridor(p.next, rng, 6, 0, false);
    p.air.push(...landing.air);
    p.next = landing.next;
    p.length += landing.length;
    return p;
}

/** Staircase going up or down, 1-2 tiles per step. */
export function stairs(c: Cursor, rng: Rng, steps: number, up: boolean): Plan {
    const p: Plan = { kind: up ? 'stairs-up' : 'stairs-down', air: [], spikes: [], fill: [], boxes: [], next: c, length: 0 };
    let col = c.col, floor = c.floor;
    for (let k = 0; k < steps; k++) {
        const w = rng.int(3, 5);
        if (k > 0) floor += (up ? -1 : 1) * rng.int(1, 2);
        const [x0, x1] = span({ col, floor, dir: c.dir }, w);
        p.air.push({ x0, y0: floor - CH, x1, y1: floor - 1 });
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

export const SECTION_TYPES: SectionType[] = [
    {
        id: 'corridor',
        weight: () => 35,
        build: (c, rng, d) => corridor(c, rng, rng.int(6, 22), d),
    },
    {
        id: 'climb',
        weight: c => Math.max(4, 20 + 14 * drift(c)),
        build: (c, rng) => {
            const exit = exitFor(c, rng);
            // Climbing up and doubling back over the corridor you came from needs a tall shaft:
            // the solver shows 7-9 tiles is impossible (no wall to jump off).
            return shaft(c, rng, true, rng.int(exit === c.dir ? 7 : 11, 16), rng.int(4, 6), exit);
        },
    },
    {
        id: 'drop',
        weight: c => Math.max(4, 20 - 14 * drift(c)) * 0.8,
        build: (c, rng) => shaft(c, rng, false, rng.int(6, 14), rng.int(4, 6), exitFor(c, rng)),
    },
    {
        id: 'stairs-up',
        weight: c => Math.max(4, 20 + 14 * drift(c)) * 0.6,
        build: (c, rng) => stairs(c, rng, rng.int(3, 5), true),
    },
    {
        id: 'stairs-down',
        weight: c => Math.max(4, 20 - 14 * drift(c)) * 0.6,
        build: (c, rng) => stairs(c, rng, rng.int(3, 5), false),
    },
];
