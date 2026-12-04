import {
    AIR_ACCEL, AIR_FRICTION, AIR_JUMPS, BOX_SIZE, CAMERA_LERP, CAMERA_LOOKAHEAD_NODES,
    CAMERA_LOOKAHEAD_WEIGHT, COUNTDOWN_TICKS, COYOTE_TICKS, DOUBLE_JUMP_VELOCITY, DT, GRAVITY,
    GROUND_ACCEL, GROUND_FRICTION, JUMP_BUFFER_TICKS, JUMP_CUT, JUMP_VELOCITY, MAX_FALL_SPEED,
    MAX_SPEED_MULT, OFFSCREEN_MARGIN, PLAYER_H, PLAYER_NAMES, PLAYER_W, RUN_SPEED, SPEED_RAMP_SECONDS,
    SPRINT_SPEED, TICK_RATE, TILE, VIEW_H, VIEW_W, WALL_COYOTE_TICKS, WALL_JUMP_LOCK_TICKS,
    WALL_JUMP_VX, WALL_JUMP_VY, WALL_SLIDE_SPEED,
} from './constants';
import { Level, tileAt, TILE_SOLID, TILE_SPIKE } from './level';

/**
 * Deterministic, fixed-timestep match simulation.
 *
 * Inputs are plain "is the button held" booleans per tick, which is exactly what a
 * client would send to a server. The server can run stepMatch() authoritatively and
 * broadcast MatchState; clients just render it.
 */

export interface Input { left: boolean; right: boolean; jump: boolean; sprint: boolean; item: boolean; }
export const NO_INPUT: Input = { left: false, right: false, jump: false, sprint: false, item: false };

export type ItemKind = 'swap';
export type JumpKind = 'ground' | 'double' | 'wall';

/** The physics part of a runner: everything stepBody() needs. */
export interface Body {
    x: number; y: number;      // top-left of hitbox
    vx: number; vy: number;
    onGround: boolean;
    wallDir: -1 | 0 | 1;       // stuck to a wall on this side (sliding)
    facing: -1 | 1;
    airJumps: number;
    coyote: number;
    wallCoyote: number;
    lastWallDir: -1 | 1;
    jumpBuffer: number;
    jumpHeld: boolean;
    prevJump: boolean;
    lockTicks: number;         // after a wall jump, input is forced away from the wall
    lockDir: -1 | 1;
}

export interface PlayerState extends Body {
    alive: boolean;
    finished: boolean;
    item: ItemKind | null;
    prevItem: boolean;
    sprinting: boolean;
    progress: number;          // index of nearest racing-line node
}

export type DeathReason = 'spikes' | 'behind';

export type GameEvent =
    | { type: 'go' }
    | { type: 'jump'; player: number; kind: JumpKind }
    | { type: 'land'; player: number }
    | { type: 'pickup'; player: number; box: number }
    | { type: 'swap'; player: number }
    | { type: 'die'; player: number; reason: DeathReason }
    | { type: 'finish'; player: number };

export type Phase = 'countdown' | 'running' | 'over';

export interface MatchState {
    tick: number;
    runTicks: number;
    phase: Phase;
    countdown: number;
    camX: number; camY: number;  // camera centre
    speedMult: number;
    leader: number;
    players: PlayerState[];
    boxTaken: boolean[];
    winner: number | null;       // player index, -1 for draw, null while running
    endReason: string;
    events: GameEvent[];
}

export function speedMultAt(runTicks: number) {
    return Math.min(MAX_SPEED_MULT, 1 + runTicks / TICK_RATE / SPEED_RAMP_SECONDS);
}

export function newBody(x: number, y: number): Body {
    return {
        x, y, vx: 0, vy: 0, onGround: true, wallDir: 0, facing: 1, airJumps: AIR_JUMPS,
        coyote: 0, wallCoyote: 0, lastWallDir: 1, jumpBuffer: 0, jumpHeld: false, prevJump: false,
        lockTicks: 0, lockDir: 1,
    };
}

export function createMatch(level: Level): MatchState {
    const players: PlayerState[] = level.spawns.map(s => ({
        ...newBody(s.x, s.y), alive: true, finished: false, item: null, prevItem: false,
        sprinting: false, progress: 0,
    }));
    const c = centre(players[0]);
    return {
        tick: 0, runTicks: 0, phase: 'countdown', countdown: COUNTDOWN_TICKS,
        camX: c.x, camY: c.y, speedMult: 1, leader: 0,
        players, boxTaken: level.boxes.map(() => false),
        winner: null, endReason: '', events: [],
    };
}

