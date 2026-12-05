import { createRng, Rng } from '../rng';
import { TILE_AIR, TILE_BRICK, TILE_ITEM, TILE_PIPE, TILE_SOLID } from './tiles';

/**
 * Sprinkles power-up platforms and pipes over flat, roomy stretches of a generated course.
 * Platforms hang 3 tiles above the floor (walk under, hit from below, or jump on top);
 * pipes are 2x2 obstacles to jump over. Pure function of the seed.
 */
const MAX_PLATFORM = 5;
/** Share of a platform that is power-up blocks: between 1/5 and 3/5. */
const MIN_SHARE = 0.2, MAX_SHARE = 0.6;
const PLATFORM_ABOVE = 4;
const PLATFORM_CHANCE = 0.6, PIPE_CHANCE = 0.35;
const SPACING = 7;

export function decorate(
    tiles: Uint8Array, w: number, h: number, seed: number, keepClear: (c: number, r: number) => boolean,
): [number, number][] {
    const rng = createRng(seed * 131 + 17);
    const items: [number, number][] = [];
    const at = (c: number, r: number) => (c < 0 || r < 0 || c >= w || r >= h ? TILE_SOLID : tiles[r * w + c]);
    /** columns c0..c1 have solid ground at `floor` and `air` empty rows above it */
    const flat = (c0: number, c1: number, floor: number, air: number) => {
        for (let c = c0; c <= c1; c++) {
            if (at(c, floor) !== TILE_SOLID || keepClear(c, floor - 1)) return false;
            for (let k = 1; k <= air; k++) if (at(c, floor - k) !== TILE_AIR) return false;
        }
        return true;
    };
    for (let floor = 8; floor < h; floor++) {
        for (let c = 2; c < w - 8; c++) {
            if (at(c, floor) !== TILE_SOLID || at(c, floor - 1) !== TILE_AIR) continue;
            if (rng.chance(PIPE_CHANCE) && flat(c - 3, c + 4, floor, 6)) {
                for (let dc = 0; dc < 2; dc++) for (let k = 1; k <= 2; k++) tiles[(floor - k) * w + c + dc] = TILE_PIPE;
                c += 2 + SPACING;
                continue;
            }
            if (!rng.chance(PLATFORM_CHANCE)) continue;
            const len = rng.int(2, MAX_PLATFORM);
            if (!flat(c - 1, c + len, floor, PLATFORM_ABOVE + 1)) continue;
            const row = floor - PLATFORM_ABOVE;
            const cells = platformCells(len, rng);
            cells.forEach((isItem, k) => {
                tiles[row * w + c + k] = isItem ? TILE_ITEM : TILE_BRICK;
                if (isItem) items.push([c + k, row]);
            });
            c += len + SPACING;
        }
    }
    return items;
}

/** Which blocks of a platform give power-ups: proportional to its length, at least one. */
function platformCells(len: number, rng: Rng): boolean[] {
    const most = Math.max(1, Math.floor(len * MAX_SHARE));
    const least = Math.max(1, Math.round(len * MIN_SHARE));
    const count = rng.int(least, Math.max(least, most));
    const cells = Array.from({ length: len }, (_, k) => k < count);
    for (let k = len - 1; k > 0; k--) {
        const j = rng.int(0, k);
        [cells[k], cells[j]] = [cells[j], cells[k]];
    }
    return cells;
}
