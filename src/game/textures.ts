import { Scene } from 'phaser';
import { TILE } from '../shared/constants';

// Art is generated at boot (no asset files). The look takes cues from Dustforce:
// flat colours, an autumn palette, solid terrain with bright top surfaces and
// hard-edged drop shadows. Keep the texture keys / frame order to swap in real art.

export const FONT = '"Press Start 2P", monospace';

export const PLAYER_COLORS = [
    { main: 0xe0483c, dark: 0x8a2420 },
    { main: 0x3cb878, dark: 0x1e6a44 },
];

export const PALETTE = {
    skyTop: 0xf3d9a4, skyBottom: 0xd9866a,
    dirt: 0x3b2a2f, dirtDark: 0x2e2026, side: 0x5c3f3e, ceiling: 0x1f1519,
    grass: 0xe58a2e, grassDark: 0xa8581f, leaf: 0xf4b54a,
    spike: 0xe8e0d6, spikeShade: 0x9c948c,
};

/** Tileset frames: 0..15 = solid tile by "which sides face air" mask, then extras. */
export const MASK_UP = 1, MASK_RIGHT = 2, MASK_DOWN = 4, MASK_LEFT = 8;
export const FRAME_SPIKE = 16;
export const FRAME_DIRT_ALT = 17;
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

function solidTile(g: Phaser.GameObjects.Graphics, ox: number, mask: number, alt: boolean) {
    const P = PALETTE;
    g.fillStyle(P.dirt).fillRect(ox, 0, TILE, TILE);
    if (alt) {
        g.fillStyle(P.dirtDark);
        g.fillRect(ox + 6, 8, 8, 4); g.fillRect(ox + 18, 20, 10, 4); g.fillRect(ox + 4, 24, 4, 4);
    }
    if (mask & MASK_LEFT) g.fillStyle(P.side).fillRect(ox, 0, 4, TILE);
    if (mask & MASK_RIGHT) g.fillStyle(P.side).fillRect(ox + TILE - 4, 0, 4, TILE);
    if (mask & MASK_DOWN) {
        g.fillStyle(P.ceiling).fillRect(ox, TILE - 5, TILE, 5);
        g.fillRect(ox + 7, TILE - 8, 3, 3); g.fillRect(ox + 21, TILE - 9, 2, 4);
    }
    if (mask & MASK_UP) {
        g.fillStyle(P.grassDark).fillRect(ox, 0, TILE, 9);
        g.fillStyle(P.grass).fillRect(ox, 0, TILE, 5);
        g.fillStyle(P.leaf).fillRect(ox + 5, 1, 3, 2).fillRect(ox + 19, 2, 4, 2);
        g.fillStyle(P.grassDark).fillRect(ox + 11, 9, 2, 3).fillRect(ox + 26, 9, 2, 2);
    }
}

function spikeTile(g: Phaser.GameObjects.Graphics, ox: number) {
    const P = PALETTE;
    g.fillStyle(P.ceiling).fillRect(ox, TILE - 8, TILE, 8);
    for (let k = 0; k < 4; k++) {
        const x = ox + k * 8;
        g.fillStyle(P.spikeShade).fillTriangle(x, TILE - 6, x + 8, TILE - 6, x + 4, 8);
        g.fillStyle(P.spike).fillTriangle(x, TILE - 6, x + 4, TILE - 6, x + 4, 8);
    }
}

export function generateTextures(scene: Scene) {
    // ---- Runners
    PLAYER_COLORS.forEach((col, i) => {
        const palette = {
            C: col.main, B: col.main, S: 0xf8c8a0, H: 0x4a2a18, E: 0x111111,
            W: 0xf8f0e0, P: 0x2a2440, K: 0x1a1420,
        };
        for (const frame of Object.keys(LEGS)) {
            drawPixels(scene, `p${i}_${frame}`, [...TOP, ...LEGS[frame]], palette, 2);
        }
    });

    // ---- Terrain tileset strip
    let g = scene.add.graphics();
    for (let mask = 0; mask < 16; mask++) solidTile(g, mask * TILE, mask, false);
    spikeTile(g, FRAME_SPIKE * TILE);
    solidTile(g, FRAME_DIRT_ALT * TILE, 0, true);
    g.generateTexture('tiles', FRAME_COUNT * TILE, TILE);
    g.destroy();

    // ---- Swap box
    g = scene.add.graphics();
    g.fillStyle(0x2a1e24).fillRoundedRect(0, 0, 32, 32, 6);
    g.fillStyle(0xf4b54a).fillRoundedRect(3, 3, 26, 26, 4);
    g.fillStyle(0x2a1e24);
    g.fillRect(8, 10, 12, 3); g.fillTriangle(20, 6, 20, 17, 26, 11.5);
    g.fillRect(12, 19, 12, 3); g.fillTriangle(12, 15, 12, 26, 6, 20.5);
    g.generateTexture('box', 32, 32);
    g.clear();

    // ---- Finish banner checker
    g.fillStyle(0xf8f0e0).fillRect(0, 0, 16, 16);
    g.fillStyle(0x1a1420).fillRect(0, 0, 8, 8).fillRect(8, 8, 8, 8);
    g.generateTexture('checker', 16, 16);
    g.clear();

    // ---- Background: distant tree trunks (tiles both ways)
    g.fillStyle(0xc2735c, 0.55);
    [[30, 26], [150, 40], [260, 18], [380, 34], [470, 22]].forEach(([x, w]) => g.fillRect(x, 0, w, 512));
    g.fillStyle(0xb0604e, 0.5);
    [[90, 14], [210, 22], [330, 12], [430, 16]].forEach(([x, w]) => g.fillRect(x, 0, w, 512));
    g.generateTexture('trees', 512, 512);
    g.clear();

    // ---- Background: canopy leaves clusters
    g.fillStyle(0xe0a050, 0.35);
    [[60, 80, 70], [300, 40, 90], [200, 300, 60], [440, 380, 80], [120, 460, 50]].forEach(([x, y, r]) => g.fillCircle(x, y, r));
    g.generateTexture('canopy', 512, 512);
    g.clear();

    // ---- Particles
    g.fillStyle(0xf8f0e0).fillCircle(6, 6, 6);
    g.generateTexture('dust', 12, 12);
    g.clear();
    g.fillStyle(PALETTE.grass).fillEllipse(6, 4, 12, 7);
    g.fillStyle(PALETTE.grassDark).fillRect(5, 3, 2, 2);
    g.generateTexture('leaf', 12, 8);
    g.destroy();
}
