import { GameObjects, Scene } from 'phaser';
import { PLAYER_W } from '../../shared/constants';
import type { Level } from '../../shared/level';
import type { GameMode } from '../../shared/sim';
import { FONT } from '../assets/generated';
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

const KEY = 46, GAP = 6;

/**
 * The controls, drawn into the world just past the start line: big and clear during the
 * countdown, and left behind there once the race moves on (they don't follow the camera).
 * In local versus each view shows its own player's keys.
 */
export function showControls(scene: Scene, rig: CameraRig, level: Level, mode: GameMode, locals: number[]) {
    const spawn = level.spawns[0];
    // Right of the start, a little above head height of the top runner.
    const x = spawn.x + PLAYER_W / 2 + 260, y = Math.min(...level.spawns.map(s => s.y)) - 170;
    const layouts = mode === 'local' && locals.length > 1 ? locals.map((_, k) => LOCAL[k] ?? SOLO) : [SOLO];
    layouts.forEach((layout, k) => {
        const panel = drawPanel(scene, x, y, layout);
        if (layouts.length > 1) rig.onlyFor(locals[k], panel);
        // A gentle bob so it catches the eye during the countdown.
        scene.tweens.add({ targets: panel, y: y - 6, duration: 700, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
    });
}

function drawPanel(scene: Scene, x: number, y: number, l: Layout) {
    const parts: GameObjects.GameObject[] = [];
    const g = scene.add.graphics();
    parts.push(g);
    const W = 3 * KEY + 2 * GAP + 40 + Math.max(KEY, capWidth(l.item)) + 40, H = 2 * KEY + GAP + 96;
    g.fillStyle(0x101828, 0.9).fillRoundedRect(-W / 2, -H / 2, W, H, 14);
    g.lineStyle(3, 0xfcfcfc, 0.8).strokeRoundedRect(-W / 2, -H / 2, W, H, 14);

    const label = (lx: number, ly: number, text: string, color = '#fcfcfc') => {
        parts.push(scene.add.text(lx, ly, text, {
            fontFamily: FONT, fontSize: 11, color, stroke: '#000000', strokeThickness: 4,
        }).setOrigin(0.5));
    };

    // Arrow cluster on the left, the item key on the right.
    const left = -W / 2 + 20 + KEY / 2, top = -H / 2 + 34 + KEY / 2;
    const col = (i: number) => left + i * (KEY + GAP), row = (j: number) => top + j * (KEY + GAP);
    label(col(1), -H / 2 + 18, 'JUMP', '#fce060');
    cap(scene, g, parts, col(1), row(0), l.up);
    cap(scene, g, parts, col(0), row(1), l.left);
    cap(scene, g, parts, col(1), row(1), l.down);
    cap(scene, g, parts, col(2), row(1), l.right);
    label(col(0), row(1) + KEY / 2 + 16, 'RUN');
    label(col(1), row(1) + KEY / 2 + 16, 'SLIDE');
    label(col(2), row(1) + KEY / 2 + 16, 'RUN');

    const ix = W / 2 - 20 - Math.max(KEY, capWidth(l.item)) / 2;
    cap(scene, g, parts, ix, row(1), l.item);
    label(ix, row(1) + KEY / 2 + 16, 'ITEM', '#fce060');

    return scene.add.container(x, y, parts).setDepth(40);
}

const capWidth = (c: Cap) => (c.length > 1 && !['up', 'down', 'left', 'right'].includes(c) ? 24 + c.length * 13 : KEY);

/** One keycap: dark face, light rim, a darker lip at the bottom, and its arrow or letter. */
function cap(scene: Scene, g: GameObjects.Graphics, parts: GameObjects.GameObject[], cx: number, cy: number, c: Cap) {
    const w = capWidth(c), h = KEY;
    g.fillStyle(0x6c6c6c).fillRoundedRect(cx - w / 2, cy - h / 2 + 4, w, h, 7);
    g.fillStyle(0x2c2c2c).fillRoundedRect(cx - w / 2, cy - h / 2, w, h - 2, 7);
    g.lineStyle(3, 0xfcfcfc).strokeRoundedRect(cx - w / 2, cy - h / 2, w, h - 2, 7);
    const a = 11;
    g.fillStyle(0xfcfcfc);
    switch (c) {
        case 'up': g.fillTriangle(cx, cy - a, cx - a, cy + a * 0.7, cx + a, cy + a * 0.7); break;
        case 'down': g.fillTriangle(cx, cy + a, cx - a, cy - a * 0.7, cx + a, cy - a * 0.7); break;
        case 'left': g.fillTriangle(cx - a, cy, cx + a * 0.7, cy - a, cx + a * 0.7, cy + a); break;
        case 'right': g.fillTriangle(cx + a, cy, cx - a * 0.7, cy - a, cx - a * 0.7, cy + a); break;
        default:
            parts.push(scene.add.text(cx, cy - 1, c, {
                fontFamily: FONT, fontSize: c.length > 1 ? 12 : 18, color: '#fcfcfc',
            }).setOrigin(0.5));
    }
}
