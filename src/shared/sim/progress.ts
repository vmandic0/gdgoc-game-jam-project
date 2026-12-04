import { PLAYER_H, PLAYER_W, TILE } from '../constants';
import { Level, tileAt } from '../level/level';
import { TILE_SOLID } from '../level/tiles';

export const centre = (p: { x: number; y: number }) => ({ x: p.x + PLAYER_W / 2, y: p.y + PLAYER_H / 2 });

/**
 * Snap progress to the nearest racing-line node close to the previous one, within 6 tiles,
 * that the runner can actually see (no ground in between). This keeps progress from jumping
 * through walls into a neighbouring corridor.
 */
export function updateProgress(level: Level, p: { x: number; y: number; progress: number }) {
    const c = centre(p);
    const n = level.nodes;
    let best = p.progress, bestD = (6 * TILE) ** 2;
    for (let i = Math.max(0, p.progress - 20); i < Math.min(n.length, p.progress + 40); i++) {
        const d = (n[i].x - c.x) ** 2 + (n[i].y - c.y) ** 2;
        if (d < bestD && lineOfSight(level, c.x, c.y, n[i].x, n[i].y)) { bestD = d; best = i; }
    }
    p.progress = best;
}

export function lineOfSight(level: Level, x0: number, y0: number, x1: number, y1: number) {
    const steps = Math.ceil(Math.hypot(x1 - x0, y1 - y0) / (TILE / 3));
    for (let k = 1; k < steps; k++) {
        const x = x0 + (x1 - x0) * k / steps, y = y0 + (y1 - y0) * k / steps;
        if (tileAt(level, Math.floor(x / TILE), Math.floor(y / TILE)) === TILE_SOLID) return false;
    }
    return true;
}
