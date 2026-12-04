import { Scene } from 'phaser';
import { TILE } from '../shared/constants';

// Original retro (8-bit era) art generated at boot: no asset files needed.
// Keep the texture keys / frame order to swap in your own sprite sheets later.

export const FONT = '"Press Start 2P", monospace';

export const PLAYER_COLORS = [
    { main: 0xd82800, dark: 0x881400 },
    { main: 0x00a800, dark: 0x005800 },
];

export const SKY = 0x5c94fc;

/** Tileset frames: 0..15 = solid block by "which sides face air" mask, then extras. */
export const MASK_UP = 1, MASK_RIGHT = 2, MASK_DOWN = 4, MASK_LEFT = 8;
export const FRAME_SPIKE = 16;
export const FRAME_BRICK = 17;
const FRAME_COUNT = 18;

const TOP = [
    '....CCCCC....',
    '...CCCCCCCC..',
    '..CCCCCCCCCCC',
    '..HHSSSSESS..',
    '..HSSSSSESS..',
    '..HSSSSSSSSS.',
    '...SSSSSSSS..',
    '....SSSSS....',
    '...BBBBBBB...',
    '..BBBBBBBBB..',
    '.SBBBBBBBBBS.',
    '.SBBWWWWWBBS.',
    '..BBBBBBBBB..',
    '...PPPPPPP...',
];
const LEGS: Record<string, string[]> = {
    run0: ['...PPP.PPP...', '..PPP...PPP..', '..PP.....PP..', '..PP.....PP..', '.KKK.....KKK.', '.KKK.....KKK.'],
    run1: ['....PPPPP....', '....PPPPP....', '....PP.PP....', '....PP.PP....', '...KKK.KKK...', '...KKK.KKK...'],
    jump: ['...PPP..PPP..', '..PPP....PPP.', '.PPP......KK.', '.KK.......KK.', '.KK..........', '.............'],
    idle: ['...PPP.PPP...', '...PP...PP...', '...PP...PP...', '...PP...PP...', '..KKK...KKK..', '..KKK...KKK..'],
};
/**
 * Wall-slide pose (drawn with the wall on the RIGHT): both hands and one foot pressed
 * flat against the wall, body leaning away, other leg tucked up.
 */
const WALL = [
    '...CCCCC.....',
    '..CCCCCCCC...',
    'CCCCCCCCCC...',
    '..SSEHHHSS..S',
    '..SSESHHHS.SS',
    '.SSSSSSSHS.SS',
    '..SSSSSSS..SS',
    '....SSSSS.BB.',
    '...BBBBBBBBB.',
    '..BBBBBBBBB..',
    '..BBBBBBBB...',
    '..BBWWWWWB...',
    '..BBBBBBB....',
    '...PPPPPP....',
    '...PPP.PPP...',
    '..PPP...PPPP.',
    '.KKK.....PPKK',
    '.KK.......KKK',
    '..........KK.',
    '.............',
];

function drawPixels(scene: Scene, key: string, rows: string[], palette: Record<string, number>, scale: number) {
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

export function generateTextures(scene: Scene) {
    // ---- Runners: p{i}_{run0,run1,jump,idle,wall}
    PLAYER_COLORS.forEach((col, i) => {
        const palette = {
            C: col.main, B: col.main, S: 0xfcb890, H: 0x5c3010, E: 0x000000,
            W: 0xfcfcfc, P: 0x2c3c7c, K: 0x5c2c00,
        };
        for (const frame of Object.keys(LEGS)) {
            drawPixels(scene, `p${i}_${frame}`, [...TOP, ...LEGS[frame]], palette, 2);
        }
        drawPixels(scene, `p${i}_wall`, WALL, palette, 2);
    });

    // ---- Terrain tileset strip
    let g = scene.add.graphics();
    for (let mask = 0; mask < 16; mask++) groundTile(g, mask * TILE, mask);
    spikeTile(g, FRAME_SPIKE * TILE);
    brickTile(g, FRAME_BRICK * TILE);
    g.generateTexture('tiles', FRAME_COUNT * TILE, TILE);
    g.destroy();

    // ---- Swap box: gold block with swap arrows
    g = scene.add.graphics();
    const line = 0x2a1004, mark = 0x8a3c00;
    px(g, 0, line, 0, 0, 16, 16);
    px(g, 0, 0xf8b800, 1, 1, 14, 14);
    px(g, 0, 0xfce08c, 1, 1, 14, 1); px(g, 0, 0xfce08c, 1, 1, 1, 14);
    [[2, 2], [13, 2], [2, 13], [13, 13]].forEach(([x, y]) => px(g, 0, mark, x, y, 1, 1));
    px(g, 0, mark, 4, 5, 6, 1); px(g, 0, mark, 9, 4, 1, 3); px(g, 0, mark, 10, 5, 1, 1);
    px(g, 0, mark, 6, 10, 6, 1); px(g, 0, mark, 6, 9, 1, 3); px(g, 0, mark, 5, 10, 1, 1);
    g.generateTexture('box', 32, 32);
    g.clear();

    // ---- Checker (finish gate / HUD)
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

    // ---- Clouds (parallax, tiles both ways)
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

    // ---- Particles
    g.fillStyle(0xfcfcfc).fillRect(0, 0, 4, 4);
    g.generateTexture('spark', 4, 4);
    g.clear();
    g.fillStyle(0xfcfcfc).fillCircle(6, 6, 6);
    g.generateTexture('dust', 12, 12);
    g.destroy();
}
