import {
    BOX_SIZE, CAMERA_LEAD_X, CAMERA_LERP, COUNTDOWN_TICKS, COYOTE_TICKS, DT, FALL_DEATH_Y,
    GRAVITY, JUMP_BUFFER_TICKS, JUMP_CUT, JUMP_VELOCITY, MAX_FALL_SPEED, MAX_SPEED, MIN_SPEED,
    PLAYER_H, PLAYER_NAMES, PLAYER_W, START_X, TILE, VIEW_W,
} from './constants';
import { isSolid, Level } from './level';

/**
 * Deterministic, fixed-timestep match simulation.
 *
 * Inputs are plain "is the button held" booleans per tick, which is exactly what a
 * client would send to a server. The server can run stepMatch() authoritatively and
 * broadcast MatchState; clients just render it.
 */

export interface Input { jump: boolean; item: boolean; }
export const NO_INPUT: Input = { jump: false, item: false };

export type ItemKind = 'swap';

/** The physics part of a runner: everything stepBody() needs. */
export interface Body {
    x: number; y: number;      // top-left of hitbox
    vy: number;
    onGround: boolean;
    blocked: boolean;          // pressed against a wall / block side
    coyote: number;
    jumpBuffer: number;
    jumpHeld: boolean;
    prevJump: boolean;
}

export interface PlayerState extends Body {
    alive: boolean;
    finished: boolean;
    item: ItemKind | null;
    prevItem: boolean;
}

export type GameEvent =
    | { type: 'go' }
    | { type: 'jump'; player: number }
    | { type: 'bonk'; player: number }
    | { type: 'pickup'; player: number; box: number }
    | { type: 'swap'; player: number }
    | { type: 'die'; player: number; reason: 'fell' | 'behind' }
    | { type: 'finish'; player: number };

export type Phase = 'countdown' | 'running' | 'over';

export interface MatchState {
    tick: number;
    phase: Phase;
    countdown: number;         // ticks left before GO
    camX: number;
    speed: number;             // current run speed, shared by both players
    players: PlayerState[];
    boxTaken: boolean[];
    winner: number | null;     // player index, -1 for draw, null while running
    endReason: string;
    events: GameEvent[];       // events produced during the last step
}

/** Run speed ramps up with course progress (measured by the camera, so it's shared). */
export function speedAt(level: Level, camX: number): number {
    const t = Math.max(0, Math.min(1, camX / (level.finishX - VIEW_W)));
    return MIN_SPEED + (MAX_SPEED - MIN_SPEED) * t;
}

/** Camera follows the leading x and never scrolls back. */
export function nextCamX(level: Level, camX: number, leaderX: number): number {
    const target = Math.min(leaderX - CAMERA_LEAD_X, level.endX - VIEW_W);
    return target > camX ? camX + (target - camX) * CAMERA_LERP : camX;
}

export function createMatch(level: Level): MatchState {
    const mk = (offset: number): PlayerState => ({
        x: START_X + offset, y: level.spawnY, vy: 0,
        onGround: true, blocked: false, alive: true, finished: false, item: null,
        coyote: 0, jumpBuffer: 0, jumpHeld: false, prevJump: false, prevItem: false,
    });
    return {
        tick: 0,
        phase: 'countdown',
        countdown: COUNTDOWN_TICKS,
        camX: 0,
        speed: speedAt(level, 0),
        players: [mk(0), mk(-60)],
        boxTaken: level.boxes.map(() => false),
        winner: null,
        endReason: '',
        events: [],
    };
}

