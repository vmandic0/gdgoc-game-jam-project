import { DT, PLAYER_H, PLAYER_W, TICK_RATE, TILE } from '../constants';
import type { Level } from '../level/level';
import { baseStats } from '../powerups/stats';
import type { MoveStats } from '../powerups/types';
import { Body, newBody, stepBody } from './body';
import type { MatchState, PlayerState } from './match';
import { centre } from './progress';

/**
 * Thrown attack items (versus): a Boulder rolls along the ground and bounces off walls; a Seeker
 * follows the racing line to the runner it was fired at and homes in. Both stun whoever they hit.
 */
export interface Projectile {
    kind: 'boulder' | 'seeker';
    owner: number;
    ttl: number;
    /** Boulder: rolls with runner physics (same hitbox); the drawn rock sits at its feet */
    body: Body | null;
    dir: -1 | 1;
    bounces: number;
    /** Seeker: centre position, the racing-line node it's at, and who it's after */
    x: number; y: number;
    node: number;
    target: number;
}

/** How long a hit runner can't move. */
export const STUN_TICKS = Math.round(1.2 * TICK_RATE);
const BOULDER_SPEED = 640;
const BOULDER_SIZE = 24;
const BOULDER_BOUNCES = 2;
const BOULDER_TTL = 6 * TICK_RATE;
const SEEKER_SPEED = 1000;
const SEEKER_TTL = 8 * TICK_RATE;
/** The Seeker leaves the racing line and flies straight at its target this close to it (nodes). */
const SEEKER_HOME_NODES = 4;
const SEEKER_HIT = 30;

/** A boulder rolls like a runner that always runs one way and never jumps or runs up walls. */
const BOULDER_STATS: MoveStats = { ...baseStats(), runSpeed: BOULDER_SPEED, airJumps: 0, wallRunFactor: 0, wallStickTicks: 0 };

export function throwBoulder(s: MatchState, owner: number, dir: -1 | 1) {
    const p = s.players[owner];
    const body = newBody(p.x, p.y, 0);
    body.vx = dir * Math.max(BOULDER_SPEED, Math.abs(p.vx));
    body.onGround = p.onGround;
    s.projectiles.push({ kind: 'boulder', owner, ttl: BOULDER_TTL, body, dir, bounces: 0, x: 0, y: 0, node: 0, target: -1 });
}

/** Runner index directly ahead of `i` on the racing line (still racing), or -1. */
export function runnerAhead(s: MatchState, i: number): number {
    const me = s.players[i];
    let best = -1;
    s.players.forEach((p, k) => {
        if (k === i || !p.alive || p.finished || p.progress <= me.progress) return;
        if (best < 0 || p.progress < s.players[best].progress) best = k;
    });
    return best;
}

export function fireSeeker(s: MatchState, owner: number): boolean {
    const target = runnerAhead(s, owner);
    if (target < 0) return false;
    const p = s.players[owner], c = centre(p);
    s.projectiles.push({ kind: 'seeker', owner, ttl: SEEKER_TTL, body: null, dir: p.facing, bounces: 0, x: c.x, y: c.y, node: p.progress, target });
    return true;
}

/** Stun a runner (Spike Shield blocks it). */
export function stun(s: MatchState, i: number, by: number, item: string) {
    const p = s.players[i];
    if (p.effects.some(e => e.id === 'shield')) { s.events.push({ type: 'blocked', player: i, item }); return; }
    p.effects = p.effects.filter(e => e.id !== 'stunned');
    p.effects.push({ id: 'stunned', ticks: STUN_TICKS });
    p.vx *= 0.2;
    p.vy = Math.min(p.vy, -260);
    p.onGround = false; p.slope = 0; p.wallDir = 0;
    s.events.push({ type: 'hit', player: i, by, item });
}

const touching = (p: PlayerState, x0: number, y0: number, x1: number, y1: number) =>
    p.x < x1 && p.x + PLAYER_W > x0 && p.y < y1 && p.y + PLAYER_H > y0;

export function updateProjectiles(s: MatchState, level: Level) {
    const racing = (k: number) => s.players[k].alive && !s.players[k].finished;
    s.projectiles = s.projectiles.filter(pr => {
        if (--pr.ttl <= 0) return false;
        if (pr.kind === 'boulder') {
            const b = pr.body!;
            const input = { left: pr.dir < 0, right: pr.dir > 0, jump: false, item: false, down: false };
            stepBody(level, b, input, BOULDER_STATS);
            if (b.vx === 0 && b.wallDir === 0 && b.onGround) {
                // Hit a wall: roll back the other way, a couple of times at most.
                if (++pr.bounces > BOULDER_BOUNCES) return false;
                pr.dir = -pr.dir as -1 | 1;
                b.vx = pr.dir * BOULDER_SPEED;
            } else if (b.wallDir !== 0 && !b.onGround) {
                if (++pr.bounces > BOULDER_BOUNCES) return false;
                pr.dir = -b.wallDir as -1 | 1;
                b.wallDir = 0;
                b.vx = pr.dir * BOULDER_SPEED;
            }
            if (b.y > level.rows * TILE) return false;
            const x0 = b.x + (PLAYER_W - BOULDER_SIZE) / 2, y0 = b.y + PLAYER_H - BOULDER_SIZE;
            // The thrower is safe until it has bounced back at them.
            const hit = s.players.findIndex((p, k) => racing(k) && (k !== pr.owner || pr.bounces > 0)
                && touching(p, x0, y0, x0 + BOULDER_SIZE, y0 + BOULDER_SIZE));
            if (hit < 0) return true;
            stun(s, hit, pr.owner, 'boulder');
            return false;
        }
        // Seeker: retarget if its runner is gone, follow the line, then home in.
        if (!racing(pr.target)) {
            pr.target = s.players.findIndex((p, k) => k !== pr.owner && racing(k) && p.progress > pr.node);
            if (pr.target < 0) return false;
        }
        const t = s.players[pr.target], tc = centre(t);
        let d = SEEKER_SPEED * DT;
        while (d > 0 && pr.node < t.progress - SEEKER_HOME_NODES && pr.node + 1 < level.nodes.length) {
            const n = level.nodes[pr.node + 1], dist = Math.hypot(n.x - pr.x, n.y - pr.y);
            if (dist <= d) { pr.x = n.x; pr.y = n.y; pr.node++; d -= dist; }
            else { pr.x += (n.x - pr.x) * d / dist; pr.y += (n.y - pr.y) * d / dist; d = 0; }
        }
        if (d > 0) {
            const dist = Math.hypot(tc.x - pr.x, tc.y - pr.y);
            const k = Math.min(1, d / Math.max(1, dist));
            pr.x += (tc.x - pr.x) * k; pr.y += (tc.y - pr.y) * k;
        }
        pr.dir = tc.x >= pr.x ? 1 : -1;
        if (Math.hypot(tc.x - pr.x, tc.y - pr.y) > SEEKER_HIT) return true;
        stun(s, pr.target, pr.owner, 'seeker');
        return false;
    });
}

/** Where to draw a projectile (centre). */
export function projectilePos(pr: Projectile) {
    if (pr.kind === 'seeker' || !pr.body) return { x: pr.x, y: pr.y };
    return { x: pr.body.x + PLAYER_W / 2, y: pr.body.y + PLAYER_H - BOULDER_SIZE / 2 };
}
