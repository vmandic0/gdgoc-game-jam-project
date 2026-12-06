import { PLAYER_H, PLAYER_W, TILE } from '../constants';
import { Level, tileAt } from '../level/level';
import { isSolidTile, slopeRise } from '../level/tiles';
import { centre, lineOfSight } from '../sim/progress';
import type { ActivationContext } from './types';

/** A body at this top-left position is clear of the ground. */
function fits(level: Level, x: number, y: number) {
    for (let ty = Math.floor(y / TILE); ty <= Math.floor((y + PLAYER_H - 1) / TILE); ty++) {
        for (let tx = Math.floor(x / TILE); tx <= Math.floor((x + PLAYER_W - 1) / TILE); tx++) {
            const t = tileAt(level, tx, ty);
            if (isSolidTile(t) || slopeRise(t)) return false;
        }
    }
    return true;
}

/** Top-left position closest to centre (cx, cy) where a runner fits. */
function freeSpot(level: Level, cx: number, cy: number) {
    for (let d = 0; d <= 3 * TILE; d += 4) {
        for (const [dx, dy] of [[0, -d], [0, d], [-d, 0], [d, 0]]) {
            const x = cx - PLAYER_W / 2 + dx, y = cy - PLAYER_H / 2 + dy;
            if (fits(level, x, y)) return { x, y };
        }
    }
    return null;
}

function progressAt(level: Level, c: { x: number; y: number }, from: number, to: number) {
    let best = from, bestD = Infinity;
    for (let i = Math.min(from, to); i <= Math.max(from, to); i++) {
        const n = level.nodes[i], d = (n.x - c.x) ** 2 + (n.y - c.y) ** 2;
        if (d < bestD && lineOfSight(level, c.x, c.y, n.x, n.y)) { bestD = d; best = i; }
    }
    return best;
}

/** Latch onto the nearest visible runner and pull both of you to the point half way between. */
export function fireHook({ state, level, player }: ActivationContext): boolean {
    const me = state.players[player];
    const a = centre(me);
    let other = -1, bestD = Infinity;
    state.players.forEach((p, i) => {
        if (i === player || !p.alive || p.finished) return;
        const c = centre(p), d = Math.hypot(c.x - a.x, c.y - a.y);
        if (d < bestD && lineOfSight(level, a.x, a.y, c.x, c.y)) { bestD = d; other = i; }
    });
    if (other < 0) return false; // nobody in sight: keep the item
    const you = state.players[other];
    const b = centre(you);
    const m = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
    const spot = freeSpot(level, m.x, m.y);
    if (!spot) return false;
    const progress = progressAt(level, m, me.progress, you.progress);
    for (const p of [me, you]) {
        Object.assign(p, { ...spot, vx: 0, vy: 0, onGround: false, slope: 0, wallDir: 0, wallStick: 0, wallId: 0, lockTicks: 0, progress });
    }
    state.events.push({ type: 'hook', player, other, a, b, m });
    return true;
}
