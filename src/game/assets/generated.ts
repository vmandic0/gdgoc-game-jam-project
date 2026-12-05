import { Scene } from 'phaser';
import { TILE } from '../../shared/constants';

// Original retro (8-bit era) art for the world, generated at boot: no asset files needed.
// Characters live in characterArt.ts, power-up icons in powerupArt.ts.

export const FONT = '"Press Start 2P", monospace';

export const SKY = 0x5c94fc;

/** Tileset frames: 0..15 = solid block by "which sides face air" mask, then extras. */
export const MASK_UP = 1, MASK_RIGHT = 2, MASK_DOWN = 4, MASK_LEFT = 8;
export const FRAME_SPIKE = 16;
export const FRAME_BRICK = 17;
export const FRAME_SLOPE_R = 18;   // rising to the right: /
export const FRAME_SLOPE_L = 19;   // rising to the left (mirror of the above)
export const FRAME_PLATFORM = 20;
export const FRAME_ITEM = 21;
export const FRAME_ITEM_USED = 22;
/** Pipe pieces: top-left, top-right, bottom-left, bottom-right. */
export const FRAME_PIPE = 23;
const FRAME_COUNT = 27;

export function drawPixels(scene: Scene, key: string, rows: string[], palette: Record<string, number>, scale: number) {
    const g = scene.add.graphics();
    rows.forEach((row, y) => {
        [...row].forEach((ch, x) => {
            const c = palette[ch];
            if (c === undefined) return;
            g.fillStyle(c, 1).fillRect(x * scale, y * scale, scale, scale);
        });
    });
    g.generateTexture(key, rows[0].length * scale, rows.length * scale);
    g.destroy();
}

type G = Phaser.GameObjects.Graphics;
/** Fill rect in 2px "art pixels" relative to a tile origin. */
const px = (g: G, ox: number, c: number, x: number, y: number, w: number, h: number) =>
    g.fillStyle(c, 1).fillRect(ox + x * 2, y * 2, w * 2, h * 2);

const BLOCK = { base: 0xc8682c, light: 0xffc080, dark: 0x6a2808, line: 0x1c0a02, inner: 0xa85020 };

/** Beveled ground block; sides that face open air get a dark outline. */
function groundTile(g: G, ox: number, mask: number) {
    const B = BLOCK;
    const deep = mask === 0;
    px(g, ox, deep ? B.inner : B.base, 0, 0, 16, 16);
    px(g, ox, B.light, 0, 0, 16, 1); px(g, ox, B.light, 0, 0, 1, 16);
    px(g, ox, B.dark, 0, 15, 16, 1); px(g, ox, B.dark, 15, 0, 1, 16);
    px(g, ox, B.dark, 3, 4, 3, 1); px(g, ox, B.dark, 6, 5, 1, 2);
    px(g, ox, B.dark, 10, 9, 1, 3); px(g, ox, B.dark, 11, 12, 3, 1);
    px(g, ox, B.light, 4, 10, 2, 1); px(g, ox, B.light, 12, 3, 2, 1);
    if (mask & MASK_UP) { px(g, ox, B.line, 0, 0, 16, 1); px(g, ox, 0xffd8a0, 0, 1, 16, 1); }
    if (mask & MASK_DOWN) px(g, ox, B.line, 0, 15, 16, 1);
    if (mask & MASK_LEFT) px(g, ox, B.line, 0, 0, 1, 16);
    if (mask & MASK_RIGHT) px(g, ox, B.line, 15, 0, 1, 16);
}

function brickTile(g: G, ox: number) {
    const mortar = 0x2a1004, base = 0xb85020, hi = 0xf09058;
    px(g, ox, mortar, 0, 0, 16, 16);
    for (let row = 0; row < 4; row++) {
        const y = row * 4, off = row % 2 ? 4 : 0;
        for (let bx = -off; bx < 16; bx += 8) {
            const x0 = Math.max(0, bx), x1 = Math.min(16, bx + 7);
            if (x1 <= x0) continue;
            px(g, ox, base, x0, y + 1, x1 - x0, 3);
            px(g, ox, hi, x0, y + 1, x1 - x0, 1);
        }
    }
}

