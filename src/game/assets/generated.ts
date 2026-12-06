import { Scene } from 'phaser';
import { TILE } from '../../shared/constants';

// Original retro (8-bit era) art for the world, generated at boot: no asset files needed.
// Characters live in characterArt.ts, power-up icons in powerupArt.ts.

export const FONT = '"Press Start 2P", monospace';

export const SKY = 0x5c94fc;

/**
 * Tileset frames: 0..15 = dirt block by "which sides face air" mask, then extras, then the
 * grass-topped (FRAME_GRASS + variant * 16 + mask) and deep earth (FRAME_DEEP + mask) families.
 * The world view picks grass for ground open to the sky, dirt for the next few rows down, deep earth below.
 */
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
/** Grass on top of dirt: FRAME_GRASS + variant * 16 + mask (3 variants, picked at random per tile). */
export const FRAME_GRASS = 27;
/** Deep earth, by mask. */
export const FRAME_DEEP = 75;
/** Variety for buried blocks: dirt with a rock in it, deep earth with a root. */
export const FRAME_DIRT_ALT = 91;
export const FRAME_DEEP_ALT = 92;
/** Deep earth with a wavy band of dirt on top: the first deep tile under the dirt. */
export const FRAME_DEEP_TOP = 93;
/** Small decorations on grass tops: tufts and flowers. */
export const TUFTS = ['tuft_a', 'tuft_b', 'tuft_c'] as const;
/** Bush sprites (separate textures), small to large: placed on open grass for looks only. */
export const BUSHES = ['bush_s', 'bush_m', 'bush_l'] as const;
const FRAME_COUNT = 94;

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

interface Palette { base: number; light: number; dark: number; line: number; inner: number; }
const DIRT: Palette = { base: 0x96562a, light: 0xb87444, dark: 0x6e3c18, line: 0x1c0a02, inner: 0x96562a };
/** Deeper earth: darker, redder dirt. */
const DEEP: Palette = { base: 0x7a4220, light: 0x8c5230, dark: 0x643418, line: 0x1c0a02, inner: 0x7a4220 };
const GRASS = { line: 0x0c3c0c, dark: 0x1e8a24, mid: 0x3cbc3c, light: 0x8cec64 };
const ROCK = { line: 0x3a2210, base: 0xa88458, light: 0xc8a878, dark: 0x806040 };
/** Kept for the slope tiles: dirt under a grass lip. */
const BLOCK = DIRT;

/** Ground block with no bevel, so neighbours blend into one mass; sides that face open air get a dark outline. */
function groundTile(g: G, ox: number, mask: number, B: Palette = DIRT, top = 0) {
    px(g, ox, mask === 0 ? B.inner : B.base, 0, top, 16, 16 - top);
    if (B === DEEP) {
        px(g, ox, B.dark, 2, 5, 2, 1); px(g, ox, B.dark, 10, 11, 2, 1); px(g, ox, B.dark, 12, 2, 1, 1); px(g, ox, B.dark, 6, 13, 1, 1);
        px(g, ox, B.light, 4, 9, 1, 1); px(g, ox, B.light, 13, 7, 1, 1);
    } else {
        // dirt: specks
        px(g, ox, B.dark, 3, 4, 2, 1); px(g, ox, B.dark, 11, 3, 1, 1);
        px(g, ox, B.dark, 6, 9, 1, 1); px(g, ox, B.dark, 12, 11, 2, 1); px(g, ox, B.dark, 2, 12, 1, 1);
        px(g, ox, B.light, 4, 3, 1, 1); px(g, ox, B.light, 9, 7, 2, 1); px(g, ox, B.light, 5, 13, 1, 1);
    }
    if (mask & MASK_UP) { px(g, ox, B.line, 0, 0, 16, 1); px(g, ox, B.light, 0, 1, 16, 1); }
    if (mask & MASK_DOWN) px(g, ox, B.line, 0, 15, 16, 1);
    if (mask & MASK_LEFT) px(g, ox, B.line, 0, top, 1, 16 - top);
    if (mask & MASK_RIGHT) px(g, ox, B.line, 15, top, 1, 16 - top);
}

