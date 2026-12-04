import { createRng } from './rng';
import { PLAYER_H, TILE } from './constants';

export const TILE_AIR = 0;
export const TILE_SOLID = 1;
export const TILE_SPIKE = 2;

export interface Level {
    seed: number;
    cols: number;
    rows: number;
    /** row-major tile ids; anything outside the grid counts as solid */
    tiles: Uint8Array;
    /** the racing line, in pixels (centre of the corridor), start to finish */
    nodes: { x: number; y: number }[];
    /** which kind of section starts at which node (debug / tests) */
    sections: { kind: string; node: number }[];
    boxes: { x: number; y: number }[];
    spawns: { x: number; y: number }[];
    finish: { x: number; y: number; w: number; h: number };
}

export function tileAt(level: Level, tx: number, ty: number): number {
    if (tx < 0 || tx >= level.cols || ty < 0 || ty >= level.rows) return TILE_SOLID;
    return level.tiles[ty * level.cols + tx];
}

// ----------------------------------------------------------------------------
// Generator: everything starts as solid dirt; a single winding pathway is carved
// through it, made of sections: corridors (with spike pits and bumps), climbing
// shafts (wall-jump up), drops, and staircases. Sections may head left, right,
// up or down; they're never allowed to touch earlier sections, so there's
// exactly one route.
// ----------------------------------------------------------------------------

const CH = 6;        // corridor interior height (tiles)
const MARGIN = 2;    // min dirt between unrelated sections
const GW = 700, GH = 420;

interface Rect { x0: number; y0: number; x1: number; y1: number; }  // inclusive tile coords
interface Cursor { col: number; floor: number; dir: 1 | -1; }       // where the next section starts
interface Plan {
    kind: string;
    air: Rect[]; spikes: Rect[]; fill: Rect[];
    nodes: [number, number][];
    boxes: [number, number][];
    next: Cursor;
    finish?: Rect;
}

type Rng = ReturnType<typeof createRng>;

const span = (c: Cursor, len: number): [number, number] => {
    const a = c.col, b = c.col + c.dir * (len - 1);
    return [Math.min(a, b), Math.max(a, b)];
};

function corridor(c: Cursor, rng: Rng, len: number, difficulty: number, features = true): Plan {
    const [x0, x1] = span(c, len);
    const p: Plan = {
        kind: 'corridor', air: [{ x0, y0: c.floor - CH, x1, y1: c.floor - 1 }], spikes: [], fill: [],
        nodes: [], boxes: [], next: { col: c.col + c.dir * len, floor: c.floor, dir: c.dir },
    };
    const col = (i: number) => c.col + c.dir * i;
    if (features) {
        const pitChance = 0.2 + 0.15 * difficulty;
        const maxPit = 3 + Math.round(3 * difficulty);
        let i = 4;
        while (i < len - 5) {
            const r = rng.next();
            if (r < pitChance) {
                const w = rng.int(2, maxPit);
                if (i + w > len - 4) break;
                const [a, b] = [col(i), col(i + w - 1)];
                const px0 = Math.min(a, b), px1 = Math.max(a, b);
                p.air.push({ x0: px0, y0: c.floor, x1: px1, y1: c.floor + 2 });
                p.spikes.push({ x0: px0, y0: c.floor + 3, x1: px1, y1: c.floor + 3 });
                i += w + 3;
            } else if (r < pitChance + 0.12) {
                const h = rng.int(1, 2), w = rng.int(1, 3);
                const [a, b] = [col(i), col(i + w - 1)];
                p.fill.push({ x0: Math.min(a, b), y0: c.floor - h, x1: Math.max(a, b), y1: c.floor - 1 });
                i += w + 3;
            } else {
                i++;
            }
        }
        if (len >= 12 && rng.chance(0.25)) p.boxes.push([col(Math.floor(len / 2)), c.floor - 3]);
    }
    for (let i = 0; i < len; i++) p.nodes.push([col(i), c.floor - 1]);
    return p;
}

