import {
    BOX_RESPAWN_TICKS, BOX_SIZE, CAMERA_FALL_LOOK_ROWS, CAMERA_FALL_MIN_DROP, CAMERA_KEEP_MARGIN, CAMERA_LERP,
    CAMERA_LOOKAHEAD_NODES, CAMERA_LOOKAHEAD_WEIGHT, CAMERA_ROWS_BELOW, COUNTDOWN_TICKS,
    OFFSCREEN_MARGIN, PLAYER_H, PLAYER_W, RESPAWN_INVULN_TICKS, TILE, VIEW_H, VIEW_W,
} from '../constants';
import { Level, Point, tileAt } from '../level/level';
import { TILE_AIR } from '../level/tiles';
import { powerUp, rollPowerUp } from '../powerups/catalog';
import { ActiveEffect, statsFor } from '../powerups/stats';
import { hash32 } from '../rng';
import { Body, newBody, stepBody } from './body';
import type { DeathReason, GameEvent } from './events';
import type { Input } from './input';
import { centre, updateProgress } from './progress';
import type { Rules } from './rules';

export interface PlayerInfo { name: string; character: string; }

export interface PlayerState extends Body {
    name: string;
    character: string;
    alive: boolean;
    finished: boolean;
    /** tick of the race (after the countdown) when this runner finished, or -1 */
    finishTick: number;
    item: string | null;
    prevItem: boolean;
    progress: number;
    effects: ActiveEffect[];
    /** last place this runner stood safely (respawn point in time trial) */
    safeX: number; safeY: number; safeProgress: number;
    invuln: number;
    deaths: number;
}

export type Phase = 'countdown' | 'running' | 'over';

export interface MatchState {
    seed: number;
    tick: number;
    phase: Phase;
    countdown: number;
    /** ticks since GO */
    raceTicks: number;
    camX: number; camY: number;  // camera centre
    leader: number;
    players: PlayerState[];
    /** per box: ticks until it's back (0 = available) */
    boxCooldown: number[];
    winner: number | null;       // player index, -1 for no winner, null while running
    endReason: string;
    rules: Rules;
    events: GameEvent[];
}

export function createMatch(level: Level, players: PlayerInfo[], rules: Rules, seed: number): MatchState {
    if (players.length > level.spawns.length) throw new Error('more players than spawn points');
    const ps: PlayerState[] = players.map((info, i) => {
        const s = level.spawns[i];
        return {
            ...newBody(s.x, s.y, statsFor([]).airJumps), ...info,
            alive: true, finished: false, finishTick: -1, item: null, prevItem: false,
            progress: 0, effects: [], safeX: s.x, safeY: s.y, safeProgress: 0, invuln: 0, deaths: 0,
        };
    });
    const c = centre(ps[0]);
    return {
        seed, tick: 0, phase: 'countdown', countdown: COUNTDOWN_TICKS, raceTicks: 0,
        camX: clampToBorder(level, ps[0], c.x), camY: cameraY(ps[0], CAMERA_ROWS_BELOW), leader: 0, players: ps, boxCooldown: itemBoxes(level, ps.length).map(() => 0),
        winner: null, endReason: '', rules, events: [],
    };
}