const centre = (p: { x: number; y: number }) => ({ x: p.x + PLAYER_W / 2, y: p.y + PLAYER_H / 2 });

export function stepMatch(s: MatchState, level: Level, inputs: Input[]): void {
    s.events = [];
    if (s.phase === 'over') return;
    s.tick++;

    if (s.phase === 'countdown') {
        s.players.forEach((p, i) => { p.prevJump = inputs[i].jump; p.prevItem = inputs[i].item; });
        if (--s.countdown <= 0) { s.phase = 'running'; s.events.push({ type: 'go' }); }
        return;
    }

    s.runTicks++;
    s.speedMult = speedMultAt(s.runTicks);

    // 1. Items
    s.players.forEach((p, i) => {
        const pressed = inputs[i].item && !p.prevItem;
        p.prevItem = inputs[i].item;
        if (pressed && p.item && p.alive && !p.finished) useItem(s, i);
    });

    // 2. Movement
    const deaths: { i: number; reason: DeathReason }[] = [];
    s.players.forEach((p, i) => {
        if (!p.alive || p.finished) return;
        p.sprinting = inputs[i].sprint;
        const r = stepBody(level, p, inputs[i], s.speedMult);
        if (r.jump) s.events.push({ type: 'jump', player: i, kind: r.jump });
        if (r.landed) s.events.push({ type: 'land', player: i });
        if (r.spiked) deaths.push({ i, reason: 'spikes' });
        updateProgress(level, p);
        collectBoxes(s, level, p, i);
    });

    // 3. Camera follows whoever is furthest along the racing line
    const alive = s.players.map((p, i) => ({ p, i })).filter(e => e.p.alive);
    if (alive.length) {
        const cur = s.players[s.leader];
        let lead = cur.alive ? s.leader : alive[0].i;
        for (const e of alive) if (e.p.progress > s.players[lead].progress) lead = e.i;
        s.leader = lead;
        const L = s.players[lead];
        const c = centre(L);
        const ahead = level.nodes[Math.min(level.nodes.length - 1, L.progress + CAMERA_LOOKAHEAD_NODES)];
        const tx = c.x + (ahead.x - c.x) * CAMERA_LOOKAHEAD_WEIGHT;
        const ty = c.y + (ahead.y - c.y) * CAMERA_LOOKAHEAD_WEIGHT;
        s.camX += (tx - s.camX) * CAMERA_LERP;
        s.camY += (ty - s.camY) * CAMERA_LERP;
    }

    // 4. Off-screen deaths and finish
    const finishedNow: number[] = [];
    s.players.forEach((p, i) => {
        if (!p.alive || p.finished || deaths.some(d => d.i === i)) return;
        const c = centre(p);
        if (Math.abs(c.x - s.camX) > VIEW_W / 2 + OFFSCREEN_MARGIN ||
            Math.abs(c.y - s.camY) > VIEW_H / 2 + OFFSCREEN_MARGIN) {
            deaths.push({ i, reason: 'behind' });
        } else {
            const f = level.finish;
            if (c.x >= f.x && c.x <= f.x + f.w && c.y >= f.y && c.y <= f.y + f.h) finishedNow.push(i);
        }
    });
    for (const d of deaths) {
        s.players[d.i].alive = false;
        s.events.push({ type: 'die', player: d.i, reason: d.reason });
    }
    for (const i of finishedNow) {
        s.players[i].finished = true;
        s.events.push({ type: 'finish', player: i });
    }

    if (finishedNow.length) {
        endMatch(s, finishedNow[0], `${PLAYER_NAMES[finishedNow[0]]} reached the finish!`);
    } else if (deaths.length) {
        const left = s.players.map((p, i) => (p.alive ? i : -1)).filter(i => i >= 0);
        if (left.length === 1) {
            const d = deaths[0];
            const how = d.reason === 'spikes' ? 'hit the spikes' : 'got left behind';
            endMatch(s, left[0], `${PLAYER_NAMES[d.i]} ${how}!`);
        } else if (left.length === 0) {
            endMatch(s, -1, 'Both runners went down!');
        }
    }
}

function endMatch(s: MatchState, winner: number, reason: string) {
    s.phase = 'over';
    s.winner = winner;
    s.endReason = reason;
}

