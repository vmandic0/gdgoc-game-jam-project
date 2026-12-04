import { Scene } from 'phaser';

/**
 * The built-in placeholder runner, drawn from pixel strings in any colour. Produces a sprite
 * sheet texture with the same layout a real sprite sheet would have:
 * frame 0 idle, 1-2 run, 3 jump, 4 wall slide (wall on the right).
 */

export const PIXEL_FRAME_W = 26;
export const PIXEL_FRAME_H = 40;
export const PIXEL_ANIMS = {
    idle: { frames: [0] },
    run: { frames: [1, 2], fps: 10 },
    jump: { frames: [3] },
    fall: { frames: [3] },
    wall: { frames: [4] },
};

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

export function generatePixelRunner(scene: Scene, key: string, main: number) {
    const dark = darken(main);
    const palette: Record<string, number> = {
        C: main, B: main, S: 0xfcb890, H: 0x5c3010, E: 0x000000, W: 0xfcfcfc, P: 0x2c3c7c, K: 0x5c2c00, D: dark,
    };
    const frames = [
        [...TOP, ...LEGS.idle], [...TOP, ...LEGS.run0], [...TOP, ...LEGS.run1], [...TOP, ...LEGS.jump], WALL,
    ];
    const scale = 2;
    const g = scene.add.graphics();
    frames.forEach((rows, f) => rows.forEach((row, y) => [...row].forEach((ch, x) => {
        const c = palette[ch];
        if (c !== undefined) g.fillStyle(c, 1).fillRect(f * PIXEL_FRAME_W + x * scale, y * scale, scale, scale);
    })));
    g.generateTexture(key, PIXEL_FRAME_W * frames.length, PIXEL_FRAME_H);
    g.destroy();
    const tex = scene.textures.get(key);
    frames.forEach((_, f) => tex.add(f, 0, f * PIXEL_FRAME_W, 0, PIXEL_FRAME_W, PIXEL_FRAME_H));
}

function darken(c: number) {
    const r = (c >> 16) & 255, g = (c >> 8) & 255, b = c & 255;
    return ((r * 0.55) << 16) | ((g * 0.55) << 8) | (b * 0.55);
}
