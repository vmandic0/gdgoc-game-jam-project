import { createRng } from './rng';
import { CHUNKS, ChunkDef } from './chunks';
import { PLAYER_H, ROWS, TILE } from './constants';

export const TILE_EMPTY = 0;
export const TILE_GROUND = 1;
export const TILE_BRICK = 2;
export const TILE_HARD = 3;
export const TILE_PIPE = 4;

export interface Level {
    seed: number;
    cols: number;
    rows: number;
    /** row-major tile ids */
    tiles: Uint8Array;
    /** power-up boxes (top-left corner, BOX_SIZE square) */
    boxes: { x: number; y: number }[];
    spawnY: number;
    finishX: number;
    endX: number;
    /** for debugging / HUD: which chunk starts at which column */
    sections: { name: string; col: number }[];
}

export function tileAt(level: Level, tx: number, ty: number): number {
    if (tx < 0 || tx >= level.cols || ty < 0 || ty >= level.rows) return TILE_EMPTY;
    return level.tiles[ty * level.cols + tx];
}

export function isSolid(level: Level, tx: number, ty: number): boolean {
    return tileAt(level, tx, ty) !== TILE_EMPTY;
}

const START_BASE = 18;
const MIN_BASE = 14;
const MAX_BASE = 20;
const START_COLS = 26;
const FINISH_COLS = 44;

interface Placement { rows: string[]; col: number; base: number; name: string; }

/**
 * Builds a course by chaining hand-made chunks (see chunks.ts), picked by a seeded RNG.
 * Difficulty tier follows progress, matching the speed ramp. Pure function of the seed.
 */
export function generateLevel(seed: number, targetCols = 500): Level {
    const rng = createRng(seed);
    const placements: Placement[] = [];

    let base = START_BASE;
    placements.push({ rows: ['#'.repeat(START_COLS)], col: 0, base, name: 'start' });
    let col = START_COLS;
    let last = '';

    while (col < targetCols) {
        const progress = col / targetCols;
        const tier = progress < 0.3 ? 0 : progress < 0.65 ? 1 : 2;

        // Connector: sometimes a pit and/or a height change between chunks.
        if (rng.chance(0.55)) {
            const newBase = clamp(base + rng.int(-2, 2), MIN_BASE, MAX_BASE);
            let pit = rng.int(1, 2 + tier);
            if (newBase < base) pit = Math.min(pit, 3); // jumping up: keep it reachable
            col += pit;
            base = newBase;
        }

        const chunk = pickChunk(rng, tier, last);
        last = chunk.name;
        placements.push({ rows: chunk.rows, col, base, name: chunk.name });
        col += width(chunk.rows);
    }

    placements.push({ rows: ['#'.repeat(FINISH_COLS)], col, base, name: 'finish' });
    const finishCol = col + 12;
    const cols = col + FINISH_COLS;

    const level: Level = {
        seed, cols, rows: ROWS,
        tiles: new Uint8Array(cols * ROWS),
        boxes: [],
        spawnY: START_BASE * TILE - PLAYER_H,
        finishX: finishCol * TILE,
        endX: cols * TILE,
        sections: placements.map(p => ({ name: p.name, col: p.col })),
    };
    for (const p of placements) stamp(level, p.rows, p.col, p.base);
    return level;
}

/** Builds a level from explicit chunks (used by the validator). */
export function buildTestLevel(rows: string[], base = START_BASE): Level {
    const lead = 20, tail = 30;
    const w = width(rows);
    const cols = lead + w + tail;
    const level: Level = {
        seed: 0, cols, rows: ROWS, tiles: new Uint8Array(cols * ROWS), boxes: [],
        spawnY: base * TILE - PLAYER_H, finishX: (lead + w + 10) * TILE, endX: cols * TILE,
        sections: [],
    };
    stamp(level, ['#'.repeat(lead)], 0, base);
    stamp(level, rows, lead, base);
    stamp(level, ['#'.repeat(tail)], lead + w, base);
    return level;
}

function pickChunk(rng: ReturnType<typeof createRng>, tier: number, last: string): ChunkDef {
    const pool = CHUNKS.filter(c => c.tier <= tier && c.name !== last);
    const weights = pool.map(c => (c.tier === tier ? 3 : 1));
    let r = rng.next() * weights.reduce((a, b) => a + b, 0);
    for (let i = 0; i < pool.length; i++) {
        r -= weights[i];
        if (r <= 0) return pool[i];
    }
    return pool[pool.length - 1];
}

function width(rows: string[]) {
    return Math.max(...rows.map(r => r.length));
}

function stamp(level: Level, rows: string[], col: number, base: number) {
    const n = rows.length;
    rows.forEach((line, i) => {
        const row = base - (n - 1 - i);
        [...line].forEach((ch, c) => {
            const tx = col + c;
            if (tx < 0 || tx >= level.cols || row < 0 || row >= level.rows) return;
            const set = (r: number, t: number) => { level.tiles[r * level.cols + tx] = t; };
            switch (ch) {
                case '#':
                    for (let r = row; r < level.rows; r++) {
                        if (tileAt(level, tx, r) === TILE_EMPTY) set(r, TILE_GROUND);
                    }
                    break;
                case 'B': set(row, TILE_BRICK); break;
                case 'H': set(row, TILE_HARD); break;
                case 'P': set(row, TILE_PIPE); break;
                case '?': level.boxes.push({ x: tx * TILE, y: row * TILE }); break;
            }
        });
    });
}

function clamp(v: number, lo: number, hi: number) {
    return Math.max(lo, Math.min(hi, v));
}