function shaft(c: Cursor, rng: Rng, up: boolean, dist: number, width: number, exitDir: 1 | -1): Plan {
    const [x0, x1] = span(c, width);
    const newFloor = up ? c.floor - dist : c.floor + dist;
    const p: Plan = {
        kind: up ? 'climb' : 'drop',
        air: [up ? { x0, y0: newFloor - CH, x1, y1: c.floor - 1 } : { x0, y0: c.floor - CH, x1, y1: newFloor - 1 }],
        spikes: [], fill: [], nodes: [], boxes: [],
        next: exitDir === c.dir
            ? { col: c.col + c.dir * width, floor: newFloor, dir: exitDir }
            : { col: c.col - c.dir, floor: newFloor, dir: exitDir },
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
    const cx = Math.round((x0 + x1) / 2);
    if (up) for (let r = c.floor - 1; r >= newFloor - 1; r--) p.nodes.push([cx, r]);
    else for (let r = c.floor - 1; r <= newFloor - 1; r++) p.nodes.push([cx, r]);

    // Include a short landing corridor so a shaft is only placed if its exit has room.
    const landing = corridor(p.next, rng, 6, 0, false);
    p.air.push(...landing.air);
    p.nodes.push(...landing.nodes);
    p.next = landing.next;
    return p;
}

function stairs(c: Cursor, rng: Rng, steps: number, up: boolean): Plan {
    const p: Plan = { kind: up ? 'stairs-up' : 'stairs-down', air: [], spikes: [], fill: [], nodes: [], boxes: [], next: c };
    let col = c.col, floor = c.floor;
    for (let k = 0; k < steps; k++) {
        const w = rng.int(3, 5);
        if (k > 0) floor += (up ? -1 : 1) * rng.int(1, 2);
        const [x0, x1] = span({ col, floor, dir: c.dir }, w);
        p.air.push({ x0, y0: floor - CH, x1, y1: floor - 1 });
        for (let i = 0; i < w; i++) p.nodes.push([col + c.dir * i, floor - 1]);
        col += c.dir * w;
    }
    p.next = { col, floor, dir: c.dir };
    return p;
}

class Carver {
    tiles = new Uint8Array(GW * GH).fill(TILE_SOLID);
    owner = new Int32Array(GW * GH);
    nodes: [number, number][] = [];
    sections: { kind: string; node: number }[] = [];
    boxes: [number, number][] = [];
    finish: Rect | null = null;
    seg = 0;

    /**
     * A section fits if it only carves solid dirt, keeps MARGIN dirt away from every
     * earlier section except the one it continues, and touches existing air only at
     * its entrance (the column right behind the cursor).
     */
    fits(p: Plan, c: Cursor): boolean {
        const id = this.seg + 1;
        const entryCol = c.col - c.dir;
        const own = new Set<number>();
        for (const r of [...p.air, ...p.spikes]) {
            for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
                if (x < 4 || y < 4 || x >= GW - 4 || y >= GH - 4) return false;
                if (this.tiles[y * GW + x] !== TILE_SOLID) return false;
                own.add(y * GW + x);
            }
        }
        for (const r of [...p.air, ...p.spikes]) {
            for (let y = r.y0 - 1; y <= r.y1 + 1; y++) {
                for (let x = r.x0 - 1; x <= r.x1 + 1; x++) {
                    const i = y * GW + x;
                    if (own.has(i)) continue;
                    const o = this.owner[i];
                    if (o !== 0 && o !== id - 1) return false;
                    if (this.tiles[i] !== TILE_SOLID) {
                        const isEntry = x === entryCol && y >= c.floor - CH && y <= c.floor - 1;
                        if (!isEntry) return false;
                    }
                }
            }
        }
        return true;
    }

    /** undo log per applied section: [cellIndex, oldTile, oldOwner] triples */
    private history: { cells: number[]; nodes: number; boxes: number; sections: number; finish: Rect | null }[] = [];

    apply(p: Plan) {
        const id = ++this.seg;
        const log: number[] = [];
        const touch = (i: number) => log.push(i, this.tiles[i], this.owner[i]);
        const set = (r: Rect, t: number) => {
            for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
                const i = y * GW + x;
                touch(i);
                this.tiles[i] = t;
            }
        };
        this.history.push({ cells: log, nodes: this.nodes.length, boxes: this.boxes.length, sections: this.sections.length, finish: this.finish });
        p.air.forEach(r => set(r, TILE_AIR));
        p.spikes.forEach(r => set(r, TILE_SPIKE));
        p.fill.forEach(r => set(r, TILE_SOLID));
        for (const r of [...p.air, ...p.spikes]) {
            for (let y = r.y0 - MARGIN; y <= r.y1 + MARGIN; y++) {
                for (let x = r.x0 - MARGIN; x <= r.x1 + MARGIN; x++) {
                    const i = y * GW + x;
                    if (x >= 0 && y >= 0 && x < GW && y < GH && this.owner[i] === 0) { touch(i); this.owner[i] = id; }
                }
            }
        }
        this.sections.push({ kind: p.kind, node: this.nodes.length });
        this.nodes.push(...p.nodes);
        this.boxes.push(...p.boxes);
        if (p.finish) this.finish = p.finish;
    }

    /** Remove the most recently applied section. */
    undo() {
        const h = this.history.pop()!;
        for (let k = h.cells.length - 3; k >= 0; k -= 3) {
            this.tiles[h.cells[k]] = h.cells[k + 1];
            this.owner[h.cells[k]] = h.cells[k + 2];
        }
        this.nodes.length = h.nodes;
        this.boxes.length = h.boxes;
        this.sections.length = h.sections;
        this.finish = h.finish;
        this.seg--;
    }
}

