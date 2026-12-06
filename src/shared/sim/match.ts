import {
    BANANA_LIFE_TICKS, BANANA_SIZE, BOX_RESPAWN_TICKS, CAMERA_FALL_LOOK_ROWS, CAMERA_FALL_MIN_DROP, CAMERA_KEEP_MARGIN, CAMERA_LERP,
    CAMERA_LOOKAHEAD_NODES, CAMERA_LOOKAHEAD_WEIGHT, CAMERA_ROWS_BELOW, COUNTDOWN_TICKS,
    DT, FINISH_TIMEOUT_TICKS, GRAVITY, MAX_FALL_SPEED, OFFSCREEN_MARGIN, PLAYER_H, PLAYER_W, RESPAWN_INVULN_TICKS, TILE,
    VIEW_H, VIEW_W, ZONE_GRACE_TICKS,
} from '../constants';
import { Level, tileAt } from '../level/level';
import { isSolidTile, slopeRise, TILE_SPIKE } from '../level/tiles';
import { powerUp, rollPowerUp } from '../powerups/catalog';
import { ActiveEffect, statsFor } from '../powerups/stats';
import { hash32 } from '../rng';
import { Body, newBody } from './body';
import type { DeathReason, GameEvent } from './events';
import type { Input } from './input';
import { centre, updateProgress } from './progress';
import { Projectile, updateProjectiles } from './projectiles';
import { stepRunner } from './runner';
import type { Rules } from './rules';

export interface PlayerInfo { name: string; character: string; /** bought look, see shared/skins */ skin?: string; }

export interface PlayerState extends Body {
    name: string;
    character: string;
    skin?: string;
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
    /** race tick this runner was eliminated, or -1 */
    outTick: number;
}

