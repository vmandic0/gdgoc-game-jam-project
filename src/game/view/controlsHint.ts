import { GameObjects, Scene } from 'phaser';
import { PLAYER_H, PLAYER_W } from '../../shared/constants';
import type { Level } from '../../shared/level';
import type { GameMode } from '../../shared/sim';
import { FONT } from '../assets/generated';
import { isTouchDevice } from '../input/touch';
import type { CameraRig } from './CameraRig';

/** A key on the panel: an arrow direction or a label printed on the cap. */
type Cap = 'up' | 'down' | 'left' | 'right' | string;
interface Layout { up: Cap; left: Cap; down: Cap; right: Cap; item: Cap; }

/** Single player and online: the arrows and E (WASD works too, but one clear set is enough). */
const SOLO: Layout = { up: 'up', left: 'left', down: 'down', right: 'right', item: 'E' };
/** Local versus: each player's own keys, see input/keymaps.ts. */
const LOCAL: Layout[] = [
    { up: 'W', left: 'A', down: 'S', right: 'D', item: 'E' },
    { up: 'up', left: 'left', down: 'down', right: 'right', item: 'SPACE' },
];

const KEY = 34, GAP = 5;
/** Panel height: two rows of keys plus the labels above and below. */
const PANEL_H = 2 * KEY + GAP + 62;

/**
 * The controls, drawn into the world just past the start line: readable during the countdown
 * without shouting, and left behind there once the race moves on (they don't follow the camera).
 * In local versus each view shows its own player's keys. Phones have on-screen buttons instead.
 */
export function showControls(scene: Scene, rig: CameraRig, level: Level, mode: GameMode, locals: number[]) {
    if (isTouchDevice() && mode !== 'local') return;
    const spawn = level.spawns[0];
    // Right of the start, low: its bottom a little above the feet of the lowest runner, so
    // every view sees it (the top view of split screen as well as the bottom one).
    const feet = Math.max(...level.spawns.map(s => s.y)) + PLAYER_H;
    const x = spawn.x + PLAYER_W / 2 + 240, y = feet - 30 - PANEL_H / 2;
    const layouts = mode === 'local' && locals.length > 1 ? locals.map((_, k) => LOCAL[k] ?? SOLO) : [SOLO];
    layouts.forEach((layout, k) => {
        const panel = drawPanel(scene, x, y, layout);
        if (layouts.length > 1) rig.onlyFor(locals[k], panel);
        // A gentle bob so it catches the eye during the countdown.
        scene.tweens.add({ targets: panel, y: y - 4, duration: 900, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    });
}

function drawPanel(scene: Scene, x: number, y: number, l: Layout) {
    const parts: GameObjects.GameObject[] = [];
    const g = scene.add.graphics();
    parts.push(g);
    const W = 3 * KEY + 2 * GAP + 28 + Math.max(KEY, capWidth(l.item)) + 30, H = PANEL_H;
    g.fillStyle(0x101828, 0.55).fillRoundedRect(-W / 2, -H / 2, W, H, 10);
    g.lineStyle(2, 0xfcfcfc, 0.35).strokeRoundedRect(-W / 2, -H / 2, W, H, 10);

    const label = (lx: number, ly: number, text: string, color = '#fcfcfc') => {
        parts.push(scene.add.text(lx, ly, text, {
            fontFamily: FONT, fontSize: 8, color, stroke: '#000000', strokeThickness: 3,
        }).setOrigin(0.5));
    };

    // Arrow cluster on the left, the item key on the right.
    const left = -W / 2 + 14 + KEY / 2, top = -H / 2 + 24 + KEY / 2;
    const col = (i: number) => left + i * (KEY + GAP), row = (j: number) => top + j * (KEY + GAP);
    label(col(1), -H / 2 + 12, 'JUMP', '#fce060');
    cap(scene, g, parts, col(1), row(0), l.up);
    cap(scene, g, parts, col(0), row(1), l.left);
    cap(scene, g, parts, col(1), row(1), l.down);
    cap(scene, g, parts, col(2), row(1), l.right);
    label(col(0), row(1) + KEY / 2 + 13, 'RUN');
    label(col(1), row(1) + KEY / 2 + 13, 'SLIDE');
    label(col(2), row(1) + KEY / 2 + 13, 'RUN');

    const ix = W / 2 - 15 - Math.max(KEY, capWidth(l.item)) / 2;
    cap(scene, g, parts, ix, row(1), l.item);
    label(ix, row(1) + KEY / 2 + 13, 'ITEM', '#fce060');

    return scene.add.container(x, y, parts).setDepth(40).setAlpha(0.85);
}

const capWidth = (c: Cap) => (c.length > 1 && !['up', 'down', 'left', 'right'].includes(c) ? 18 + c.length * 10 : KEY);

/** One keycap: dark face, light rim, a darker lip at the bottom, and its arrow or letter. */
function cap(scene: Scene, g: GameObjects.Graphics, parts: GameObjects.GameObject[], cx: number, cy: number, c: Cap) {
    const w = capWidth(c), h = KEY;
    g.fillStyle(0x4c4c4c, 0.8).fillRoundedRect(cx - w / 2, cy - h / 2 + 3, w, h, 6);
    g.fillStyle(0x2c2c2c, 0.85).fillRoundedRect(cx - w / 2, cy - h / 2, w, h - 2, 6);
    g.lineStyle(2, 0xdcdcdc, 0.6).strokeRoundedRect(cx - w / 2, cy - h / 2, w, h - 2, 6);
    const a = 8;
    g.fillStyle(0xdcdcdc, 0.9);
    switch (c) {
        case 'up': g.fillTriangle(cx, cy - a, cx - a, cy + a * 0.7, cx + a, cy + a * 0.7); break;
        case 'down': g.fillTriangle(cx, cy + a, cx - a, cy - a * 0.7, cx + a, cy - a * 0.7); break;
        case 'left': g.fillTriangle(cx - a, cy, cx + a * 0.7, cy - a, cx + a * 0.7, cy + a); break;
        case 'right': g.fillTriangle(cx + a, cy, cx - a * 0.7, cy - a, cx - a * 0.7, cy + a); break;
        default:
            parts.push(scene.add.text(cx, cy - 1, c, {
                fontFamily: FONT, fontSize: c.length > 1 ? 9 : 13, color: '#dcdcdc',
            }).setOrigin(0.5));
    }
}
