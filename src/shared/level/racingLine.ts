import { TILE_AIR, TILE_SOLID } from './tiles';

export interface Cell { c: number; r: number; }

/**
 * Finds the racing line through a tile grid: the cheapest 4-connected path of air cells
 * from `from` to `to`, preferring cells with ground just below (so the line follows floors
 * rather than ceilings). Used for every kind of level, so level authors never draw it.
 */
export function computeRacingLine(cols: number, rows: number, tiles: Uint8Array, from: Cell, to: Cell): Cell[] {
    const n = cols * rows;
    const dist = new Float64Array(n).fill(Infinity);
    const prev = new Int32Array(n).fill(-1);
    const heap = new MinHeap();
    const start = from.r * cols + from.c, goal = to.r * cols + to.c;
    if (tiles[start] !== TILE_AIR || tiles[goal] !== TILE_AIR) throw new Error('racing line: start or finish is not open air');
    dist[start] = 0;
    heap.push(0, start);

    const groundNear = (i: number) => {
        const r = Math.floor(i / cols);
        for (let k = 1; k <= 2 && r + k < rows; k++) if (tiles[i + k * cols] !== TILE_AIR) return true;
        return false;
    };

    while (heap.size) {
        const [d, i] = heap.pop();
        if (i === goal) break;
        if (d > dist[i]) continue;
        const c = i % cols;
        const nbrs = [i - cols, i + cols, c > 0 ? i - 1 : -1, c < cols - 1 ? i + 1 : -1];
        for (const j of nbrs) {
            if (j < 0 || j >= n || tiles[j] !== TILE_AIR) continue;
            const nd = d + 1 + (groundNear(j) ? 0 : 2);
            if (nd < dist[j]) { dist[j] = nd; prev[j] = i; heap.push(nd, j); }
        }
    }
    if (prev[goal] === -1 && goal !== start) throw new Error('racing line: finish is not reachable from the start');

    const path: Cell[] = [];
    for (let i = goal; i !== -1; i = prev[i]) path.push({ c: i % cols, r: Math.floor(i / cols) });
    return path.reverse();
}

/** True if the cell is open and stands on something (a place a runner can rest). */
export function isStandable(cols: number, rows: number, tiles: Uint8Array, c: number, r: number) {
    if (r + 1 >= rows) return false;
    return tiles[r * cols + c] === TILE_AIR && tiles[(r + 1) * cols + c] === TILE_SOLID;
}

class MinHeap {
    private k: number[] = [];
    private v: number[] = [];
    get size() { return this.k.length; }
    push(key: number, val: number) {
        const k = this.k, v = this.v;
        k.push(key); v.push(val);
        let i = k.length - 1;
        while (i > 0) {
            const p = (i - 1) >> 1;
            if (k[p] <= k[i]) break;
            [k[p], k[i]] = [k[i], k[p]]; [v[p], v[i]] = [v[i], v[p]];
            i = p;
        }
    }
    pop(): [number, number] {
        const k = this.k, v = this.v;
        const top: [number, number] = [k[0], v[0]];
        const lk = k.pop()!, lv = v.pop()!;
        if (k.length) {
            k[0] = lk; v[0] = lv;
            let i = 0;
            for (;;) {
                const l = 2 * i + 1, r = l + 1;
                let m = i;
                if (l < k.length && k[l] < k[m]) m = l;
                if (r < k.length && k[r] < k[m]) m = r;
                if (m === i) break;
                [k[m], k[i]] = [k[i], k[m]]; [v[m], v[i]] = [v[i], v[m]];
                i = m;
            }
        }
        return top;
    }
}
