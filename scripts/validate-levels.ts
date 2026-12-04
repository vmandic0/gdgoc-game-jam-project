/**
 * Level validator: proves every chunk (and full generated courses) can be beaten.
 *
 * A depth-first search plays the real physics (stepBody) choosing, every few ticks,
 * whether jump is held or not. Run with: npm run validate
 */
import { CHUNKS } from '../src/shared/chunks';
import { buildTestLevel, generateLevel, Level } from '../src/shared/level';
import { Body, nextCamX, speedAt, stepBody } from '../src/shared/sim';
import { FALL_DEATH_Y, MAX_SPEED, MIN_SPEED, PLAYER_W, START_X } from '../src/shared/constants';

const DECISION_TICKS = 3; // input can only change every 3 ticks (conservative: humans are finer)

interface Node extends Body { camX: number; }

function solve(level: Level, speedFn: (camX: number) => number, budget = 400000): boolean {
    const start: Node = {
        x: START_X, y: level.spawnY, vy: 0, onGround: true, blocked: false,
        coyote: 0, jumpBuffer: 0, jumpHeld: false, prevJump: false, camX: 0,
    };
    const seen = new Set<string>();
    const stack: Node[] = [start];
    let expanded = 0;
    while (stack.length) {
        const n = stack.pop()!;
        if (n.x >= level.finishX) return true;
        if (++expanded > budget) return false;
        for (const jump of [true, false]) { // false pushed last = explored first
            const c: Node = { ...n };
            let dead = false;
            for (let t = 0; t < DECISION_TICKS; t++) {
                stepBody(level, c, jump, speedFn(c.camX));
                c.camX = nextCamX(level, c.camX, c.x);
                if (c.y > FALL_DEATH_Y || c.x + PLAYER_W < c.camX) { dead = true; break; }
            }
            if (dead) continue;
            const key = `${Math.round(c.x)},${Math.round(c.y)},${Math.round(c.vy / 10)},${+c.prevJump},${+c.jumpHeld},${c.coyote},${c.jumpBuffer}`;
            if (seen.has(key)) continue;
            seen.add(key);
            stack.push(c);
        }
    }
    return false;
}

// Sanity check: the solver must reject impossible layouts.
const impossible = [
    ['###' + '.'.repeat(14) + '###'],                                   // gap wider than any jump
    ['....H.....', '....H.....', '....H.....', '....H.....', '....H.....', '....H.....', '##########'], // 6-tile wall
    // 1-tile bump under a 2-tile-high ceiling that is too tall to climb over
    ['..BBBBBBBBBB....', '..BBBBBBBBBB....', '..BBBBBBBBBB....', '..BBBBBBBBBB....', '................', '..........H.....', '################'],
];
for (const rows of impossible) {
    if (solve(buildTestLevel(rows), () => MAX_SPEED)) { console.log('SOLVER BUG: beat an impossible layout', rows); process.exit(2); }
}
if (!solve(buildTestLevel(['....H.....', '##########']), () => MIN_SPEED)) { console.log('SOLVER BUG: failed a trivial layout'); process.exit(2); }

const tierMinSpeed = [MIN_SPEED, MIN_SPEED + (MAX_SPEED - MIN_SPEED) * 0.3, MIN_SPEED + (MAX_SPEED - MIN_SPEED) * 0.65];
let failures = 0;

console.log('Chunks (each tested from its tier\'s min speed up to max speed):');
for (const chunk of CHUNKS) {
    const speeds: number[] = [];
    for (let v = Math.floor(tierMinSpeed[chunk.tier]); v <= MAX_SPEED; v += 25) speeds.push(v);
    speeds.push(MAX_SPEED);
    const bad = speeds.filter(v => !solve(buildTestLevel(chunk.rows), () => v));
    if (bad.length) failures++;
    console.log(`  ${bad.length ? 'FAIL' : 'ok  '} ${chunk.name.padEnd(16)} tier ${chunk.tier}${bad.length ? '  unbeatable at ' + bad.map(Math.round).join(', ') + ' px/s' : ''}`);
}

const SEEDS = Number(process.argv[2] ?? 40);
let coursesOk = 0;
for (let seed = 1; seed <= SEEDS; seed++) {
    const level = generateLevel(seed);
    if (solve(level, camX => speedAt(level, camX), 3_000_000)) coursesOk++;
    else { failures++; console.log(`  FAIL course seed ${seed}: ${level.sections.map(s => s.name).join(' > ')}`); }
}
console.log(`Full courses: ${coursesOk}/${SEEDS} beatable`);
process.exit(failures ? 1 : 0);