function tryGenerate(rng: Rng, targetNodes: number): Carver | null {
    const cv = new Carver();
    let cur: Cursor = { col: GW / 2, floor: GH / 2, dir: 1 };
    const start = corridor(cur, rng, 14, 0, false);
    start.kind = 'start';
    cv.apply(start);
    cur = start.next;

    // Cursor before each placed section, so we can back up out of dead ends.
    const cursors: Cursor[] = [];
    let backtracks = 0;

    while (cv.nodes.length < targetNodes) {
        const placed = placeNext(cv, rng, cur, cv.nodes.length / targetNodes);
        if (placed) {
            cursors.push(cur);
            cur = placed.next;
            continue;
        }
        // Dead end: undo a few sections and try different ones.
        if (++backtracks > 200 || cursors.length < 2) return null;
        const n = Math.min(cursors.length - 1, rng.int(1, 3));
        for (let k = 0; k < n; k++) { cv.undo(); cur = cursors.pop()!; }
    }

    const fin = corridor(cur, rng, 18, 0, false);
    fin.kind = 'finish';
    const [fx0, fx1] = span({ ...cur, col: cur.col + cur.dir * 8 }, 10);
    fin.finish = { x0: fx0, y0: cur.floor - CH, x1: fx1, y1: cur.floor - 1 };
    if (!cv.fits(fin, cur)) return null;
    cv.apply(fin);
    return cv;
}

