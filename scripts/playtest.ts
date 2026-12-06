/**
 * Level checker. Validates every prefab and designed level, then proves courses can be
 * finished with the real controls and physics (stepBody): a best-first search over inputs
 * (left / right / none x jump / no jump, changeable every few ticks), always expanding the
 * state furthest along the racing line.
 *
 *   npm run playtest            -> all designed levels + random seeds 1..50
 *   npm run playtest -- 100     -> random seeds 1..100
 *   DUMP=1 to print an ASCII map around where the solver got stuck; FROM=n to start at seed n
 */
import {
    buildDesignedLevel, generateRandomLevel, Level, PREFABS, tileAt, TILE_AIR, TILE_SPIKE, validatePrefab,
} from '../src/shared/level';
import { DESIGNED_LEVELS } from '../src/shared/level/designed';
import { corridor, SECTION_TYPES } from '../src/shared/level/sections';
import { baseStats } from '../src/shared/powerups';
import { createRng } from '../src/shared/rng';
import { Body, Input, newBody, stepBody, updateProgress } from '../src/shared/sim';
import { PLAYER_H, PLAYER_W, TILE } from '../src/shared/constants';

const DECISION_TICKS = 4;
const STATS = baseStats();
const ACTIONS: Input[] = [];
for (const move of [1, -1, 0]) for (const jump of [true, false]) {
    ACTIONS.push({ left: move < 0, right: move > 0, jump, item: false, down: false });
}

interface Node { b: Body & { progress: number }; tick: number; checkpoint: boolean; }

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

function solve(level: Level, budget = 400_000, checkpoint?: (body: Body) => boolean, target?: { x: number; y: number }): { ok: boolean; best: Node; secs: number } {
    const start: Node = { b: { ...newBody(level.spawns[0].x, level.spawns[0].y, STATS.airJumps), progress: 0 }, tick: 0, checkpoint: !checkpoint };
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
                if (stepBody(level, b, input, STATS).spiked) { dead = true; break; }
            }
            if (dead) continue;
            updateProgress(level, b);
            // Open sky is endless: never wander more than 8 tiles above the racing line.
            const node = level.nodes[b.progress];
            if (b.y + PLAYER_H / 2 < node.y - 8 * TILE) continue;
            const c: Node = { b, tick, checkpoint: n.checkpoint || !!checkpoint?.(b) };
            if (c.checkpoint && inFinish(level, b)) return { ok: true, best: c, secs: tick / 60 };
            const key = `${Math.round(b.x / 3)},${Math.round(b.y / 3)},${Math.round(b.vx / 40)},${Math.round(b.vy / 40)},${b.airJumps},${+b.prevJump},${+b.jumpHeld},${b.wallDir},${b.lockTicks > 0},${b.slope},${b.wallStick > 0 && b.wallStick < 12},${+c.checkpoint}`;
            if (seen.has(key)) continue;
            seen.add(key);
            if (b.progress > best.b.progress) best = c;
            // Furthest along first; stay near the line (big open areas are mostly dead ends for a search).
            const off = Math.hypot(b.x + PLAYER_W / 2 - node.x, b.y + PLAYER_H / 2 - node.y);
            const score = target && !c.checkpoint
                ? -Math.hypot(b.x - target.x, b.y - target.y) - tick * 0.5
                : (target ? 1_000_000 : 0) + b.progress * 100 - tick * 0.5 - off * 2;
            heap.push(score, c);
        }
    }
    return { ok: false, best, secs: best.tick / 60 };
}

const solveHard = (level: Level, checkpoint?: (body: Body) => boolean, target?: { x: number; y: number }) => { const r = solve(level, 400_000, checkpoint, target); return r.ok ? r : solve(level, 3_000_000, checkpoint, target); };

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

let failures = 0;

// 1. Prefabs must parse.
for (const p of PREFABS) {
    const errs = validatePrefab(p);
    if (errs.length) { failures++; console.log(`  prefab '${p.id}': ${errs.join('; ')}`); }
}

// 2. Solver sanity check: wall off the route completely -> the solver must fail.
{
    const level = generateRandomLevel(1);
    const col = Math.floor(level.nodes[150].x / TILE);
    for (let r = 0; r < level.rows; r++) level.tiles[r * level.cols + col] = 1;
    if (solve(level, 100_000).ok) { console.log('SOLVER BUG: passed through a solid wall'); process.exit(2); }
}

