import { PLAYER_H, PLAYER_W, TILE } from '../constants';
import type { Level } from './level';
import { computeRacingLine } from './racingLine';
import { TILE_AIR, TILE_SOLID, TILE_SPIKE } from './tiles';

/**
 * Grid carving engine used by the random generator. Starts as solid ground; "plans"
 * (sections, prefabs) carve air into it. Enforces that a plan only carves solid ground,
 * keeps MARGIN tiles away from every earlier plan except the one it continues, and
 * touches existing air only at its entrance. Supports undo for backtracking.
 */

export const GRID_W = 700;
export const GRID_H = 420;
export const CORRIDOR_H = 6;
const MARGIN = 2;

/** Inclusive tile rectangle. */
export interface Rect { x0: number; y0: number; x1: number; y1: number; }

/** Where the next plan starts: the column to carve first, the floor row below it, and heading. */
export interface Cursor { col: number; floor: number; dir: 1 | -1; }

/** A proposed piece of route. Produced by section builders and prefabs. */
export interface Plan {
    kind: string;
    air: Rect[];
    spikes: Rect[];
    /** solid tiles placed after carving (bumps, ledges, prefab walls) */
    fill: Rect[];
    /** item box positions (tile col, row) */
    boxes: [number, number][];
    next: Cursor;
    /** rough route length in tiles, used to size the course */
    length: number;
    finish?: Rect;
}

export const cell = (c: number, r: number): Rect => ({ x0: c, y0: r, x1: c, y1: r });

export class Carver {
    readonly tiles = new Uint8Array(GRID_W * GRID_H).fill(TILE_SOLID);
    private owner = new Int32Array(GRID_W * GRID_H);
    private history: { cells: number[]; boxes: number; length: number; finish: Rect | null }[] = [];
    boxes: [number, number][] = [];
    finish: Rect | null = null;
    length = 0;
    private seg = 0;

    fits(p: Plan, c: Cursor): boolean {
        const id = this.seg + 1;
        const entryCol = c.col - c.dir;
        const own = new Set<number>();
        for (const r of [...p.air, ...p.spikes]) {
            for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
                if (x < 4 || y < 4 || x >= GRID_W - 4 || y >= GRID_H - 4) return false;
                if (this.tiles[y * GRID_W + x] !== TILE_SOLID) return false;
                own.add(y * GRID_W + x);
            }
        }
        for (const r of [...p.air, ...p.spikes]) {
            for (let y = r.y0 - 1; y <= r.y1 + 1; y++) for (let x = r.x0 - 1; x <= r.x1 + 1; x++) {
                const i = y * GRID_W + x;
                if (own.has(i)) continue;
                const o = this.owner[i];
                if (o !== 0 && o !== id - 1) return false;
                if (this.tiles[i] !== TILE_SOLID) {
                    const isEntry = x === entryCol && y >= c.floor - CORRIDOR_H && y <= c.floor - 1;
                    if (!isEntry) return false;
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
        const touch = (i: number) => log.push(i, this.tiles[i], this.owner[i]);
        const set = (r: Rect, t: number) => {
            for (let y = r.y0; y <= r.y1; y++) for (let x = r.x0; x <= r.x1; x++) {
                const i = y * GRID_W + x;
                touch(i);
                this.tiles[i] = t;
            }
        };
        this.history.push({ cells: log, boxes: this.boxes.length, length: this.length, finish: this.finish });
        p.air.forEach(r => set(r, TILE_AIR));
        p.spikes.forEach(r => set(r, TILE_SPIKE));
        p.fill.forEach(r => set(r, TILE_SOLID));
        for (const r of [...p.air, ...p.spikes]) {
            for (let y = r.y0 - MARGIN; y <= r.y1 + MARGIN; y++) for (let x = r.x0 - MARGIN; x <= r.x1 + MARGIN; x++) {
                const i = y * GRID_W + x;
                if (x >= 0 && y >= 0 && x < GRID_W && y < GRID_H && this.owner[i] === 0) { touch(i); this.owner[i] = id; }
            }
        }
        this.boxes.push(...p.boxes);
        this.length += p.length;
        if (p.finish) this.finish = p.finish;
    }

    undo() {
        const h = this.history.pop()!;
        for (let k = h.cells.length - 3; k >= 0; k -= 3) {
            this.tiles[h.cells[k]] = h.cells[k + 1];
            this.owner[h.cells[k]] = h.cells[k + 2];
        }
        this.boxes.length = h.boxes;
        this.length = h.length;
        this.finish = h.finish;
        this.seg--;
    }

    /** Crop to the carved area (plus a dirt border the camera can see) and build the Level. */
    toLevel(meta: { id: string; name: string; seed: number; spawnCells: [number, number][] }): Level {
        return gridToLevel(this.tiles, GRID_W, GRID_H, {
            ...meta, boxCells: this.boxes, finish: this.finish!,
        });
    }
}

/**
 * Shared by every level source: crop a tile grid to its open area, pad it with solid ground,
 * convert cells to pixels and compute the racing line.
 */
export function gridToLevel(
    tiles: Uint8Array, w: number, h: number,
    meta: { id: string; name: string; seed: number; spawnCells: [number, number][]; boxCells: [number, number][]; finish: Rect },
): Level {
    let minX = w, minY = h, maxX = 0, maxY = 0;
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
        if (tiles[y * w + x] !== TILE_SOLID) {
            minX = Math.min(minX, x); maxX = Math.max(maxX, x);
            minY = Math.min(minY, y); maxY = Math.max(maxY, y);
        }
    }
    const padX = 24, padY = 16; // > half the view, so the camera never sees past the edge
    const ox = minX - padX, oy = minY - padY;
    const cols = maxX - minX + 1 + padX * 2, rows = maxY - minY + 1 + padY * 2;
    const out = new Uint8Array(cols * rows).fill(TILE_SOLID);
    for (let y = 0; y < rows; y++) for (let x = 0; x < cols; x++) {
        const gx = x + ox, gy = y + oy;
        if (gx >= 0 && gy >= 0 && gx < w && gy < h) out[y * cols + x] = tiles[gy * w + gx];
    }
    const px = (c: number) => (c - ox) * TILE;
    const py = (r: number) => (r - oy) * TILE;
    const f = meta.finish;
    const finishCell = { c: Math.round((f.x0 + f.x1) / 2) - ox, r: f.y1 - oy };
    const s0 = meta.spawnCells[0];
    const line = computeRacingLine(cols, rows, out, { c: s0[0] - ox, r: s0[1] - oy }, finishCell);
    return {
        id: meta.id, name: meta.name, seed: meta.seed, cols, rows, tiles: out,
        nodes: line.map(({ c, r }) => ({ x: c * TILE + TILE / 2, y: r * TILE + TILE / 2 })),
        boxes: meta.boxCells.map(([c, r]) => ({ x: px(c), y: py(r) })),
        spawns: meta.spawnCells.map(([c, r]) => ({ x: px(c) + (TILE - PLAYER_W) / 2, y: py(r + 1) - PLAYER_H })),
        finish: { x: px(f.x0), y: py(f.y0), w: (f.x1 - f.x0 + 1) * TILE, h: (f.y1 - f.y0 + 1) * TILE },
    };
}
