import { Scene } from 'phaser';
import { TILE } from '../shared/constants';

// Original retro (NES-era style) pixel art, generated at boot so there are no asset files.
// Everything is drawn on a 16x16 grid and scaled 2x. Replace with sprite sheets any time:
// keep the same texture keys / tileset frame order and nothing else has to change.

export const FONT = '"Press Start 2P", monospace';
export const SKY = 0x5c94fc;

export const PLAYER_COLORS = [
    { main: 0xd82800, dark: 0x881400 },
    { main: 0x00a800, dark: 0x005800 },
];

/** Tileset frame indices (see Game.ts for how tiles map to frames). */
export const FRAME = {
    groundTop: 0, groundFill: 1, brick: 2, hard: 3,
    pipeTopL: 4, pipeTopR: 5, pipeL: 6, pipeR: 7,
} as const;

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
};

type G = Phaser.GameObjects.Graphics;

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

/** Fill rect in 2px "art pixels" relative to a tile origin. */
const px = (g: G, ox: number, c: number, x: number, y: number, w: number, h: number) =>
    g.fillStyle(c, 1).fillRect(ox + x * 2, y * 2, w * 2, h * 2);

function groundTile(g: G, ox: number, top: boolean) {
    const base = top ? 0xd07030 : 0xb05a24, light = 0xffc080, dark = 0x6a2808, line = 0x2a1004;
    px(g, ox, base, 0, 0, 16, 16);
    px(g, ox, light, 0, 0, 16, 1); px(g, ox, light, 0, 0, 1, 16);
    px(g, ox, dark, 0, 15, 16, 1); px(g, ox, dark, 15, 0, 1, 16);
    if (top) px(g, ox, line, 0, 0, 16, 1);
    // cracks / grain
    px(g, ox, dark, 3, 4, 3, 1); px(g, ox, dark, 6, 5, 1, 2);
    px(g, ox, dark, 10, 9, 1, 3); px(g, ox, dark, 11, 12, 3, 1);
    px(g, ox, light, 4, 10, 2, 1); px(g, ox, light, 12, 3, 2, 1);
}

function brickTile(g: G, ox: number) {
    const mortar = 0x2a1004, base = 0xc0501c, hi = 0xf89058;
    px(g, ox, mortar, 0, 0, 16, 16);
    for (let row = 0; row < 4; row++) {
        const y = row * 4;
        const off = row % 2 ? 4 : 0;
        for (let bx = -off; bx < 16; bx += 8) {
            const x0 = Math.max(0, bx), x1 = Math.min(16, bx + 7);
            if (x1 <= x0) continue;
            px(g, ox, base, x0, y + 1, x1 - x0, 3);
            px(g, ox, hi, x0, y + 1, x1 - x0, 1);
        }
    }
}

function hardTile(g: G, ox: number) {
    const base = 0xb0581c, light = 0xffc080, dark = 0x4a1804, line = 0x2a1004;
    px(g, ox, line, 0, 0, 16, 16);
    px(g, ox, base, 1, 1, 14, 14);
    px(g, ox, light, 1, 1, 14, 2); px(g, ox, light, 1, 1, 2, 14);
    px(g, ox, dark, 1, 13, 14, 2); px(g, ox, dark, 13, 1, 2, 14);
    px(g, ox, dark, 5, 5, 6, 1); px(g, ox, dark, 5, 5, 1, 6);
    px(g, ox, light, 6, 10, 5, 1); px(g, ox, light, 10, 6, 1, 5);
}

function pipeTile(g: G, ox: number, right: boolean, top: boolean) {
    const black = 0x0a2a0a, dark = 0x1e7a1e, base = 0x3cbc3c, light = 0xa8f0a0;
    // Body: inset 2 art-px from the outer edges of the 2-tile pipe
    const body = (y0: number, h: number) => {
        if (!right) {
            px(g, ox, black, 2, y0, 1, h); px(g, ox, base, 3, y0, 13, h);
            px(g, ox, light, 5, y0, 3, h); px(g, ox, light, 10, y0, 1, h);
        } else {
            px(g, ox, base, 0, y0, 13, h); px(g, ox, dark, 6, y0, 2, h);
            px(g, ox, dark, 9, y0, 4, h); px(g, ox, black, 13, y0, 1, h);
        }
    };
    if (!top) { body(0, 16); return; }
    // Rim
    px(g, ox, black, 0, 0, 16, 9);
    if (!right) {
        px(g, ox, base, 1, 1, 15, 7); px(g, ox, light, 3, 1, 3, 7); px(g, ox, light, 8, 1, 1, 7);
    } else {
        px(g, ox, base, 0, 1, 15, 7); px(g, ox, dark, 5, 1, 2, 7); px(g, ox, dark, 9, 1, 5, 7);
    }
    body(9, 7);
}

