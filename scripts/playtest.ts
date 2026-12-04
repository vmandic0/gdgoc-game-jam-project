/**
 * Course solver: proves generated courses can be finished with the real controls and
 * the real physics (stepBody). Best-first search over inputs (left / right / none x
 * jump / no jump, changeable every few ticks), always expanding the state furthest
 * along the racing line. Run with: npm run playtest [-- seeds]
 */
import { generateLevel, Level, tileAt, TILE_AIR, TILE_SPIKE } from '../src/shared/level';
import { Body, Input, newBody, speedMultAt, stepBody, updateProgress } from '../src/shared/sim';
import { PLAYER_H, PLAYER_W, TILE } from '../src/shared/constants';

const DECISION_TICKS = 4;
const ACTIONS: Input[] = [];
for (const move of [1, -1, 0]) for (const jump of [true, false]) {
    ACTIONS.push({ left: move < 0, right: move > 0, jump, sprint: false, item: false });
}

interface Node { b: Body & { progress: number }; tick: number; }

class Heap {
    private a: { k: number; n: Node }[] = [];
    get size() { return this.a.length; }
    push(k: number, n: Node) {
        const a = this.a; a.push({ k, n });
        let i = a.length - 1;
        while (i > 0) { const p = (i - 1) >> 1; if (a[p].k >= a[i].k) break; [a[p], a[i]] = [a[i], a[p]]; i = p; }
    }
    pop(): Node {
        const a = this.a, top = a[0].n, last = a.pop()!;
        if (a.length) {
            a[0] = last;
            let i = 0;
            for (;;) {
                const l = 2 * i + 1, r = l + 1; let m = i;
                if (l < a.length && a[l].k > a[m].k) m = l;
                if (r < a.length && a[r].k > a[m].k) m = r;
                if (m === i) break;
                [a[m], a[i]] = [a[i], a[m]]; i = m;
            }
        }
        return top;
    }
}

function inFinish(level: Level, b: Body) {
    const f = level.finish, cx = b.x + PLAYER_W / 2, cy = b.y + PLAYER_H / 2;
    return cx >= f.x && cx <= f.x + f.w && cy >= f.y && cy <= f.y + f.h;
}

function solve(level: Level, budget = 400_000): { ok: boolean; best: Node; expanded: number; secs: number } {
    const start: Node = { b: { ...newBody(level.spawns[0].x, level.spawns[0].y), progress: 0 }, tick: 0 };
    const heap = new Heap();
    const seen = new Set<string>();
    heap.push(0, start);
    let best = start, expanded = 0;
    while (heap.size && expanded < budget) {
        const n = heap.pop();
        expanded++;
        for (const input of ACTIONS) {
            const b = { ...n.b };
            let tick = n.tick, dead = false;
            for (let t = 0; t < DECISION_TICKS; t++) {
                tick++;
                if (stepBody(level, b, input, speedMultAt(tick)).spiked) { dead = true; break; }
            }
            if (dead) continue;
            updateProgress(level, b);
            const c: Node = { b, tick };
            if (inFinish(level, b)) return { ok: true, best: c, expanded, secs: tick / 60 };
            const key = `${Math.round(b.x / 3)},${Math.round(b.y / 3)},${Math.round(b.vx / 40)},${Math.round(b.vy / 40)},${b.airJumps},${+b.prevJump},${+b.jumpHeld},${b.wallDir},${b.lockTicks > 0}`;
            if (seen.has(key)) continue;
            seen.add(key);
            if (b.progress > best.b.progress) best = c;
            heap.push(b.progress * 100 - tick * 0.5, c);
        }
    }
    return { ok: false, best, expanded, secs: best.tick / 60 };
}

/** ASCII map: # solid, ^ spike, o racing line, P = furthest point reached */
function dump(level: Level, b: Body) {
    const pc = Math.floor((b.x + PLAYER_W / 2) / TILE), pr = Math.floor((b.y + PLAYER_H / 2) / TILE);
    const line = new Set(level.nodes.map(n => `${Math.floor(n.x / TILE)},${Math.floor(n.y / TILE)}`));
    let out = '';
    for (let r = pr - 12; r <= pr + 10; r++) {
        for (let c = pc - 30; c <= pc + 30; c++) {
            const t = tileAt(level, c, r);
            out += c === pc && r === pr ? 'P' : t === TILE_SPIKE ? '^' : t !== TILE_AIR ? '#' : line.has(`${c},${r}`) ? 'o' : '.';
        }
        out += String.fromCharCode(10);
    }
    console.log(out);
}

function sectionAt(level: Level, node: number) {
    let kind = '?';
    for (const s of level.sections) if (s.node <= node) kind = s.kind;
    return kind;
}

// Sanity check: wall off the route completely -> the solver must fail.
{
    const level = generateLevel(1);
    const n = level.nodes[150];
    const col = Math.floor(n.x / TILE);
    for (let r = 0; r < level.rows; r++) level.tiles[r * level.cols + col] = 1;
    if (solve(level, 100_000).ok) { console.log('SOLVER BUG: passed through a solid wall'); process.exit(2); }
}

const SEEDS = Number(process.argv[2] ?? 50);
let ok = 0, secs = 0;
const t0 = Date.now();
for (let seed = Number(process.env.FROM ?? 1); seed <= SEEDS; seed++) {
    const level = generateLevel(seed);
    let r = solve(level);
    if (!r.ok) r = solve(level, 3_000_000); // retry hard cases with a bigger search budget
    if (r.ok) { ok++; secs += r.secs; continue; }
    console.log(`  seed ${seed}: NOT solved, furthest = ${sectionAt(level, r.best.b.progress)} (node ${r.best.b.progress}/${level.nodes.length})`);
    if (process.env.DUMP) dump(level, r.best.b);
}
console.log(`solved ${ok}/${SEEDS} courses; avg solver finish time ${(secs / Math.max(1, ok)).toFixed(1)}s; took ${((Date.now() - t0) / 1000).toFixed(1)}s`);
process.exit(ok === SEEDS ? 0 : 1);