function spikeTile(g: G, ox: number) {
    px(g, ox, 0x3c3c3c, 0, 13, 16, 3);
    for (let k = 0; k < 4; k++) {
        const x = ox + k * 8;
        g.fillStyle(0x000000).fillTriangle(x, TILE - 5, x + 8, TILE - 5, x + 4, 5);
        g.fillStyle(0xbcbcbc).fillTriangle(x + 1, TILE - 6, x + 7, TILE - 6, x + 4, 8);
        g.fillStyle(0xfcfcfc).fillTriangle(x + 1, TILE - 6, x + 4, TILE - 6, x + 4, 8);
    }
}

/** 45 degree slope: the same block, cut diagonally, with a bright lip along the surface. */
function slopeTile(g: G, ox: number, rise: 1 | -1) {
    const B = BLOCK;
    const T = TILE;
    // solid half
    const pts = rise > 0 ? [ox, T, ox + T, T, ox + T, 0] : [ox, 0, ox, T, ox + T, T];
    g.fillStyle(B.base).fillTriangle(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5]);
    // a few dark speckles inside, like the full blocks
    const speck = (x: number, y: number) => g.fillStyle(B.dark).fillRect(ox + (rise > 0 ? x : T - x - 4), y, 4, 2);
    speck(22, 20); speck(14, 26); speck(26, 10);
    // surface: dark edge, then a light lip just inside it
    for (let k = 0; k < T; k += 2) {
        const x = ox + k, y = rise > 0 ? T - k - 2 : k;
        g.fillStyle(B.line).fillRect(x, y, 2, 2);
        g.fillStyle(0xffd8a0).fillRect(x, y + 2, 2, 2);
        g.fillStyle(B.light).fillRect(x, y + 4, 2, 2);
    }
    // bottom edge shading like the blocks
    g.fillStyle(B.dark).fillRect(ox, T - 2, T, 2);
}

/** Power-up block: gold with a "?" while ready, dull once used. */
function itemTile(g: G, ox: number, ready: boolean) {
    px(g, ox, 0x1c0a02, 0, 0, 16, 16);
    px(g, ox, ready ? 0xf0a800 : 0x8c6c50, 1, 1, 14, 14);
    px(g, ox, ready ? 0xffe080 : 0xa88870, 1, 1, 14, 1); px(g, ox, ready ? 0xffe080 : 0xa88870, 1, 1, 1, 14);
    [[2, 2], [13, 2], [2, 13], [13, 13]].forEach(([x, y]) => px(g, ox, 0x1c0a02, x, y, 1, 1));
    if (!ready) return;
    const mark = (x: number, y: number, w: number, h: number) => px(g, ox, 0xfcfcfc, x, y, w, h);
    mark(6, 3, 4, 2); mark(4, 4, 2, 2); mark(10, 4, 2, 3); mark(8, 7, 2, 3); mark(8, 11, 2, 2);
}

/** One quarter of a 2x2 pipe: a wider lip on top, a slightly narrower body below. */
function pipeTile(g: G, ox: number, right: boolean, bottom: boolean) {
    const line = 0x002800;
    // x range of this half, in art pixels; the body is inset 2 from the outer edge
    const x = bottom && !right ? 2 : 0, w = bottom ? 14 : 16;
    px(g, ox, 0x00a800, x, 0, w, 16);
    if (right) px(g, ox, 0x006000, x + w - 6, 0, 4, 16);
    else px(g, ox, 0x80f040, x + 3, 0, 3, 16);
    px(g, ox, line, right ? x + w - 1 : x, 0, 1, 16);
    if (!bottom) { px(g, ox, line, 0, 0, 16, 1); px(g, ox, line, 0, 15, 16, 1); }
}

/** The cloud sprite (32x32 pixel art), loaded in preloadAssets. */
export const CLOUD_IMAGE = 'cloud_img';
export const CLOUD_URL = 'assets/cloud.png';

/** A 512x512 tile of clouds stamped from the cloud sprite at whole-number scales (stays crisp). */
function buildCloudLayer(scene: Scene) {
    const src = scene.textures.get(CLOUD_IMAGE).getSourceImage() as HTMLImageElement;
    const tex = scene.textures.createCanvas('clouds', 512, 512)!;
    const ctx = tex.getContext();
    ctx.imageSmoothingEnabled = false;
    const stamp = (x: number, y: number, scale: number) => ctx.drawImage(src, x, y, src.width * scale, src.height * scale);
    stamp(30, 20, 4);
    stamp(300, 150, 3);
    stamp(140, 330, 3);
    stamp(400, 420, 2);
    tex.refresh();
}