export function stepMatch(s: MatchState, level: Level, inputs: Input[]): void {
    s.events = [];
    if (s.phase === 'over') return;
    s.tick++;

    if (s.phase === 'countdown') {
        // Track buttons so a key held through the countdown doesn't fire on GO.
        s.players.forEach((p, i) => { p.prevJump = inputs[i].jump; p.prevItem = inputs[i].item; });
        if (--s.countdown <= 0) { s.phase = 'running'; s.events.push({ type: 'go' }); }
        return;
    }

    // 1. Items first, so a swap happens before movement this tick.
    s.players.forEach((p, i) => {
        const input = inputs[i];
        const pressed = input.item && !p.prevItem;
        p.prevItem = input.item;
        if (pressed && p.item && p.alive && !p.finished) useItem(s, i);
    });

    // 2. Movement + collision
    s.speed = speedAt(level, s.camX);
    s.players.forEach((p, i) => {
        if (!p.alive || p.finished) return;
        const r = stepBody(level, p, inputs[i].jump, s.speed);
        if (r.jumped) s.events.push({ type: 'jump', player: i });
        if (r.bonked) s.events.push({ type: 'bonk', player: i });
        collectBoxes(s, level, p, i);
    });

    // 3. Camera
    const racing = s.players.filter(p => p.alive);
    if (racing.length) s.camX = nextCamX(level, s.camX, Math.max(...racing.map(p => p.x)));

    // 4. Deaths and finish
    const finishedNow: number[] = [];
    const diedNow: { i: number; reason: 'fell' | 'behind' }[] = [];
    s.players.forEach((p, i) => {
        if (!p.alive || p.finished) return;
        if (p.y > FALL_DEATH_Y) diedNow.push({ i, reason: 'fell' });
        else if (p.x + PLAYER_W < s.camX) diedNow.push({ i, reason: 'behind' });
        else if (p.x >= level.finishX) finishedNow.push(i);
    });
    for (const d of diedNow) {
        s.players[d.i].alive = false;
        s.events.push({ type: 'die', player: d.i, reason: d.reason });
    }
    for (const i of finishedNow) {
        s.players[i].finished = true;
        s.events.push({ type: 'finish', player: i });
    }

    if (finishedNow.length) {
        // If both cross on the same tick, whoever is further wins.
        const best = finishedNow.reduce((a, b) => (s.players[b].x > s.players[a].x ? b : a));
        endMatch(s, best, `${PLAYER_NAMES[best]} crossed the finish line!`);
    } else if (diedNow.length) {
        const alive = s.players.map((p, i) => (p.alive ? i : -1)).filter(i => i >= 0);
        if (alive.length === 1) {
            const loser = diedNow[0];
            const how = loser.reason === 'fell' ? 'fell into the void' : 'got left behind';
            endMatch(s, alive[0], `${PLAYER_NAMES[loser.i]} ${how}!`);
        } else if (alive.length === 0) {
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
        if (!other.alive || other.finished) return; // keep the item, nothing to swap with
        const keys = ['x', 'y', 'vy', 'onGround', 'blocked', 'coyote', 'jumpHeld'] as const;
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

const EPS = 1e-6;

/**
 * One tick of runner physics against the tile grid. Shared by the match and the
 * level validator, so "the solver can beat it" means "a player can beat it".
 */
export function stepBody(level: Level, p: Body, jump: boolean, speed: number) {
    let jumped = false, bonked = false;

    // --- Jump (edge-triggered with buffer + coyote time) ---
    const pressed = jump && !p.prevJump;
    p.prevJump = jump;
    if (pressed) p.jumpBuffer = JUMP_BUFFER_TICKS;
    else if (p.jumpBuffer > 0) p.jumpBuffer--;

    if (p.onGround) p.coyote = COYOTE_TICKS;
    else if (p.coyote > 0) p.coyote--;

    if (p.jumpBuffer > 0 && p.coyote > 0) {
        p.vy = -JUMP_VELOCITY;
        p.onGround = false;
        p.coyote = 0;
        p.jumpBuffer = 0;
        p.jumpHeld = true;
        jumped = true;
    }
    if (p.jumpHeld && !jump) {
        if (p.vy < 0) p.vy *= JUMP_CUT; // short hop
        p.jumpHeld = false;
    }
    if (p.vy >= 0) p.jumpHeld = false;

    // --- Horizontal: always run right; a block face stops you until you get over it ---
    p.x += speed * DT;
    p.blocked = false;
    {
        const tx = Math.floor((p.x + PLAYER_W - EPS) / TILE);
        const y0 = Math.floor(p.y / TILE), y1 = Math.floor((p.y + PLAYER_H - EPS) / TILE);
        for (let ty = y0; ty <= y1; ty++) {
            if (isSolid(level, tx, ty)) { p.x = tx * TILE - PLAYER_W; p.blocked = true; break; }
        }
    }

    // --- Vertical ---
    p.vy = Math.min(p.vy + GRAVITY * DT, MAX_FALL_SPEED);
    p.y += p.vy * DT;
    p.onGround = false;
    {
        const x0 = Math.floor(p.x / TILE), x1 = Math.floor((p.x + PLAYER_W - EPS) / TILE);
        if (p.vy > 0) {
            const ty = Math.floor((p.y + PLAYER_H - EPS) / TILE);
            for (let tx = x0; tx <= x1; tx++) {
                if (isSolid(level, tx, ty)) { p.y = ty * TILE - PLAYER_H; p.vy = 0; p.onGround = true; break; }
            }
        } else if (p.vy < 0) {
            const ty = Math.floor(p.y / TILE);
            for (let tx = x0; tx <= x1; tx++) {
                if (isSolid(level, tx, ty)) { p.y = (ty + 1) * TILE; p.vy = 0; bonked = true; break; }
            }
        }
    }

    return { jumped, bonked };
}