/**
 * Grass variants: per art-pixel column (16 per tile), how far the grass hangs down into the
 * block (thick and uneven, 5..10 of 16), notches in the top edge (sky shows through: blade
 * tips), loose moss drips below the edge, and flowers. Picked at random per tile.
 */
const GRASS_VARIANTS: { depth: number[]; notches: number[]; drips: [number, number][]; flowers: [number, number, number][] }[] = [
    { depth: [6, 6, 7, 8, 7, 6, 5, 6, 7, 9, 8, 6, 6, 7, 6, 6], notches: [2, 7, 12], drips: [[4, 10], [10, 11]], flowers: [] },
    { depth: [7, 9, 10, 8, 6, 6, 7, 8, 6, 5, 6, 8, 10, 9, 7, 6], notches: [4, 9, 14], drips: [[2, 12], [13, 12]], flowers: [[6, 3, 0xfce060]] },
    { depth: [5, 6, 6, 7, 9, 10, 9, 7, 6, 6, 5, 6, 7, 8, 7, 6], notches: [1, 6, 11, 15], drips: [[5, 12], [9, 9]], flowers: [[2, 2, 0xfcfcfc], [12, 3, 0xff7090]] },
];
export const GRASS_VARIANT_COUNT = GRASS_VARIANTS.length;

/** Grass cap (thick, uneven, hanging into the dirt) over a dirt block. */
function grassTile(g: G, ox: number, mask: number, variant: number) {
    const V = GRASS_VARIANTS[variant];
    // The top art-pixel row stays empty (sky shows through) where the blades have notches.
    groundTile(g, ox, mask & ~MASK_UP, DIRT, 1);
    V.depth.forEach((d, x) => {
        const top = V.notches.includes(x) ? 1 : 0;
        px(g, ox, GRASS.mid, x, top, 1, d - top);
        px(g, ox, GRASS.dark, x, d - 2, 1, 2);            // shaded lower part
        px(g, ox, GRASS.line, x, d, 1, 1);                // dark edge against the dirt
        px(g, ox, GRASS.line, x, top, 1, 1);              // outline on top
        if (!top) px(g, ox, GRASS.light, x, 1, 1, 1);     // sunlit top
        if (x % 3 === 1) px(g, ox, GRASS.light, x, top + 2, 1, Math.max(1, d - top - 5)); // blade streaks
    });
    V.drips.forEach(([x, y]) => { px(g, ox, GRASS.dark, x, y, 1, 1); px(g, ox, GRASS.line, x, y + 1, 1, 1); });
    V.flowers.forEach(([x, y, c]) => { px(g, ox, c, x, y, 1, 1); px(g, ox, c, x - 1, y + 1, 3, 1); px(g, ox, 0xfce060, x, y + 1, 1, 1); });
    if (mask & MASK_LEFT) px(g, ox, GRASS.line, 0, 0, 1, V.depth[0] + 1);
    if (mask & MASK_RIGHT) px(g, ox, GRASS.line, 15, 0, 1, V.depth[15] + 1);
}

/** Buried variety: a rock in the dirt. */
function dirtAltTile(g: G, ox: number) {
    groundTile(g, ox, 0, DIRT);
    px(g, ox, ROCK.line, 4, 5, 7, 5);
    px(g, ox, ROCK.base, 5, 6, 5, 3);
    px(g, ox, ROCK.light, 5, 6, 3, 1);
    px(g, ox, ROCK.dark, 6, 8, 4, 1);
}

/** Buried variety: an old root in the deep earth. */
function deepAltTile(g: G, ox: number) {
    groundTile(g, ox, 0, DEEP);
    const c = 0x8a5a30;
    px(g, ox, c, 1, 4, 4, 1); px(g, ox, c, 5, 5, 3, 1); px(g, ox, c, 8, 6, 1, 3);
    px(g, ox, c, 9, 9, 4, 1); px(g, ox, c, 13, 10, 2, 1); px(g, ox, c, 6, 6, 1, 2);
}