export function generateWorldTextures(scene: Scene) {
    // ---- Terrain tileset strip
    let g = scene.add.graphics();
    for (let mask = 0; mask < 16; mask++) groundTile(g, mask * TILE, mask);
    spikeTile(g, FRAME_SPIKE * TILE);
    brickTile(g, FRAME_BRICK * TILE);
    slopeTile(g, FRAME_SLOPE_R * TILE, 1);
    slopeTile(g, FRAME_SLOPE_L * TILE, -1);
    brickTile(g, FRAME_PLATFORM * TILE);
    g.lineStyle(2, 0x000000).strokeRect(FRAME_PLATFORM * TILE + 1, 1, TILE - 2, TILE - 2);
    itemTile(g, FRAME_ITEM * TILE, true);
    itemTile(g, FRAME_ITEM_USED * TILE, false);
    for (let k = 0; k < 4; k++) pipeTile(g, (FRAME_PIPE + k) * TILE, k % 2 === 1, k > 1);
    g.generateTexture('tiles', FRAME_COUNT * TILE, TILE);
    g.destroy();

    // ---- Banana peel (20x20)
    drawPixels(scene, 'banana', [
        '....kk....',
        '....kk....',
        '...kyyk...',
        '...kyyk...',
        '..kyyyyk..',
        '.kyyyyyyk.',
        'kyyyyyyyyk',
        'kyyk..kyyk',
        'kyk....kyk',
        '.k......k.',
    ], { k: 0x5c3c00, y: 0xf8e020 }, 2);

    // ---- Checker (finish gate / HUD)
    g = scene.add.graphics();
    g.fillStyle(0xfcfcfc).fillRect(0, 0, 16, 16);
    g.fillStyle(0x000000).fillRect(0, 0, 8, 8).fillRect(8, 8, 8, 8);
    g.generateTexture('checker', 16, 16);
    g.clear();

    // ---- Far hills (parallax, tiles horizontally)
    const hill = (cx: number, w: number, h: number) => {
        g.fillStyle(0x003800).fillEllipse(cx, 260, w + 6, h * 2 + 6);
        g.fillStyle(0x00a844).fillEllipse(cx, 260, w, h * 2);
        g.fillStyle(0x006828);
        g.fillRect(cx - 14, 260 - h * 0.55, 6, 14); g.fillRect(cx + 10, 260 - h * 0.35, 6, 14);
    };
    hill(120, 230, 150);
    hill(380, 300, 95);
    g.generateTexture('hills', 512, 260);
    g.clear();

    // ---- Clouds (parallax, tiles both ways): built from public/assets/cloud.png if it loaded
    if (scene.textures.exists(CLOUD_IMAGE)) {
        buildCloudLayer(scene);
    } else {
        const cloud = (x: number, y: number, s: number) => {
            g.fillStyle(0x000000);
            g.fillCircle(x, y, 20 * s + 3); g.fillCircle(x + 26 * s, y - 10 * s, 24 * s + 3); g.fillCircle(x + 52 * s, y, 20 * s + 3);
            g.fillStyle(0xfcfcfc);
            g.fillCircle(x, y, 20 * s); g.fillCircle(x + 26 * s, y - 10 * s, 24 * s); g.fillCircle(x + 52 * s, y, 20 * s);
            g.fillStyle(0xa8e4fc).fillRect(x - 8 * s, y + 10 * s, 68 * s, 6 * s);
        };
        cloud(60, 70, 1);
        cloud(330, 200, 0.8);
        cloud(180, 380, 0.9);
        g.generateTexture('clouds', 512, 512);
        g.clear();
    }

    // ---- Particles
    g.fillStyle(0xfcfcfc).fillRect(0, 0, 4, 4);
    g.generateTexture('spark', 4, 4);
    g.clear();
    g.fillStyle(0xfcfcfc).fillCircle(6, 6, 6);
    g.generateTexture('dust', 12, 12);
    g.destroy();
}
