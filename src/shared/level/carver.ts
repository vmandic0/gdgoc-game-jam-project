import { PLAYER_H, PLAYER_W, TILE } from '../constants';
import { decorate } from './decorate';
import type { Level, Sign } from './level';
import { Cell, computeRacingLine } from './racingLine';
import { slopeTile, TILE_AIR, TILE_SOLID, TILE_SPIKE } from './tiles';

/**
 * Grid carving engine used by the random generator. Starts as solid ground; "plans"
 * (sections, prefabs) carve air into it. Enforces that a plan only carves solid ground,
 * keeps MARGIN tiles away from every earlier plan except the one it continues, and
 * touches existing air only where it joins that previous plan. Supports undo for backtracking.
 */

export const GRID_W = 700;
export const GRID_H = 420;
/** Default corridor height in tiles (sections may vary it). */
export const CORRIDOR_H = 6;
/** Pieces open to the sky are carved up to this row, so nothing can be built above them later. */
export const SKY_TOP = 4;
const MARGIN = 2;

/** Inclusive tile rectangle. */
export interface Rect { x0: number; y0: number; x1: number; y1: number; }

/** A 45 degree slope cell; rise +1 = higher on the right ("/"), -1 = higher on the left. */
export interface SlopeCell { c: number; r: number; rise: 1 | -1; }

/** Where the next plan starts: the column to carve first, the floor row below it, and heading. */
export interface Cursor { col: number; floor: number; dir: 1 | -1; }

/** A proposed piece of route. Produced by section builders and prefabs. */
export interface Plan {
    kind: string;
    air: Rect[];
    spikes: Rect[];
    /** solid tiles placed after carving (bumps, ledges, prefab walls) */
    fill: Rect[];
    slopes: SlopeCell[];
    next: Cursor;
    /** rough route length in tiles, used to size the course */
    length: number;
    finish?: Rect;
    /** open to the sky: above every column of the piece there is nothing but air */
    open?: boolean;
    /** for closed pieces: keep a roof this many tiles thick, with nothing but sky above it */
    roof?: number;
}

export const cell = (c: number, r: number): Rect => ({ x0: c, y0: r, x1: c, y1: r });

export function newPlan(kind: string, next: Cursor, open = false): Plan {
    return { kind, air: [], spikes: [], fill: [], slopes: [], next, length: 0, open };
}

/**
 * The sky above a plan: per column, from SKY_TOP down to the top of what it carves (open plans)
 * or down to its roof (closed plans with `roof`). A roofed column's roof sits above the highest
 * of its neighbouring columns too, so the sky never opens into the side of a shaft.
 */
export function skyRects(p: Plan): Rect[] {
    const roof = p.open ? 0 : p.roof;
    if (roof === undefined) return [];
    const top = new Map<number, number>();
    const note = (x: number, y: number) => top.set(x, Math.min(top.get(x) ?? Infinity, y));
    for (const r of [...p.air, ...p.spikes]) for (let x = r.x0; x <= r.x1; x++) note(x, r.y0);
    for (const s of p.slopes) note(s.c, s.r);
    const out: Rect[] = [];
    for (const [x, y] of top) {
        let t = y;
        if (roof > 0) for (let dx = -2; dx <= 2; dx++) t = Math.min(t, top.get(x + dx) ?? t);
        if (t - 1 - roof >= SKY_TOP) out.push({ x0: x, y0: SKY_TOP, x1: x, y1: t - 1 - roof });
    }
    return out;
}

const carvedRects = (p: Plan) => [...p.air, ...p.spikes, ...p.slopes.map(s => cell(s.c, s.r)), ...skyRects(p)];

export class Carver {
    readonly tiles = new Uint8Array(GRID_W * GRID_H).fill(TILE_SOLID);
    /** plan whose MARGIN area covers the cell */
    private owner = new Int32Array(GRID_W * GRID_H);
    /** plan that carved the cell */
    private carvedBy = new Int32Array(GRID_W * GRID_H);
    /** 1 where the cell was carved as sky (above a piece) rather than route */
    private skyCell = new Uint8Array(GRID_W * GRID_H);
    private history: { cells: number[]; length: number; finish: Rect | null; top: number }[] = [];
    /** highest route row carved so far (sky excluded): the level is cropped a little above it */
    routeTop = GRID_H;
    finish: Rect | null = null;
    length = 0;
    private seg = 0;