/** First deep tile under the dirt: a wavy dirt band on top, so the layers don't meet in a straight line. */
function deepTopTile(g: G, ox: number) {
    groundTile(g, ox, 0, DEEP);
    [3, 4, 5, 4, 3, 2, 3, 5, 6, 5, 4, 3, 2, 2, 3, 3].forEach((d, x) => px(g, ox, DIRT.base, x, 0, 1, d));
    px(g, ox, DIRT.dark, 5, 1, 1, 1); px(g, ox, DIRT.light, 11, 1, 1, 1);
}

/** Small surface decoration (art pixels): grass tuft, with optional flower heads. */
function tuftTexture(scene: Scene, key: string, blades: number[], flowers: [number, number, number][]) {
    const g = scene.add.graphics();
    const S = 2, w = blades.length, h = Math.max(...blades, ...flowers.map(f => f[1] + 1)) + 1;
    blades.forEach((len, x) => {
        if (!len) return;
        g.fillStyle(GRASS.line).fillRect(x * S, (h - len - 1) * S, S, S);
        g.fillStyle(x % 2 ? GRASS.mid : GRASS.dark).fillRect(x * S, (h - len) * S, S, len * S);
    });
    flowers.forEach(([x, y, c]) => {
        g.fillStyle(GRASS.dark).fillRect(x * S, (h - y) * S, S, y * S);
        g.fillStyle(c).fillRect((x - 1) * S, (h - y - 2) * S, 3 * S, S).fillRect(x * S, (h - y - 3) * S, S, 3 * S);
        g.fillStyle(0xfce060).fillRect(x * S, (h - y - 2) * S, S, S);
    });
    g.generateTexture(key, w * S, h * S);
    g.destroy();
}

