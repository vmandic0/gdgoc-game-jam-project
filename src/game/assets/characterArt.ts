import { CHARACTERS } from '../../shared/characters';
import { PIXEL_ANIMS, PIXEL_FRAME_H, PIXEL_FRAME_W } from './pixelRunner';

/**
 * How each character looks. Gameplay doesn't care: every runner has the same 22x36 hitbox.
 *
 * TO USE YOUR OWN ART for a character:
 *   1. Put a sprite sheet (one row or a grid of equal-size frames) in public/assets/characters/,
 *      e.g. public/assets/characters/red.png
 *   2. Replace its entry below with a `sheet` entry, for example:
 *
 *      red: {
 *          sheet: { url: 'assets/characters/red.png', frameWidth: 48, frameHeight: 48 },
 *          anims: {
 *              idle: { frames: [0, 1], fps: 4 },
 *              run:  { frames: [2, 3, 4, 5], fps: 12 },
 *              jump: { frames: [6] },
 *              fall: { frames: [7] },
 *              wall: { frames: [8] },
 *          },
 *          scale: 1,        // drawn size = frame size x scale
 *          footInset: 4,    // empty pixels below the feet in the frame (scaled with it)
 *          wallFacing: 'wall',
 *      },
 *
 * Draw characters facing RIGHT. For the wall-slide frames, `wallFacing` says whether the
 * art shows the wall on the character's right ('wall', pressed against it) or behind them
 * on the left ('away').
 */

export type Pose = 'idle' | 'run' | 'jump' | 'fall' | 'wall';

export interface AnimDef { frames: number[]; fps?: number; }

export interface CharacterArt {
    /** sprite sheet to load; omit to use the built-in pixel runner tinted with `pixelColor` */
    sheet?: { url: string; frameWidth: number; frameHeight: number };
    pixelColor?: number;
    anims: Record<Pose, AnimDef>;
    scale: number;
    footInset: number;
    wallFacing: 'wall' | 'away';
}

const pixel = (color: number): CharacterArt => ({
    pixelColor: color, anims: PIXEL_ANIMS, scale: 1, footInset: 0, wallFacing: 'wall',
});

export const CHARACTER_ART: Record<string, CharacterArt> = Object.fromEntries(
    CHARACTERS.map(c => [c.id, pixel(c.color)]),
);

// Example override (uncomment once the file exists):
// CHARACTER_ART.red = { sheet: { url: 'assets/characters/red.png', frameWidth: 48, frameHeight: 48 }, ... };

export const characterTexture = (id: string) => `char_${id}`;
export const characterAnim = (id: string, pose: Pose) => `char_${id}_${pose}`;

/** Frame size of the built-in runner, for reference when drawing replacements. */
export const PIXEL_RUNNER_SIZE = { w: PIXEL_FRAME_W, h: PIXEL_FRAME_H };