    fits(p: Plan, c: Cursor): boolean {
        const id = this.seg + 1;
        const entryCol = c.col - c.dir;
        const sky = skyRects(p);
        const own = new Set<number>(), ownSky = new Set<number>();
        for (const r of carvedRects(p)) {
            for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
                if (x < 4 || y < SKY_TOP || x >= GRID_W - 4 || y >= GRID_H - 4) return false;
                if (this.tiles[y * GRID_W + x] !== TILE_SOLID) return false;
                own.add(y * GRID_W + x);
            }
        }
        for (const r of sky) for (let y = r.y0; y <= r.y1; y++) ownSky.add(y * GRID_W + r.x0);
        // Where this piece may touch the previous one: the doorway (the two columns behind the
        // cursor, around floor height), or sky next to sky.
        const joins = (x: number, y: number, i: number, mine: number) => this.carvedBy[i] === id - 1
            && (x === entryCol || x === entryCol - c.dir)
            && ((y >= c.floor - 10 && y <= c.floor) || (ownSky.has(mine) && this.skyCell[i] === 1));
        for (const r of carvedRects(p)) {
            for (let y = r.y0 - 2; y <= r.y1 + 2; y++) for (let x = r.x0 - 2; x <= r.x1 + 2; x++) {
                const i = y * GRID_W + x;
                if (own.has(i)) continue;
                const near = Math.abs(x - Math.max(r.x0, Math.min(r.x1, x))) <= 1 && Math.abs(y - Math.max(r.y0, Math.min(r.y1, y))) <= 1;
                const o = this.owner[i];
                if (near && o !== 0 && o !== id - 1) return false;
                // Existing open space: walls between pieces stay at least 2 tiles thick.
                if (this.tiles[i] !== TILE_SOLID) {
                    const mine = Math.max(r.y0, Math.min(r.y1, y)) * GRID_W + Math.max(r.x0, Math.min(r.x1, x));
                    if (!joins(x, y, i, mine)) return false;
                }
            }
        }
        // Solid fill must not wall off anything that's already open.
        for (const r of p.fill) {
            for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
                const i = y * GRID_W + x;
                if (!own.has(i) && this.tiles[i] !== TILE_SOLID) return false;
            }
        }
        return true;
    }

    apply(p: Plan) {
        const id = ++this.seg;
        const log: number[] = [];
        const touch = (i: number) => log.push(i, this.tiles[i], this.owner[i], this.carvedBy[i], this.skyCell[i]);
        const set = (r: Rect, t: number, isSky = 0) => {
            for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
                const i = y * GRID_W + x;
                touch(i);
                this.tiles[i] = t;
                this.skyCell[i] = isSky;
                if (t !== TILE_SOLID) this.carvedBy[i] = id;
            }
        };
        this.history.push({ cells: log, length: this.length, finish: this.finish, top: this.routeTop });
        const sky = skyRects(p);
        p.air.forEach(r => set(r, TILE_AIR));
        sky.forEach(r => set(r, TILE_AIR, 1));
        p.spikes.forEach(r => set(r, TILE_SPIKE));
        p.slopes.forEach(s => set(cell(s.c, s.r), slopeTile(s.rise)));
        p.fill.forEach(r => set(r, TILE_SOLID));
        for (const r of carvedRects(p)) {
            for (let y = r.y0 - MARGIN; y <= r.y1 + MARGIN; y++) for (let x = r.x0 - MARGIN; x <= r.x1 + MARGIN; x++) {
                const i = y * GRID_W + x;
                if (x >= 0 && y >= 0 && x < GRID_W && y < GRID_H && this.owner[i] === 0) { touch(i); this.owner[i] = id; }
            }
        }
        for (const r of p.air) this.routeTop = Math.min(this.routeTop, r.y0);
        this.length += p.length;
        if (p.finish) this.finish = p.finish;
    }

    undo() {
        const h = this.history.pop()!;
        for (let k = h.cells.length - 5; k >= 0; k -= 5) {
            this.tiles[h.cells[k]] = h.cells[k + 1];
            this.owner[h.cells[k]] = h.cells[k + 2];
            this.carvedBy[h.cells[k]] = h.cells[k + 3];
            this.skyCell[h.cells[k]] = h.cells[k + 4];
        }
        this.length = h.length;
        this.finish = h.finish;
        this.routeTop = h.top;
        this.seg--;
    }

    /** Crop to the carved area (plus a dirt border the camera can see) and build the Level. */
    toLevel(meta: { id: string; name: string; seed: number; spawnCells: [number, number][]; border?: Cell }): Level {
        return gridToLevel(this.tiles, GRID_W, GRID_H, {
            ...meta, boxCells: [], finish: this.finish!, top: Math.max(SKY_TOP, this.routeTop - 16), decorate: true,
        });
    }
}