/** Advance the match by one tick. `inputs[i]` is player i's input for this tick. */
export function stepMatch(s: MatchState, level: Level, inputs: readonly Input[]): void {
    s.events = [];
    if (s.phase === 'over') return;
    s.tick++;

    if (s.phase === 'countdown') {
        s.players.forEach((p, i) => { p.prevJump = inputs[i].jump; p.prevItem = inputs[i].item; });
        if (--s.countdown <= 0) { s.phase = 'running'; s.events.push({ type: 'go' }); }
        return;
    }
    s.raceTicks++;
    s.boxCooldown.forEach((t, i) => { if (t > 0) s.boxCooldown[i] = t - 1; });

    // 1. Items and effect timers
    s.players.forEach((p, i) => {
        const pressed = inputs[i].item && !p.prevItem;
        p.prevItem = inputs[i].item;
        p.effects = p.effects.filter(e => --e.ticks > 0);
        if (p.invuln > 0) p.invuln--;
        if (pressed && p.item && p.alive && !p.finished) useItem(s, i);
    });

    // 2. Movement
    const deaths: { i: number; reason: DeathReason }[] = [];
    s.players.forEach((p, i) => {
        if (!p.alive || p.finished) return;
        const r = stepBody(level, p, inputs[i], statsFor(p.effects));
        if (r.jump) s.events.push({ type: 'jump', player: i, kind: r.jump });
        if (r.landed) s.events.push({ type: 'land', player: i });
        updateProgress(level, p);
        if (r.spiked && p.invuln === 0) deaths.push({ i, reason: 'spikes' });
        else if (p.onGround && !r.onSpikes) { p.safeX = p.x; p.safeY = p.y; p.safeProgress = p.progress; }
        collectBoxes(s, level, p, i);
    });

    // 3. Camera follows whoever is furthest along the racing line
    updateCamera(s, level);

    // 4. Off-screen deaths and finish
    const finishedNow: number[] = [];
    s.players.forEach((p, i) => {
        if (!p.alive || p.finished || deaths.some(d => d.i === i)) return;
        const c = centre(p);
        if (s.rules.offscreenElimination && (
            Math.abs(c.x - s.camX) > VIEW_W / 2 + OFFSCREEN_MARGIN ||
            Math.abs(c.y - s.camY) > VIEW_H / 2 + OFFSCREEN_MARGIN)) {
            deaths.push({ i, reason: 'behind' });
            return;
        }
        const f = level.finish;
        if (c.x >= f.x && c.x <= f.x + f.w && c.y >= f.y && c.y <= f.y + f.h) finishedNow.push(i);
    });
    for (const d of deaths) kill(s, d.i, d.reason);
    for (const i of finishedNow) {
        const p = s.players[i];
        p.finished = true;
        p.finishTick = s.raceTicks;
        s.events.push({ type: 'finish', player: i });
    }
    checkEnd(s, finishedNow, deaths);
}

/** Camera centre height that leaves `rows` tiles visible under the runner's feet. */
const cameraY = (p: { y: number }, rows: number) => p.y + PLAYER_H + rows * TILE - VIEW_H / 2;

/** Near the start, the border is the left edge of the screen. */
function clampToBorder(level: Level, p: { x: number; y: number }, camX: number) {
    const b = level.border;
    const nearStart = b && p.x >= b.x && p.y + PLAYER_H <= b.floor + 2 * TILE;
    return nearStart ? Math.max(camX, b.x + VIEW_W / 2) : camX;
}

function updateCamera(s: MatchState, level: Level) {
    const racing = s.players.map((p, i) => ({ p, i })).filter(e => e.p.alive);
    if (!racing.length) return;
    let lead = s.players[s.leader].alive ? s.leader : racing[0].i;
    for (const e of racing) if (e.p.progress > s.players[lead].progress) lead = e.i;
    s.leader = lead;
    const L = s.players[lead];
    const c = centre(L);
    const ahead = level.nodes[Math.min(level.nodes.length - 1, L.progress + CAMERA_LOOKAHEAD_NODES)];
    const tx = clampToBorder(level, L, c.x + (ahead.x - c.x) * CAMERA_LOOKAHEAD_WEIGHT);
    const falling = !L.onGround && L.y - L.safeY > CAMERA_FALL_MIN_DROP;
    let ty = cameraY(L, CAMERA_ROWS_BELOW + (falling ? CAMERA_FALL_LOOK_ROWS : 0));
    if (s.rules.offscreenElimination) {
        // Move down to keep lower runners in view, but never so far that the leader leaves the top.
        const feet = racing.filter(e => !e.p.finished && Math.abs(centre(e.p).x - s.camX) <= VIEW_W / 2)
            .map(e => e.p.y + PLAYER_H);
        const include = Math.max(...feet) + CAMERA_KEEP_MARGIN - VIEW_H / 2;
        const limit = L.y - CAMERA_KEEP_MARGIN + VIEW_H / 2;
        ty = Math.max(ty, Math.min(include, limit));
    }
    s.camX += (tx - s.camX) * CAMERA_LERP;
    s.camY += (ty - s.camY) * CAMERA_LERP;
}

function kill(s: MatchState, i: number, reason: DeathReason) {
    const p = s.players[i];
    p.deaths++;
    s.events.push({ type: 'die', player: i, reason });
    if (s.rules.respawnOnDeath) {
        Object.assign(p, newBody(p.safeX, p.safeY, statsFor(p.effects).airJumps), {
            facing: p.facing, progress: p.safeProgress, invuln: RESPAWN_INVULN_TICKS,
        });
        s.events.push({ type: 'respawn', player: i });
    } else {
        p.alive = false;
    }
}

