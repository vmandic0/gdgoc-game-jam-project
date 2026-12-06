import { Scene } from 'phaser';
import { SKINS } from '../../shared/skins';
import { characterTexture } from './characterArt';

/**
 * Skins are the character's own sprite sheet with some colours swapped, painted at load time.
 * To draw one by hand instead, load a PNG under characterTexture(skinId) with the same frames.
 */
interface Swap {
    /** hue range in degrees (may wrap past 360), and the least saturation that counts */
    from: [number, number]; minS: number;
    /** new hue, and factors for saturation and lightness */
    h: number; s: number; l: number;
}

const SWAPS: Record<string, Swap[]> = {
    // black outfit, crimson overalls
    'red-shadow': [
        { from: [343, 12], minS: 0.55, h: 260, s: 0.15, l: 0.45 },
        { from: [200, 265], minS: 0.35, h: 355, s: 1, l: 0.9 },
    ],
    'green-frost': [{ from: [75, 175], minS: 0.3, h: 192, s: 1, l: 1.35 }],
    'blue-violet': [{ from: [285, 12], minS: 0.25, h: 262, s: 1, l: 0.85 }],
    'yellow-emerald': [{ from: [37, 65], minS: 0.4, h: 148, s: 0.9, l: 0.85 }],
};

export function generateSkinArt(scene: Scene) {
    for (const skin of SKINS) {
        const base = scene.textures.get(characterTexture(skin.character));
        const source = base.getSourceImage() as HTMLImageElement | HTMLCanvasElement;
        const canvas = document.createElement('canvas');
        canvas.width = source.width; canvas.height = source.height;
        const ctx = canvas.getContext('2d')!;
        ctx.drawImage(source, 0, 0);
        const image = ctx.getImageData(0, 0, canvas.width, canvas.height);
        recolor(image.data, SWAPS[skin.id] ?? []);
        ctx.putImageData(image, 0, 0);

        const texture = scene.textures.addCanvas(characterTexture(skin.id), canvas)!;
        for (const name of base.getFrameNames()) {
            const f = base.get(name);
            texture.add(Number(name), 0, f.cutX, f.cutY, f.cutWidth, f.cutHeight);
        }
    }
}

function recolor(px: Uint8ClampedArray, swaps: Swap[]) {
    for (let i = 0; i < px.length; i += 4) {
        if (!px[i + 3]) continue;
        const [h, s, l] = toHsl(px[i], px[i + 1], px[i + 2]);
        const swap = swaps.find(w => s >= w.minS && (w.from[0] <= w.from[1]
            ? h >= w.from[0] && h <= w.from[1]
            : h >= w.from[0] || h <= w.from[1]));
        if (!swap) continue;
        const [r, g, b] = toRgb(swap.h, Math.min(1, s * swap.s), Math.min(0.95, l * swap.l));
        px[i] = r; px[i + 1] = g; px[i + 2] = b;
    }
}

export function toHsl(r: number, g: number, b: number): [number, number, number] {
    r /= 255; g /= 255; b /= 255;
    const max = Math.max(r, g, b), min = Math.min(r, g, b), d = max - min, l = (max + min) / 2;
    if (!d) return [0, 0, l];
    const h = max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
    return [h * 60, d / (1 - Math.abs(2 * l - 1)), l];
}

export function toRgb(h: number, s: number, l: number): [number, number, number] {
    const f = (n: number) => {
        const k = (n + h / 30) % 12;
        return Math.round(255 * (l - s * Math.min(l, 1 - l) * Math.max(-1, Math.min(k - 3, 9 - k, 1))));
    };
    return [f(0), f(8), f(4)];
}