function boxTexture(scene: Scene, key: string, fill: number) {
    const g = scene.add.graphics();
    const line = 0x2a1004, light = 0xfce08c, mark = 0x8a3c00;
    px(g, 0, line, 0, 0, 16, 16);
    px(g, 0, fill, 1, 1, 14, 14);
    px(g, 0, light, 1, 1, 14, 1); px(g, 0, light, 1, 1, 1, 14);
    [[2, 2], [13, 2], [2, 13], [13, 13]].forEach(([x, y]) => px(g, 0, mark, x, y, 1, 1));
    // swap arrows: -> on top, <- below
    px(g, 0, mark, 4, 5, 6, 1); px(g, 0, mark, 9, 4, 1, 3); px(g, 0, mark, 10, 5, 1, 1);
    px(g, 0, mark, 6, 10, 6, 1); px(g, 0, mark, 6, 9, 1, 3); px(g, 0, mark, 5, 10, 1, 1);
    g.generateTexture(key, 32, 32);
    g.destroy();
}

export function generateTextures(scene: Scene) {
    // ---- Runners: p0_run0, p0_run1, p0_jump, p1_...
    PLAYER_COLORS.forEach((col, i) => {
        const palette = {
            C: col.main, B: col.main, S: 0xfcb890, H: 0x5c3010, E: 0x000000,
            W: 0xfcfcfc, P: 0x2c3c7c, K: 0x5c2c00,
        };
        for (const frame of Object.keys(LEGS)) {
            drawPixels(scene, `p${i}_${frame}`, [...TOP, ...LEGS[frame]], palette, 2);
        }
    });

    // ---- Tileset strip (frame order = FRAME)
    let g = scene.add.graphics();
    groundTile(g, FRAME.groundTop * TILE, true);
    groundTile(g, FRAME.groundFill * TILE, false);
    brickTile(g, FRAME.brick * TILE);
    hardTile(g, FRAME.hard * TILE);
    pipeTile(g, FRAME.pipeTopL * TILE, false, true);
    pipeTile(g, FRAME.pipeTopR * TILE, true, true);
    pipeTile(g, FRAME.pipeL * TILE, false, false);
    pipeTile(g, FRAME.pipeR * TILE, true, false);
    g.generateTexture('tiles', 8 * TILE, TILE);
    g.destroy();

    boxTexture(scene, 'box', 0xf8b800);
    boxTexture(scene, 'box_dim', 0xd08800);

    // ---- Checker (finish flag / HUD)
    g = scene.add.graphics();
    g.fillStyle(0xfcfcfc).fillRect(0, 0, 16, 16);
    g.fillStyle(0x000000).fillRect(0, 0, 8, 8).fillRect(8, 8, 8, 8);
    g.generateTexture('checker', 16, 16);
    g.clear();

    // ---- Bush (decoration on ground)
    const outline = 0x003800;
    g.fillStyle(outline);
    g.fillCircle(16, 22, 14); g.fillCircle(32, 16, 16); g.fillCircle(48, 22, 14);
    g.fillRect(2, 22, 60, 10);
    g.fillStyle(0x38b818);
    g.fillCircle(16, 22, 12); g.fillCircle(32, 16, 14); g.fillCircle(48, 22, 12);
    g.fillRect(4, 22, 56, 10);
    g.fillStyle(0x88e858).fillRect(26, 8, 4, 4).fillRect(12, 16, 4, 2);
    g.generateTexture('bush', 64, 32);
    g.clear();

    // ---- Far hills (parallax strip, 512 wide so it tiles)
    const hill = (cx: number, w: number, h: number) => {
        g.fillStyle(0x003800).fillEllipse(cx, 220, w + 6, h * 2 + 6);
        g.fillStyle(0x00a844).fillEllipse(cx, 220, w, h * 2);
        g.fillStyle(0x006828);
        g.fillRect(cx - 14, 220 - h * 0.55, 6, 14); g.fillRect(cx + 10, 220 - h * 0.35, 6, 14);
    };
    hill(120, 230, 150);
    hill(380, 300, 95);
    g.generateTexture('hills', 512, 220);
    g.clear();

    // ---- Clouds (parallax strip)
    const cloud = (x: number, y: number, s: number) => {
        g.fillStyle(0x000000);
        g.fillCircle(x, y, 20 * s + 3); g.fillCircle(x + 26 * s, y - 10 * s, 24 * s + 3); g.fillCircle(x + 52 * s, y, 20 * s + 3);
        g.fillStyle(0xfcfcfc);
        g.fillCircle(x, y, 20 * s); g.fillCircle(x + 26 * s, y - 10 * s, 24 * s); g.fillCircle(x + 52 * s, y, 20 * s);
        g.fillStyle(0xa8e4fc).fillRect(x - 8 * s, y + 10 * s, 68 * s, 6 * s);
    };
    cloud(60, 70, 1);
    cloud(330, 110, 0.8);
    g.generateTexture('clouds', 512, 150);
    g.destroy();
}