console.log("sanity ok");
{
    let pits = 0, unprotected = 0;
    for (const dir of [1, -1] as const) for (const open of [true, false]) for (let seed = 1; seed <= 100; seed++) {
        const floor = 210;
        const plan = corridor({ col: 350, floor, dir }, createRng(seed), 22, { difficulty: 1, calm: false, open });
        for (const pit of plan.air.filter(rect => rect.y0 >= floor)) {
            pits++;
            if (!plan.spikes.some(spike => spike.x0 <= pit.x0 && spike.x1 >= pit.x1 && spike.y0 === pit.y1 + 1)) unprotected++;
        }
    }
    if (!pits || unprotected) { failures++; console.log(`  spike pits: ${unprotected} unprotected of ${pits}`); }
    else console.log(`  spike pits: ok (${pits} checked)`);
}
{
    const valley = SECTION_TYPES.find(section => section.id === 'spike-valley');
    let invalid = 0;
    for (const dir of [1, -1] as const) for (let seed = 1; seed <= 100; seed++) {
        const plan = valley?.build({ col: 350, floor: 210, dir }, createRng(seed), { difficulty: 0.5, calm: false, open: false });
        const rises = new Set(plan?.slopes.map(slope => slope.rise * dir));
        if (!plan || !plan.spikes.length || !rises.has(1) || !rises.has(-1)) invalid++;
    }
    if (invalid) { failures++; console.log(`  spike valleys: ${invalid} invalid layouts`); }
    else console.log('  spike valleys: ok (200 layouts)');
}
{
    const layered = SECTION_TYPES.find(section => section.id === 'layered-corridor');
    if (!layered) {
        failures++;
        console.log('layered corridor: missing');
    } else {
        try {
            let invalidLayouts = 0;
            for (const dir of [1, -1] as const) for (const open of [true, false]) for (let seed = 1; seed <= 100; seed++) {
                const floor = 210;
                const plan = layered.build({ col: 350, floor, dir }, createRng(seed), { difficulty: 0.5, calm: false, open });
                const upper = plan.fill.filter(rect => rect.y0 === floor - 4 && rect.y1 === rect.y0).sort((a, b) => a.x0 - b.x0);
                if (upper.length < 3 || plan.slopes.length < 4 || upper.some((rect, index) => index > 0 && rect.x0 - upper[index - 1].x1 - 1 < 2)) invalidLayouts++;
            }
            if (invalidLayouts) { failures++; console.log(`  layered openings: ${invalidLayouts} invalid layouts`); }
            else console.log('  layered openings: ok (400 layouts)');
            const level = generateRandomLevel(1, { length: 65, prefabs: [], sections: [layered] });
            const result = solveHard(level);
            if (result.ok) console.log(`  layered corridor: ok (${result.secs.toFixed(1)}s)`);
            else { failures++; console.log('  layered corridor: NOT solved'); }
            const spawn = level.spawns[0];
            let highestGround = Infinity;
            const upper = solveHard(level, body => {
                if (!body.onGround || body.x < spawn.x + 18 * TILE || body.x > spawn.x + 46 * TILE) return false;
                highestGround = Math.min(highestGround, body.y);
                return body.y <= spawn.y - 4 * TILE + 1;
            }, { x: spawn.x + 20 * TILE, y: spawn.y - 4 * TILE });
            if (upper.ok) console.log(`  layered upper route: ok (${upper.secs.toFixed(1)}s)`);
            else { failures++; console.log(`  layered upper route: NOT solved (highest ground ${spawn.y - highestGround}px)`); }
        } catch (error) {
            failures++;
            console.log(`  layered corridor: ${(error as Error).message}`);
        }
    }
}
for (const [id, length] of [['climb', 35], ['drop', 35], ['spike-valley', 15]] as const) for (const seed of [1, 2, 3, 4]) {
    const section = SECTION_TYPES.find(candidate => candidate.id === id);
    if (!section) {
        failures++;
        console.log(`  ${id}: missing`);
        continue;
    }
    try {
        const level = generateRandomLevel(seed, { length, prefabs: [], sections: [section] });
        const result = solveHard(level);
        if (result.ok) console.log(`  ${id} seed ${seed}: ok (${result.secs.toFixed(1)}s)`);
        else { failures++; console.log(`  ${id} seed ${seed}: NOT solved`); }
    } catch (error) {
        failures++;
        console.log(`  ${id} seed ${seed}: ${(error as Error).message}`);
    }
}
// 2b. Every prefab must be beatable when forced into a course (alone with plain corridors).
{
    const corridorSection = SECTION_TYPES.find(section => section.id === 'corridor');
    const only = process.env.PREFAB;
    for (const p of PREFABS) {
        if (only && p.id !== only) continue;
        for (const seed of [1, 2]) {
            try {
                const level = generateRandomLevel(seed, { length: 90, prefabs: [{ ...p, minDifficulty: 0 }], prefabChance: 1, sections: corridorSection ? [corridorSection] : undefined });
                const used = level.nodes.length > 0;
                const r = solveHard(level);
                if (used && r.ok) console.log(`  prefab ${p.id} seed ${seed}: ok (${r.secs.toFixed(1)}s)`);
                else { failures++; console.log(`  prefab ${p.id} seed ${seed}: NOT solved`); }
            } catch (e) {
                failures++; console.log(`  prefab ${p.id} seed ${seed}: ${(e as Error).message}`);
            }
        }
    }
}
// 3. Designed levels must build and be beatable.
for (const def of DESIGNED_LEVELS) {
    try {
        const level = buildDesignedLevel(def);
        const r = solveHard(level);
        if (r.ok) console.log(`  level '${def.id}': ok (${r.secs.toFixed(1)}s)`);
        else { failures++; console.log(`  level '${def.id}': NOT beatable (node ${r.best.b.progress}/${level.nodes.length})`); if (process.env.DUMP) dump(level, r.best.b); }
    } catch (e) {
        failures++; console.log(`  level '${def.id}': ${(e as Error).message}`);
    }
}

// 4. Random courses.
const SEEDS = Number(process.argv[2] ?? 50);
let ok = 0, secs = 0;
const t0 = Date.now();
const from = Number(process.env.FROM ?? 1);
for (let seed = from; seed <= SEEDS; seed++) {
    const level = generateRandomLevel(seed);
    const r = solveHard(level);
    if (process.env.VERBOSE) console.log(`  seed ${seed}: ${r.ok ? "ok" : "FAIL"} ${((Date.now() - t0) / 1000).toFixed(1)}s`);
    if (r.ok) { ok++; secs += r.secs; continue; }
    failures++;
    console.log(`  seed ${seed}: NOT solved (node ${r.best.b.progress}/${level.nodes.length})`);
    if (process.env.DUMP) dump(level, r.best.b);
}
const n = SEEDS - from + 1;
console.log(`random: solved ${ok}/${n}; avg solver finish time ${(secs / Math.max(1, ok)).toFixed(1)}s; took ${((Date.now() - t0) / 1000).toFixed(1)}s`);
process.exit(failures ? 1 : 0);
