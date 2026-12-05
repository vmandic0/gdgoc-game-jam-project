import { TILE_AIR, TILE_SOLID } from './tiles';

export interface Point { x: number; y: number; }
/** A text placed in the world; `localText` replaces it in local multiplayer. */
export interface Sign extends Point { text: string; localText?: string; }
export interface PxRect { x: number; y: number; w: number; h: number; }

/**
 * A playable level. Pure data: built by the random generator, from a hand-designed map,
 * or anything else, and consumed by the simulation and the renderer.
 */
export interface Level {
    id: string;
    name: string;
    seed: number;
    cols: number;
    rows: number;
    /** row-major tile ids (see tiles.ts); anything outside the grid counts as solid */
    tiles: Uint8Array;
    /** the racing line from start to finish, in pixels (used for progress, leader and camera) */
    nodes: Point[];
    /** power-up blocks (TILE_ITEM cells), in tile coordinates */
    boxes: { tx: number; ty: number }[];
    /** in-world tutorial texts (hand-made levels) */
    signs?: Sign[];
    /** player spawn points (top-left of the hitbox), up to MAX_PLAYERS */
    spawns: Point[];
    finish: PxRect;
    /**
     * Invisible wall at the left of the start area: runners at or above `floor` can't walk past
     * `x` (px) leftwards, and the camera doesn't show what's beyond it. Random courses only.
     */
    border?: { x: number; floor: number };
}

/**
 * Tile at a cell. Outside the grid is solid ground, except straight up: there the top row
 * repeats, so columns that are open to the sky stay open forever.
 */
export function tileAt(level: Level, tx: number, ty: number): number {
    if (tx < 0 || tx >= level.cols || ty >= level.rows) return TILE_SOLID;
    if (ty < 0) return level.tiles[tx] === TILE_SOLID ? TILE_SOLID : TILE_AIR;
    return level.tiles[ty * level.cols + tx];
}

export const isPassable = (t: number) => t === TILE_AIR;