/** A thrown banana peel (top-left of its box). */
export interface Banana { x: number; y: number; vx: number; vy: number; owner: number; ttl: number; resting: boolean; }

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
    /** per power-up block: ticks until it's ready again (0 = ready) */
    boxCooldown: number[];
    bananas: Banana[];
    /** thrown attack items in flight (versus) */
    projectiles: Projectile[];
    /** ticks during which the zone eliminates nobody (while it moves on from a finisher) */
    zoneGrace: number;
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
            progress: 0, effects: [], safeX: s.x, safeY: s.y, safeProgress: 0, invuln: 0, deaths: 0, outTick: -1,
        };
    });
    const c = centre(ps[0]);
    return {
        seed, tick: 0, phase: 'countdown', countdown: COUNTDOWN_TICKS, raceTicks: 0,
        camX: clampToBorder(level, ps[0], c.x), camY: cameraY(ps[0], CAMERA_ROWS_BELOW), leader: 0, players: ps, boxCooldown: level.boxes.map(() => 0),
        bananas: [], projectiles: [], zoneGrace: 0,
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
        if (pressed && p.item && p.alive && !p.finished) useItem(s, level, i, inputs[i]);
    });

    // 2. Movement
    const deaths: { i: number; reason: DeathReason }[] = [];
    s.players.forEach((p, i) => {
        if (!p.alive || p.finished) return;
        const r = stepRunner(level, p, inputs[i], p.effects);
        if (r.jump) s.events.push({ type: 'jump', player: i, kind: r.jump });
        if (r.landed) s.events.push({ type: 'land', player: i });
        updateProgress(level, p);
        if (r.spiked && p.invuln === 0) deaths.push({ i, reason: 'spikes' });
        else if (p.onGround && !r.onSpikes) { p.safeX = p.x; p.safeY = p.y; p.safeProgress = p.progress; }
        if (r.hitBlock) hitBlock(s, level, i, r.hitBlock);
    });
    updateBananas(s, level);
    updateProjectiles(s, level);

    // 3. The elimination zone follows whoever is still racing and furthest along the racing line
    if (s.zoneGrace > 0) s.zoneGrace--;
    updateCamera(s, level);

    // 4. Off-screen deaths and finish
    const finishedNow: number[] = [];
    s.players.forEach((p, i) => {
        if (!p.alive || p.finished || deaths.some(d => d.i === i)) return;
        const c = centre(p);
        if (s.rules.offscreenElimination && s.zoneGrace === 0 && (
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
        if (i === s.leader) s.zoneGrace = ZONE_GRACE_TICKS;
        s.events.push({ type: 'finish', player: i });
    }
    checkEnd(s);
}

/** Final order: finishers by time, then runners still going, then the eliminated (last out ranks higher). */
export function standings(players: readonly Pick<PlayerState, 'finishTick' | 'alive' | 'progress' | 'outTick'>[]): number[] {
    const group = (i: number) => (players[i].finishTick >= 0 ? 0 : players[i].alive ? 1 : 2);
    return players.map((_, i) => i).sort((a, b) => {
        const A = players[a], B = players[b];
        if (group(a) !== group(b)) return group(a) - group(b);
        if (group(a) === 0) return A.finishTick - B.finishTick;
        return group(a) === 1 ? B.progress - A.progress : B.outTick - A.outTick;
    });
}

/** Removes a runner from the race (e.g. they disconnected). */
export function retire(s: MatchState, i: number) {
    const p = s.players[i];
    if (!p.alive || p.finished) return;
    p.alive = false;
    p.outTick = s.raceTicks;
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
    const racing = s.players.map((p, i) => ({ p, i })).filter(e => e.p.alive && !e.p.finished);
    if (!racing.length) return;
    let lead = racing.some(e => e.i === s.leader) ? s.leader : racing[0].i;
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
        const feet = racing.filter(e => Math.abs(centre(e.p).x - s.camX) <= VIEW_W / 2)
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
        p.outTick = s.raceTicks;
    }
}

/**
 * Solo: ends on finishing (or dying, when there's no respawn). Versus: ends early if only one
 * runner survives before anyone finished; otherwise the rest keep racing for 2nd, 3rd, 4th.
 */
function checkEnd(s: MatchState) {
    const alive = s.players.filter(p => p.alive);
    const racing = alive.filter(p => !p.finished);
    const finishers = s.players.filter(p => p.finished);
    const solo = s.players.length === 1;
    const lastStanding = s.rules.endWhenOneLeft && !finishers.length && alive.length === 1;
    const timedOut = finishers.length > 0 && s.raceTicks - Math.min(...finishers.map(p => p.finishTick)) >= FINISH_TIMEOUT_TICKS;
    if (racing.length && !lastStanding && !timedOut) return;

    const first = standings(s.players)[0];
    const winner = s.players[first].alive || finishers.length ? first : -1;
    const w = s.players[first];
    const deaths = s.events.filter((e): e is Extract<GameEvent, { type: 'die' }> => e.type === 'die');
    const how = deaths[deaths.length - 1]?.reason === 'spikes' ? 'hit the spikes' : 'got left behind';
    let reason: string;
    if (solo) reason = finishers.length ? `Finished in ${formatTime(w.finishTick)}` : `You ${how}!`;
    else if (winner < 0) reason = 'Nobody made it!';
    else if (finishers.length) reason = `${w.name} reached the finish first!`;
    else reason = `${w.name} is the last one standing!`;
    endMatch(s, winner, reason);
}

function endMatch(s: MatchState, winner: number, reason: string) {
    s.phase = 'over';
    s.winner = winner;
    s.endReason = reason;
}

function useItem(s: MatchState, level: Level, i: number, input: Input) {
    const p = s.players[i];
    const def = powerUp(p.item!);
    if (!def) { p.item = null; return; }
    if (def.activate && !def.activate({ state: s, level, player: i, input })) return;
    if (def.durationTicks) {
        p.effects = p.effects.filter(e => e.id !== def.id);
        p.effects.push({ id: def.id, ticks: def.durationTicks });
    }
    s.events.push({ type: 'use', player: i, item: def.id });
    p.item = null;
}

/** Head-butting a ready power-up block gives an item (if your hands are free). */
function hitBlock(s: MatchState, level: Level, i: number, at: { tx: number; ty: number }) {
    const p = s.players[i];
    const box = level.boxes.findIndex(b => b.tx === at.tx && b.ty === at.ty);
    if (box < 0 || p.item || s.boxCooldown[box] > 0) return;
    s.boxCooldown[box] = BOX_RESPAWN_TICKS;
    p.item = rollPowerUp(hash32(s.seed, s.tick, i, box), s.players.length > 1);
    s.events.push({ type: 'pickup', player: i, box, item: p.item });
}

/** Peels fly in an arc, stay where they land and trip the first other runner to touch them. */
function updateBananas(s: MatchState, level: Level) {
    const blocked = (x: number, y: number) => {
        for (let ty = Math.floor(y / TILE); ty <= Math.floor((y + BANANA_SIZE - 1) / TILE); ty++) {
            for (let tx = Math.floor(x / TILE); tx <= Math.floor((x + BANANA_SIZE - 1) / TILE); tx++) {
                const t = tileAt(level, tx, ty);
                if (isSolidTile(t) || slopeRise(t) || t === TILE_SPIKE) return true;
            }
        }
        return false;
    };
    s.bananas = s.bananas.filter(b => {
        if (--b.ttl <= 0 || b.y > level.rows * TILE) return false;
        if (!b.resting) {
            b.vy = Math.min(b.vy + GRAVITY * DT, MAX_FALL_SPEED);
            if (blocked(b.x + b.vx * DT, b.y)) b.vx = 0;
            else b.x += b.vx * DT;
            if (!blocked(b.x, b.y + b.vy * DT)) b.y += b.vy * DT;
            else if (b.vy > 0) { b.resting = true; b.vx = 0; b.vy = 0; }
            else b.vy = 0;
        }
        const i = s.players.findIndex((p, k) => k !== b.owner && p.alive && !p.finished
            && p.x < b.x + BANANA_SIZE && p.x + PLAYER_W > b.x && p.y < b.y + BANANA_SIZE && p.y + PLAYER_H > b.y);
        if (i < 0) return true;
        const p = s.players[i];
        p.vx *= 0.35;
        p.effects = p.effects.filter(e => e.id !== 'slip');
        p.effects.push({ id: 'slip', ticks: powerUp('slip')!.durationTicks! });
        s.events.push({ type: 'slip', player: i });
        return false;
    });
}

export const newBanana = (p: { x: number; y: number; vx: number }, dir: -1 | 1, owner: number): Banana => ({
    x: p.x + PLAYER_W / 2 - BANANA_SIZE / 2, y: p.y + 6,
    // Keeps ahead of you even at full speed.
    vx: dir * (420 + Math.max(0, p.vx * dir)), vy: -320, owner, ttl: BANANA_LIFE_TICKS, resting: false,
});

export function formatTime(ticks: number): string {
    const ms = Math.round(ticks * 1000 / 60);
    const m = Math.floor(ms / 60000), sec = Math.floor(ms / 1000) % 60, cs = Math.floor(ms / 10) % 100;
    return `${m}:${String(sec).padStart(2, '0')}.${String(cs).padStart(2, '0')}`;
}