/**
 * Shared by every level source: crop a tile grid to its open area, pad it with solid ground,
 * convert cells to pixels and compute the racing line.
 */
export function gridToLevel(
    tiles: Uint8Array, w: number, h: number,
    meta: {
        id: string; name: string; seed: number; spawnCells: [number, number][]; boxCells: [number, number][]; finish: Rect;
        /** crop the top here instead of just above the highest open cell (sky columns run off the top) */
        top?: number;
        /** first column runners can use, and the floor row of the start area */
        border?: Cell;
        /** add random power-up platforms and pipes (generated courses) */
        decorate?: boolean;
        signs?: { c: number; r: number; text: string; localText?: string }[];
    },
): Level {
    let minX = w, minY = h, maxX = 0, maxY = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (tiles[y * w + x] !== TILE_SOLID) {
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
    }
    const padX = 32, padY = 20; // padX > half the view width, so the camera never sees past the sides
    const ox = minX - padX, oy = meta.top ?? minY - padY;
    const cols = maxX - minX + 1 + padX * 2, rows = maxY - oy + 1 + padY;
    const out = new Uint8Array(cols * rows).fill(TILE_SOLID);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const gx = x + ox, gy = y + oy;
        if (gx >= 0 && gy >= 0 && gx < w && gy < h) out[y * cols + x] = tiles[gy * w + gx];
    }
    const px = (c: number) => (c - ox) * TILE;
    const py = (r: number) => (r - oy) * TILE;
    const f = meta.finish;
    const boxCells = meta.boxCells.map(([c, r]) => [c - ox, r - oy] as [number, number]);
    if (meta.decorate) {
        // Nothing near the spawns or inside the finish.
        const clear = (c: number, r: number) => meta.spawnCells.some(([sc, sr]) => Math.abs(c + ox - sc) < 8 && Math.abs(r + oy - sr) < 6)
            || (c + ox >= f.x0 - 2 && c + ox <= f.x1 + 2 && r + oy >= f.y0 - 2 && r + oy <= f.y1 + 2);
        boxCells.push(...decorate(out, cols, rows, meta.seed, clear));
    }
    const finishCell = { c: Math.round((f.x0 + f.x1) / 2) - ox, r: f.y1 - oy };
    const s0 = meta.spawnCells[0];
    const line = computeRacingLine(cols, rows, out, { c: s0[0] - ox, r: s0[1] - oy }, finishCell);
    return {
        id: meta.id, name: meta.name, seed: meta.seed, cols, rows, tiles: out,
        nodes: line.map(({ c, r }) => ({ x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 })),
        boxes: boxCells.map(([tx, ty]) => ({ tx, ty })),
        signs: meta.signs?.map((s): Sign => ({ x: px(s.c), y: py(s.r), text: s.text, localText: s.localText })),
        spawns: meta.spawnCells.map(([c, r]) => ({ x: px(c) + (TILE - PLAYER_W) / 2, y: py(r + 1) - PLAYER_H })),
        border: meta.border && { x: px(meta.border.c), floor: py(meta.border.r) },
        finish: { x: px(f.x0), y: py(f.y0), w: (f.x1 - f.x0 + 1) * TILE, h: (f.y1 - f.y0 + 1) * TILE },
    };
}