function placeNext(cv: Carver, rng: Rng, cur: Cursor, difficulty: number): Plan | null {
    // Keep the route roughly level overall so it doesn't wander off the grid.
    const drift = (cur.floor - GH / 2) / 60; // >0: we're low, prefer going up
    const up = Math.max(4, 20 + 14 * drift), down = Math.max(4, 20 - 14 * drift);
    const kinds = weighted(rng, [['corridor', 35], ['climb', up], ['drop', down * 0.8], ['stairs-up', up * 0.6], ['stairs-down', down * 0.6]]);
    for (const kind of kinds) {
        for (let t = 0; t < 12; t++) {
            // The route trends rightward overall (so it rarely boxes itself in),
            // but shafts often double back, so it still snakes in every direction.
            const exit: 1 | -1 = rng.chance(cur.dir === 1 ? 0.6 : 0.85) ? 1 : -1;
            let p: Plan;
            switch (kind) {
                // Climbing up and doubling back over the corridor you came from needs a
                // tall shaft: the solver shows 7-9 tiles is impossible (no wall to jump off).
                case 'climb': p = shaft(cur, rng, true, rng.int(exit === cur.dir ? 7 : 11, 16), rng.int(4, 6), exit); break;
                case 'drop': p = shaft(cur, rng, false, rng.int(6, 14), rng.int(4, 6), exit); break;
                case 'stairs-up': p = stairs(cur, rng, rng.int(3, 5), true); break;
                case 'stairs-down': p = stairs(cur, rng, rng.int(3, 5), false); break;
                default: p = corridor(cur, rng, rng.int(6, 22), difficulty);
            }
            if (cv.fits(p, cur)) { cv.apply(p); return p; }
        }
    }
    return null;
}

function weighted(rng: Rng, items: [string, number][]): string[] {
    // Returns kinds in a random weighted order (first = preferred).
    const pool = [...items], out: string[] = [];
    while (pool.length) {
        let r = rng.next() * pool.reduce((a, [, w]) => a + w, 0);
        let i = 0;
        while (i < pool.length - 1 && (r -= pool[i][1]) > 0) i++;
        out.push(pool[i][0]);
        pool.splice(i, 1);
    }
    return out;
}

/** Pure function of the seed, so server and clients agree on the layout. */
export function generateLevel(seed: number, targetNodes = 650): Level {
    for (let attempt = 0; attempt < 50; attempt++) {
        const cv = tryGenerate(createRng(seed * 31 + attempt * 7919), targetNodes);
        if (cv) return finalize(cv, seed);
    }
    throw new Error(`level generation failed for seed ${seed}`);
}

function finalize(cv: Carver, seed: number): Level {
    // Crop to the carved area plus enough dirt that the camera never sees past the edge.
    let minX = GW, minY = GH, maxX = 0, maxY = 0;
    for (let y = 0; y < GH; y++) for (let x = 0; x < GW; x++) {
        if (cv.tiles[y * GW + x] !== TILE_SOLID) {
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
    }
    const padX = 24, padY = 16;
    const ox = minX - padX, oy = minY - padY;
    const cols = maxX - minX + 1 + padX * 2, rows = maxY - minY + 1 + padY * 2;
    const tiles = new Uint8Array(cols * rows).fill(TILE_SOLID);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const gx = x + ox, gy = y + oy;
        if (gx >= 0 && gy >= 0 && gx < GW && gy < GH) tiles[y * cols + x] = cv.tiles[gy * GW + gx];
    }
    const px = (col: number) => (col - ox) * TILE;
    const py = (row: number) => (row - oy) * TILE;
    const n0 = cv.nodes[0];
    const f = cv.finish!;
    return {
        seed, cols, rows, tiles,
        nodes: cv.nodes.map(([c, r]) => ({ x: px(c) + TILE / 2, y: py(r) + TILE / 2 })),
        sections: cv.sections,
        boxes: cv.boxes.map(([c, r]) => ({ x: px(c), y: py(r) })),
        spawns: [
            { x: px(n0[0] + 4), y: py(n0[1] + 1) - PLAYER_H },
            { x: px(n0[0] + 2), y: py(n0[1] + 1) - PLAYER_H },
        ],
        finish: { x: px(f.x0), y: py(f.y0), w: (f.x1 - f.x0 + 1) * TILE, h: (f.y1 - f.y0 + 1) * TILE },
    };
}
