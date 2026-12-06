import { Scene } from 'phaser';
import { CHARACTERS } from '../../shared/characters';
import { toHsl, toRgb } from './skinArt';

/**
 * The knock-out animation played where a runner dies: 5 frames, drawn for the red character.
 * The others get the same frames with the red parts repainted in their own colour.
 * Frames: 0 stumble, 1 arms up, 2 jump, 3 falling back, 4 face down.
 */
export const DEATH_URL = 'assets/characters/death.png';
export const DEATH_FRAME_W = 53;
export const DEATH_FRAME_H = 59;
const BASE = 'death_base';

/** Characters with their own hand-drawn knock-out and cheer strips (48x62 frames) instead of recolored Mario. */
export const OWN_ART = ['blue', 'yellow'];
export const OWN_FRAME_W = 48;
export const OWN_FRAME_H = 62;
export const cheerTexture = (character: string) => `cheer_${character}`;
export const hasCheer = (scene: Scene, character: string) => scene.textures.exists(cheerTexture(character));

export const deathTexture = (character: string) => `death_${character}`;

export function preloadDeathArt(scene: Scene) {
    scene.load.spritesheet(BASE, DEATH_URL, { frameWidth: DEATH_FRAME_W, frameHeight: DEATH_FRAME_H });
    for (const id of OWN_ART) {
        const size = { frameWidth: OWN_FRAME_W, frameHeight: OWN_FRAME_H };
        scene.load.spritesheet(deathTexture(id), `assets/characters/${id}_death.png`, size);
        scene.load.spritesheet(cheerTexture(id), `assets/characters/${id}_cheer.png`, size);
    }
}

export function generateDeathArt(scene: Scene) {
    if (!scene.textures.exists(BASE)) return;
    const base = scene.textures.get(BASE);
    const source = base.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
    for (const c of CHARACTERS) {
        if (scene.textures.exists(deathTexture(c.id))) continue; // drawn by hand
        const canvas = document.createElement('canvas');
        canvas.width = source.width; canvas.height = source.height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(source, 0, 0);
        if (c.id !== 'red') {
            const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const [hue, sat] = toHsl((c.color >> 16) & 255, (c.color >> 8) & 255, c.color & 255);
            const px = image.data;
            for (let i = 0; i < px.length; i += 4) {
                if (!px[i + 3]) continue;
                const [h, s, l] = toHsl(px[i], px[i + 1], px[i + 2]);
                if (s < 0.45 || (h > 18 && h < 340)) continue;
                [px[i], px[i + 1], px[i + 2]] = toRgb(hue, Math.min(1, sat), l);
            }
            ctx.putImageData(image, 0, 0);
        }
        const texture = scene.textures.addCanvas(deathTexture(c.id), canvas)!;
        for (const name of base.getFrameNames()) {
            const f = base.get(name);
            texture.add(Number(name), 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight);
        }
    }
}