function useItem(s: MatchState, i: number) {
    const me = s.players[i];
    const other = s.players[1 - i];
    if (me.item === 'swap') {
        if (!other.alive || other.finished) return;
        const keys = ['x', 'y', 'vx', 'vy', 'onGround', 'wallDir', 'progress', 'coyote', 'lockTicks'] as const;
        for (const k of keys) {
            const tmp = me[k];
            (me as any)[k] = other[k];
            (other as any)[k] = tmp;
        }
        me.item = null;
        s.events.push({ type: 'swap', player: i });
    }
}

function collectBoxes(s: MatchState, level: Level, p: PlayerState, i: number) {
    if (p.item) return;
    level.boxes.forEach((b, bi) => {
        if (s.boxTaken[bi] || p.item) return;
        if (p.x < b.x + BOX_SIZE && p.x + PLAYER_W > b.x && p.y < b.y + BOX_SIZE && p.y + PLAYER_H > b.y) {
            s.boxTaken[bi] = true;
            p.item = 'swap';
            s.events.push({ type: 'pickup', player: i, box: bi });
        }
    });
}

/**
 * Snap progress to the nearest racing-line node near the previous one that the runner
 * can actually see (no dirt in between), so progress never jumps through walls into a
 * neighbouring corridor.
 */
export function updateProgress(level: Level, p: { x: number; y: number; progress: number }) {
    const c = centre(p);
    const n = level.nodes;
    let best = p.progress, bestD = (6 * TILE) ** 2; // never snap to a node more than 6 tiles away
    for (let i = Math.max(0, p.progress - 20); i < Math.min(n.length, p.progress + 40); i++) {
        const d = (n[i].x - c.x) ** 2 + (n[i].y - c.y) ** 2;
        if (d < bestD && lineOfSight(level, c.x, c.y, n[i].x, n[i].y)) { bestD = d; best = i; }
    }
    p.progress = best;
}

function lineOfSight(level: Level, x0: number, y0: number, x1: number, y1: number) {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (TILE / 3));
    for (let k = 1; k < steps; k++) {
        const x = x0 + (x1 - x0) * k / steps, y = y0 + (y1 - y0) * k / steps;
        if (tileAt(level, Math.floor(x / TILE), Math.floor(y / TILE)) === TILE_SOLID) return false;
    }
    return true;
}

const EPS = 1e-6;
const approach = (v: number, target: number, step: number) =>
    v < target ? Math.min(v + step, target) : Math.max(v - step, target);

const solid = (level: Level, tx: number, ty: number) => tileAt(level, tx, ty) === TILE_SOLID;

/**
 * One tick of runner physics against the tile grid: run / sprint, jump, double jump,
 * wall slide and wall jump. Shared by the match and the bot tests.
 */
