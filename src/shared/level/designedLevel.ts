import { MAX_PLAYERS } from '../constants';
import { gridToLevel, Rect } from './carver';
import type { Level } from './level';
import { TILE_AIR, TILE_BRICK, TILE_ITEM, TILE_PIPE, TILE_SLOPE_L, TILE_SLOPE_R, TILE_SOLID, TILE_SPIKE } from './tiles';

/**
 * A complete hand-designed level, drawn as ASCII.
 *
 * Legend:
 *   #  solid ground     .  open air       ^  spikes (deadly)
 *   /  slope rising to the right     \  slope rising to the left   (45 degrees; put # below them)
 *   =  brick (solid)    Q  power-up block (hit it from below)    P  pipe (solid)
 *   S  spawn point (open air; give up to 4, players fill them in order; floor below!)
 *   (multiplayer stacks start platforms over the first S: keep 11 rows of open air above it)
 *   F  finish area (open air; the bounding box of all F cells is the finish zone)
 *   (space) solid ground
 *
 * The map is padded with solid ground automatically, and the racing line (used for
 * progress, who's leading and the camera) is computed from S to F, so you only draw tiles.
 */
export interface DesignedLevelDef {
    id: string;
    name: string;
    description?: string;
    rows: string[];
    /**
     * Outdoor level: the top row of the map is the sky line. Columns open in the top row stay
     * open to the sky forever (no rock ceiling is added above the map). Leave a few empty rows.
     */
    openSky?: boolean;
    /** texts shown in the world, placed by tile column and row */
    signs?: { c: number; r: number; text: string; localText?: string }[];
}

export function buildDesignedLevel(def: DesignedLevelDef): Level {
    const w = Math.max(...def.rows.map(r => r.length));
    const h = def.rows.length;
    const tiles = new Uint8Array(w * h).fill(TILE_SOLID);
    const spawnCells: [number, number][] = [];
    const boxCells: [number, number][] = [];
    let finish: Rect | null = null;

    def.rows.forEach((line, y) => [...line.padEnd(w, ' ')].forEach((ch, x) => {
        const i = y * w + x;
        switch (ch) {
            case '#': case ' ': break;
            case '^': tiles[i] = TILE_SPIKE; break;
            case '/': tiles[i] = TILE_SLOPE_R; break;
            case '\\': tiles[i] = TILE_SLOPE_L; break;
            case '.': tiles[i] = TILE_AIR; break;
            case '=': tiles[i] = TILE_BRICK; break;
            case 'P': tiles[i] = TILE_PIPE; break;
            case 'Q': tiles[i] = TILE_ITEM; boxCells.push([x, y]); break;
            case 'S': tiles[i] = TILE_AIR; spawnCells.push([x, y]); break;
            case 'F':
                tiles[i] = TILE_AIR;
                finish = finish
                    ? { x0: Math.min(finish.x0, x), y0: Math.min(finish.y0, y), x1: Math.max(finish.x1, x), y1: Math.max(finish.y1, y) }
                    : { x0: x, y0: y, x1: x, y1: y };
                break;
            default: throw new Error(`level '${def.id}': unknown character '${ch}' at ${x},${y}`);
        }
    }));
    if (!spawnCells.length) throw new Error(`level '${def.id}': needs at least one S`);
    if (!finish) throw new Error(`level '${def.id}': needs an F finish area`);
    while (spawnCells.length < MAX_PLAYERS) spawnCells.push(spawnCells[spawnCells.length % spawnCells.length]);

    return gridToLevel(tiles, w, h, {
        id: def.id, name: def.name, seed: 0, spawnCells, boxCells, finish, signs: def.signs, top: def.openSky ? 0 : undefined,
    });
}
