import { PLAYER_H, TILE } from '../constants';
import { Level, tileAt } from './level';
import { TILE_AIR, TILE_BRICK } from './tiles';

/** Rows between one start platform and the next: room for a runner to stand under the next one. */
const SPACING = 3;
/** Platform tiles either side of the spawn column. */
const HALF = 1;

/**
 * Everyone starts at the same x, one above the other: the first runner on the floor, each of
 * the others on their own small platform. Returns a copy of the level for `players` runners.
 * Where a map has no headroom for a platform (it needs SPACING * (players - 1) + 2 open rows
 * above the first spawn), that runner starts on the floor instead.
 */
export function withStartPlatforms(level: Level, players: number): Level {
    if (players < 2) return level;
    const base = level.spawns[0];
    const col = Math.floor(base.x / TILE), floor = Math.round((base.y + PLAYER_H) / TILE);
    const tiles = level.tiles.slice();
    const spawns = level.spawns.map(() => base);
    for (let i = 1; i < players; i++) {
        const row = floor - i * SPACING;
        if (!open(level, col, row - 2, row)) break;
        for (let c = col - HALF; c <= col + HALF; c++) tiles[row * level.cols + c] = TILE_BRICK;
        spawns[i] = { x: base.x, y: row * TILE - PLAYER_H };
    }
    return { ...level, tiles, spawns };
}

function open(level: Level, col: number, top: number, bottom: number) {
    for (let r = top; r <= bottom; r++) {
        for (let c = col - HALF; c <= col + HALF; c++) if (tileAt(level, c, r) !== TILE_AIR) return false;
    }
    return true;
}
