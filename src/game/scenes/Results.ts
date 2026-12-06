import { Scene } from 'phaser';
import { characterById } from '../../shared/characters';
import { MENU_W } from '../../shared/constants';
import { levelEntry } from '../../shared/level';
import { formatTime, GameMode, PlayerState, standings } from '../../shared/sim';
import { leaderboardEnabled } from '../leaderboard/api';
import { showLeaderboard } from '../leaderboard/view';
import { sfx } from '../audio';
import { net } from '../net/NetClient';
import type { MatchSession } from '../session/MatchSession';
import { bestTime, submitTime } from '../storage/bestTimes';
import { backdrop, label } from '../ui/backdrop';
import { blink } from '../ui/blink';
import { confirmDialog } from '../ui/dialog';
import { MenuList, MenuItem } from '../ui/MenuList';
import { characterTexture } from '../assets/characterArt';
import { hex, PLACE_NAMES } from '../view/RunnerView';

export interface ResultsData {
    mode: GameMode;
    levelId: string;
    seed: number;
    winner: number;
    reason: string;
    players: Pick<PlayerState, 'name' | 'character' | 'skin' | 'finishTick' | 'alive' | 'progress' | 'outTick'>[];
    raceTicks: number;
    again?: (seed: number) => MatchSession;
}

const randomSeed = () => (Math.random() * 2 ** 31) >>> 0;
/** Podium steps by place: where (from the centre), how tall, what colour. */
const STEPS = [
    { dx: 0, h: 170, color: 0xf0c020 },
    { dx: -200, h: 125, color: 0xb8c0c8 },
    { dx: 200, h: 90, color: 0xc07838 },
    { dx: 400, h: 60, color: 0x707880 },
];
const BASE_Y = 520, STEP_W = 180;

export class Results extends Scene {
    constructor() { super('Results'); }

    create(d: ResultsData) {
        const cx = MENU_W / 2;
        const random = levelEntry(d.levelId).random;
        const single = d.mode === 'single';
        // Fixed courses in single player have an online leaderboard under the result.
        const board = single && !random && leaderboardEnabled;

        if (single) {
            const finished = d.winner === 0;
            backdrop(this, finished ? 'FINISHED!' : 'RUN OVER');
            const top = board ? 165 : 220;
            if (finished) {
                const prevBest = bestTime(d.levelId, d.seed);
                const record = submitTime(d.levelId, d.seed, d.raceTicks);
                label(this, cx, top, `TIME  ${formatTime(d.raceTicks)}`, board ? 24 : 32, '#fce060');
                const y = top + (board ? 36 : 60);
                if (record && prevBest !== null) {
                    // Beat the old best: blink it, with how much faster.
                    const gain = ((prevBest - d.raceTicks) / 60).toFixed(2);
                    blink(this, label(this, cx, y, `NEW BEST!  -${gain}S`, board ? 16 : 24, '#fce060'));
                    if (!board) label(this, cx, y + 40, `OLD BEST  ${formatTime(prevBest)}`, 14, '#bcbcbc');
                } else {
                    label(this, cx, y, record ? 'FIRST CLEAR!' : `BEST  ${formatTime(prevBest!)}`, board ? 14 : 18);
                }
            } else {
                label(this, cx, board ? top : 240, d.reason, 18);
            }
            if (board) void showLeaderboard(this, d.levelId, finished ? d.raceTicks : null, 250);
        } else {
            const w = d.players[d.winner];
            backdrop(this, w ? `${w.name.toUpperCase()} WINS!` : 'NO WINNER');
            label(this, cx, 175, d.reason, 14);
            this.podium(d);
        }

        const items: MenuItem[] = [];
        if (d.mode === 'online') {
            const offs = [
                net.on('lobby', m => { if (!m.inMatch) this.scene.start('Lobby', { lobby: m }); }),
                net.onClose(reason => this.scene.start('MainMenu', { message: reason })),
            ];
            this.events.once('shutdown', () => offs.forEach(o => o()));
            // Only the host can take everyone back; the server ignores everyone else.
            items.push({ kind: 'button', label: 'BACK TO LOBBY (HOST)', action: () => net.send({ t: 'backToLobby' }) });
            items.push({
                kind: 'button', label: 'LEAVE',
                action: () => confirmDialog(this, 'LEAVE THE ROOM?', () => { net.disconnect(); this.scene.start('MainMenu'); }),
            });
            label(this, cx, 700, 'Waiting for the host...', 10);
        } else {
            const play = (seed: number) => this.scene.start('Game', { session: d.again!(seed), again: d.again });
            if (single && random) {
                items.push({ kind: 'button', label: 'RETRY SAME COURSE', action: () => play(d.seed) });
                items.push({ kind: 'button', label: 'NEW COURSE', action: () => play(randomSeed()) });
            } else {
                items.push({ kind: 'button', label: single ? 'RETRY' : 'REMATCH', action: () => play(random ? randomSeed() : d.seed) });
            }
            items.push({ kind: 'button', label: 'MENU', action: () => this.scene.start('MainMenu') });
        }
        const versus = !single;
        new MenuList(this, items, versus ? { x: cx, y: 580, spacing: 42, size: 18 } : { x: cx, y: board ? 600 : 500, spacing: 50, size: 20 });
    }

