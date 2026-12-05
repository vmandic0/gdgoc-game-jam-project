/** Tile ids stored in Level.tiles. */
export const TILE_AIR = 0;
export const TILE_SOLID = 1;
export const TILE_SPIKE = 2;
/** 45 degree slope rising to the right ("/"): the bottom-right half is solid. */
export const TILE_SLOPE_R = 3;
/** 45 degree slope rising to the left ("\"): the bottom-left half is solid. */
export const TILE_SLOPE_L = 4;
/** Solid decorations: platform brick, power-up block (hit it from below) and pipe. */
export const TILE_BRICK = 5;
export const TILE_ITEM = 6;
export const TILE_PIPE = 7;
export const isSolidTile = (t: number) => t === TILE_SOLID || t === TILE_BRICK || t === TILE_ITEM || t === TILE_PIPE;
export type TileId = typeof TILE_BRICK | typeof TILE_ITEM | typeof TILE_PIPE | typeof TILE_AIR | typeof TILE_SOLID | typeof TILE_SPIKE | typeof TILE_SLOPE_R | typeof TILE_SLOPE_L;

/** +1 for a slope rising to the right, -1 rising to the left, 0 for anything else. */
export const slopeRise = (t: number): -1 | 0 | 1 => (t === TILE_SLOPE_R ? 1 : t === TILE_SLOPE_L ? -1 : 0);
export const slopeTile = (rise: 1 | -1) => (rise > 0 ? TILE_SLOPE_R : TILE_SLOPE_L);