function checkEnd(s: MatchState, finishedNow: number[], deaths: { i: number; reason: DeathReason }[]) {
    const name = (i: number) => s.players[i].name;
    if (finishedNow.length) {
        const w = finishedNow[0];
        endMatch(s, w, s.players.length === 1 ? `Finished in ${formatTime(s.raceTicks)}` : `${name(w)} reached the finish!`);
        return;
    }
    if (!deaths.length) return;
    const left = s.players.map((p, i) => (p.alive ? i : -1)).filter(i => i >= 0);
    const d = deaths[deaths.length - 1];
    const how = d.reason === 'spikes' ? 'hit the spikes' : 'got left behind';
    if (left.length === 0) endMatch(s, -1, s.players.length === 1 ? `You ${how}!` : 'Nobody made it!');
    else if (left.length === 1 && s.rules.endWhenOneLeft) endMatch(s, left[0], `${name(d.i)} ${how}! ${name(left[0])} wins!`);
}

function endMatch(s: MatchState, winner: number, reason: string) {
    s.phase = 'over';
    s.winner = winner;
    s.endReason = reason;
}

function useItem(s: MatchState, i: number) {
    const p = s.players[i];
    const def = powerUp(p.item!);
    if (!def) { p.item = null; return; }
    if (def.activate && !def.activate({ state: s, player: i })) return;
    if (def.durationTicks) {
        p.effects = p.effects.filter(e => e.id !== def.id);
        p.effects.push({ id: def.id, ticks: def.durationTicks });
    }
    s.events.push({ type: 'use', player: i, item: def.id });
    p.item = null;
}

const BOX_STACK_GAP = 40;
const boxCache = new WeakMap<Level, Map<number, Point[]>>();

/**
 * Item boxes for a match: every box spot in the level holds one box per runner, stacked
 * upwards (so each runner can grab one), or side by side where there's no headroom.
 */
export function itemBoxes(level: Level, players: number): Point[] {
    let byCount = boxCache.get(level);
    if (!byCount) boxCache.set(level, byCount = new Map());
    const cached = byCount.get(players);
    if (cached) return cached;
    const free = (x: number, y: number) => {
        for (let ty = Math.floor(y / TILE); ty <= Math.floor((y + BOX_SIZE - 1) / TILE); ty++) {
            for (let tx = Math.floor(x / TILE); tx <= Math.floor((x + BOX_SIZE - 1) / TILE); tx++) {
                if (tileAt(level, tx, ty) !== TILE_AIR) return false;
            }
        }
        return true;
    };
    const out: Point[] = [];
    for (const spot of level.boxes) {
        const stack: Point[] = [spot];
        for (let k = 1; stack.length < players && k < players; k++) {
            const y = spot.y - k * BOX_STACK_GAP;
            if (!free(spot.x, y)) break;
            stack.push({ x: spot.x, y });
        }
        for (let k = 1; stack.length < players && k <= 2 * players; k++) {
            const x = spot.x + (k % 2 ? 1 : -1) * Math.ceil(k / 2) * BOX_STACK_GAP;
            if (free(x, spot.y)) stack.push({ x, y: spot.y });
        }
        out.push(...stack);
    }
    byCount.set(players, out);
    return out;
}

function collectBoxes(s: MatchState, level: Level, p: PlayerState, i: number) {
    if (p.item) return;
    const boxes = itemBoxes(level, s.players.length);
    for (let bi = 0; bi < boxes.length; bi++) {
        const b = boxes[bi];
        if (s.boxCooldown[bi] > 0) continue;
        if (p.x < b.x + BOX_SIZE && p.x + PLAYER_W > b.x && p.y < b.y + BOX_SIZE && p.y + PLAYER_H > b.y) {
            s.boxCooldown[bi] = BOX_RESPAWN_TICKS;
            p.item = rollPowerUp(hash32(s.seed, s.tick, i, bi), s.players.length > 1);
            s.events.push({ type: 'pickup', player: i, box: bi, item: p.item });
            return;
        }
    }
}

export function formatTime(ticks: number): string {
    const ms = Math.round(ticks * 1000 / 60);
    const m = Math.floor(ms / 60000), sec = Math.floor(ms / 1000) % 60, cs = Math.floor(ms / 10) % 100;
    return `${m}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}