export function stepBody(level: Level, p: Body, input: Input, mult: number) {
    let jump: JumpKind | null = null;
    let landed = false, spiked = false;

    // --- Horizontal intent ---
    let move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (p.lockTicks > 0) { p.lockTicks--; move = p.lockDir; }
    if (move) p.facing = move as -1 | 1;

    const maxV = (input.sprint ? SPRINT_SPEED : RUN_SPEED) * mult;
    if (move) {
        const overspeed = Math.sign(p.vx) === move && Math.abs(p.vx) > maxV; // e.g. just let go of sprint
        const accel = overspeed ? AIR_FRICTION : (p.onGround ? GROUND_ACCEL : AIR_ACCEL) * mult;
        p.vx = approach(p.vx, move * maxV, accel * DT);
    } else {
        p.vx = approach(p.vx, 0, (p.onGround ? GROUND_FRICTION : AIR_FRICTION) * mult * DT);
    }

    // --- Jumps: ground (with coyote time), wall, then double jump ---
    const pressed = input.jump && !p.prevJump;
    p.prevJump = input.jump;
    if (pressed) p.jumpBuffer = JUMP_BUFFER_TICKS;
    else if (p.jumpBuffer > 0) p.jumpBuffer--;

    if (p.onGround) p.coyote = COYOTE_TICKS;
    else if (p.coyote > 0) p.coyote--;
    if (p.wallDir !== 0) { p.wallCoyote = WALL_COYOTE_TICKS; p.lastWallDir = p.wallDir; }
    else if (p.wallCoyote > 0) p.wallCoyote--;

    if (p.jumpBuffer > 0) {
        if (p.coyote > 0) {
            p.vy = -JUMP_VELOCITY;
            jump = 'ground';
        } else if (p.wallCoyote > 0) {
            const away = -p.lastWallDir as -1 | 1;
            p.vy = -WALL_JUMP_VY;
            p.vx = away * WALL_JUMP_VX * Math.sqrt(mult);
            p.lockTicks = WALL_JUMP_LOCK_TICKS;
            p.lockDir = away;
            p.facing = away;
            p.airJumps = AIR_JUMPS;
            jump = 'wall';
        } else if (pressed && p.airJumps > 0) {
            p.vy = -DOUBLE_JUMP_VELOCITY;
            p.airJumps--;
            jump = 'double';
        }
        if (jump) {
            p.jumpBuffer = 0; p.coyote = 0; p.wallCoyote = 0;
            p.jumpHeld = true; p.onGround = false; p.wallDir = 0;
        }
    }
    if (p.jumpHeld && !input.jump) {
        if (p.vy < 0) p.vy *= JUMP_CUT;
        p.jumpHeld = false;
    }
    if (p.vy >= 0) p.jumpHeld = false;

    // --- Gravity, wall slide ---
    p.vy = Math.min(p.vy + GRAVITY * DT, MAX_FALL_SPEED);
    if (p.wallDir !== 0 && p.vy > WALL_SLIDE_SPEED) p.vy = WALL_SLIDE_SPEED;

    // --- Move X ---
    p.x += p.vx * DT;
    {
        const y0 = Math.floor(p.y / TILE), y1 = Math.floor((p.y + PLAYER_H - EPS) / TILE);
        if (p.vx > 0) {
            const tx = Math.floor((p.x + PLAYER_W - EPS) / TILE);
            for (let ty = y0; ty <= y1; ty++) if (solid(level, tx, ty)) { p.x = tx * TILE - PLAYER_W; p.vx = 0; break; }
        } else if (p.vx < 0) {
            const tx = Math.floor(p.x / TILE);
            for (let ty = y0; ty <= y1; ty++) if (solid(level, tx, ty)) { p.x = (tx + 1) * TILE; p.vx = 0; break; }
        }
    }

    // --- Move Y ---
    const wasGround = p.onGround;
    p.y += p.vy * DT;
    p.onGround = false;
    {
        const x0 = Math.floor(p.x / TILE), x1 = Math.floor((p.x + PLAYER_W - EPS) / TILE);
        if (p.vy > 0) {
            const ty = Math.floor((p.y + PLAYER_H - EPS) / TILE);
            for (let tx = x0; tx <= x1; tx++) if (solid(level, tx, ty)) { p.y = ty * TILE - PLAYER_H; p.vy = 0; p.onGround = true; break; }
        } else if (p.vy < 0) {
            const ty = Math.floor(p.y / TILE);
            for (let tx = x0; tx <= x1; tx++) if (solid(level, tx, ty)) { p.y = (ty + 1) * TILE; p.vy = 0; break; }
        }
    }
    landed = p.onGround && !wasGround;

    // --- Wall contact: stick when touching a wall in the air (unless pushing away) ---
    const y0 = Math.floor((p.y + 4) / TILE), y1 = Math.floor((p.y + PLAYER_H - 4) / TILE);
    let touchL = false, touchR = false;
    const lx = Math.floor((p.x - 0.5) / TILE), rx = Math.floor((p.x + PLAYER_W + 0.5) / TILE);
    for (let ty = y0; ty <= y1; ty++) {
        if (solid(level, lx, ty)) touchL = true;
        if (solid(level, rx, ty)) touchR = true;
    }
    const pushingAway = (touchL && move > 0) || (touchR && move < 0);
    p.wallDir = !p.onGround && (touchL || touchR) && !pushingAway ? (touchR ? 1 : -1) : 0;
    if (p.onGround || p.wallDir !== 0) p.airJumps = AIR_JUMPS;

    // --- Spikes ---
    {
        const x0 = Math.floor((p.x + 3) / TILE), x1 = Math.floor((p.x + PLAYER_W - 3) / TILE);
        const sy0 = Math.floor((p.y + 3) / TILE), sy1 = Math.floor((p.y + PLAYER_H - 1) / TILE);
        for (let ty = sy0; ty <= sy1 && !spiked; ty++) {
            for (let tx = x0; tx <= x1; tx++) if (tileAt(level, tx, ty) === TILE_SPIKE) { spiked = true; break; }
        }
    }

    return { jump, landed, spiked };
}