/** Bush (art pixels, w x h): overlapping round clumps with an outline, light tops and a few berries. */
function bushTexture(scene: Scene, key: string, w: number, h: number, clumps: [number, number, number][], berries: [number, number][]) {
    const g = scene.add.graphics();
    const S = 2;
    clumps.forEach(([x, y, r]) => g.fillStyle(GRASS.line).fillCircle(x * S, y * S, (r + 1) * S));
    clumps.forEach(([x, y, r]) => g.fillStyle(GRASS.dark).fillCircle(x * S, y * S, r * S));
    clumps.forEach(([x, y, r]) => g.fillStyle(GRASS.mid).fillCircle((x - r * 0.2) * S, (y - r * 0.25) * S, r * 0.75 * S));
    clumps.forEach(([x, y, r]) => g.fillStyle(GRASS.light).fillCircle((x - r * 0.4) * S, (y - r * 0.5) * S, r * 0.3 * S));
    // flat bottom so it sits on the ground
    g.fillStyle(GRASS.dark).fillRect(0, (h - 2) * S, w * S, 2 * S);
    berries.forEach(([x, y]) => { g.fillStyle(0xe04040).fillRect(x * S, y * S, 2 * S, 2 * S); g.fillStyle(0xffb0b0).fillRect(x * S, y * S, S, S); });
    g.generateTexture(key, w * S, h * S);
    g.destroy();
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

/** 45 degree slope: dirt cut diagonally, with a strip of grass along the surface. */
function slopeTile(g: G, ox: number, rise: 1 | -1) {
    const B = BLOCK;
    const T = TILE;
    // solid half
    const pts = rise > 0 ? [ox, T, ox + T, T, ox + T, 0] : [ox, 0, ox, T, ox + T, T];
    g.fillStyle(B.base).fillTriangle(pts[0], pts[1], pts[2], pts[3], pts[4], pts[5]);
    // a few dark speckles inside, like the full blocks
    const speck = (x: number, y: number) => g.fillStyle(B.dark).fillRect(ox + (rise > 0 ? x : T - x - 4), y, 4, 2);
    speck(22, 20); speck(14, 26); speck(26, 10);
    // surface: dark edge, then a strip of grass just inside it
    for (let k = 0; k < T; k += 2) {
        const x = ox + k, y = rise > 0 ? T - k - 2 : k;
        const extra = [0, 2, 4, 2, 0, 4, 2, 0][(k / 2) % 8]; // uneven lower edge
        g.fillStyle(GRASS.line).fillRect(x, y, 2, 2);
        g.fillStyle(GRASS.light).fillRect(x, y + 2, 2, 2);
        g.fillStyle(GRASS.mid).fillRect(x, y + 4, 2, 8);
        g.fillStyle(GRASS.dark).fillRect(x, y + 12, 2, 2 + extra);
        g.fillStyle(GRASS.line).fillRect(x, y + 14 + extra, 2, 2);
    }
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
    for (let v = 0; v < GRASS_VARIANT_COUNT; v++) {
        for (let mask = 0; mask < 16; mask++) grassTile(g, (FRAME_GRASS + v * 16 + mask) * TILE, mask, v);
    }
    for (let mask = 0; mask < 16; mask++) groundTile(g, (FRAME_DEEP + mask) * TILE, mask, DEEP);
    dirtAltTile(g, FRAME_DIRT_ALT * TILE);
    deepAltTile(g, FRAME_DEEP_ALT * TILE);
    deepTopTile(g, FRAME_DEEP_TOP * TILE);
    g.generateTexture('tiles', FRAME_COUNT * TILE, TILE);
    g.destroy();

    // ---- Bushes (decoration on open grass)
    bushTexture(scene, 'bush_s', 14, 9, [[4, 6, 3.5], [9, 5, 4]], []);
    bushTexture(scene, 'bush_m', 28, 13, [[5, 9, 4], [12, 6, 6], [20, 7, 5], [24, 10, 3.5]], [[10, 5], [19, 8]]);
    bushTexture(scene, 'bush_l', 44, 17, [[5, 12, 4.5], [13, 8, 7], [23, 6, 8], [33, 9, 6.5], [39, 13, 4]], [[11, 6], [22, 4], [31, 9], [17, 11]]);

    // ---- Tufts and flowers (decoration on grass tops)
    tuftTexture(scene, 'tuft_a', [3, 5, 4, 7, 3, 5, 2], []);
    tuftTexture(scene, 'tuft_b', [4, 3, 6, 0, 0, 3, 5, 2], [[3, 7, 0xfcfcfc]]);
    tuftTexture(scene, 'tuft_c', [3, 4, 0, 0, 4, 3, 0, 3, 2], [[2, 6, 0xff7090], [6, 8, 0xfce060]]);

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

    // ---- Boulder (24x24): a round brown rock with a few facets (it spins as it rolls)
    g = scene.add.graphics();
    g.fillStyle(0x1c0a02).fillCircle(12, 12, 12);
    g.fillStyle(0x8a5a30).fillCircle(12, 12, 10);
    g.fillStyle(0xb07a48).fillCircle(9, 9, 6);
    g.fillStyle(0xd8a878).fillRect(6, 6, 4, 2);
    g.fillStyle(0x5a3618).fillRect(13, 15, 5, 2).fillRect(16, 10, 2, 4).fillRect(7, 15, 2, 2);
    g.generateTexture('boulder', 24, 24);
    g.destroy();

    // ---- Seeker (24x24): a glowing magenta orb with a white core
    g = scene.add.graphics();
    g.fillStyle(0xff40c0, 0.35).fillCircle(12, 12, 12);
    g.fillStyle(0x1c0a02).fillCircle(12, 12, 8);
    g.fillStyle(0xff40c0).fillCircle(12, 12, 7);
    g.fillStyle(0xffb0e8).fillCircle(10, 10, 4);
    g.fillStyle(0xffffff).fillCircle(10, 10, 2);
    g.generateTexture('seeker', 24, 24);
    g.destroy();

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