    /**
     * Versus: everyone on a podium by place (finishers by time, then whoever was still running,
     * then the knocked out: the first one out is last). Steps rise from the lowest place up,
     * then the winner gets a cheer.
     */
    private podium(d: ResultsData) {
        const cx = MENU_W / 2;
        const order = standings(d.players);
        order.forEach((i, place) => {
            const p = d.players[i], step = STEPS[place];
            if (!step) return;
            const x = cx + step.dx + (order.length === 2 ? 100 : order.length > 3 ? -100 : 0);
            const delay = (order.length - 1 - place) * 350;
            const color = hex(characterById(p.character).color);

            const block = this.add.rectangle(x, BASE_Y, STEP_W, step.h, step.color).setOrigin(0.5, 1)
                .setStrokeStyle(4, 0x000000).setScale(1, 0);
            const num = label(this, x, BASE_Y - step.h + 34, PLACE_NAMES[place], place === 0 ? 28 : 22).setAlpha(0);
            const time = p.finishTick >= 0 ? formatTime(p.finishTick) : !p.alive ? 'OUT' : i === d.winner ? '-' : 'DNF';
            const timeText = label(this, x, BASE_Y - step.h + 76, time, 12).setAlpha(0);
            const top = BASE_Y - step.h;
            const runner = this.add.image(x, top - 300, characterTexture(p.skin ?? p.character), 0).setOrigin(0.5, 1).setScale(1.6).setAlpha(0);
            const name = label(this, x, top - 112, p.name.toUpperCase(), 12, color).setAlpha(0);

            this.tweens.add({ targets: block, scaleY: 1, delay, duration: 380, ease: 'Back.out' });
            this.tweens.add({ targets: [num, timeText], alpha: 1, delay: delay + 250, duration: 200 });
            this.tweens.add({
                targets: runner, y: top, alpha: 1, delay: delay + 300, duration: 420, ease: 'Bounce.out',
                onComplete: () => {
                    name.setAlpha(1);
                    if (place !== 0) return;
                    sfx(this, 'win');
                    this.confetti(x, top - 60);
                    // The winner keeps hopping.
                    this.tweens.add({ targets: runner, y: top - 26, duration: 260, yoyo: true, repeat: -1, repeatDelay: 500, ease: 'Quad.out' });
                },
            });
        });
    }

    private confetti(x: number, y: number) {
        const colors = [0xfce060, 0xff5a5a, 0x5ad0ff, 0x7cf07c, 0xff8cf0, 0xfcfcfc];
        for (let k = 0; k < 60; k++) {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.6, v = 140 + Math.random() * 260;
            const c = this.add.rectangle(x, y, 8, 12, colors[k % colors.length]).setAngle(Math.random() * 180);
            this.tweens.add({
                targets: c, x: x + Math.cos(a) * v, y: y + Math.sin(a) * v + 260, angle: c.angle + 720,
                alpha: 0, duration: 1400 + Math.random() * 700, ease: 'Sine.out', onComplete: () => c.destroy(),
            });
        }
    }
}
