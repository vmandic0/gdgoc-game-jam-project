import { Scene } from 'phaser';
import { characterById } from '../../shared/characters';
import { MENU_W } from '../../shared/constants';
import { levelEntry } from '../../shared/level';
import { formatTime, GameMode } from '../../shared/sim';
import { net } from '../net/NetClient';
import type { MatchSession } from '../session/MatchSession';
import { bestTime, submitTime } from '../storage/bestTimes';
import { backdrop, label } from '../ui/backdrop';
import { MenuList, MenuItem } from '../ui/MenuList';
import { hex } from '../view/RunnerView';

export interface ResultsData {
    mode: GameMode;
    levelId: string;
    seed: number;
    winner: number;
    reason: string;
    players: { name: string; character: string; finishTick: number; alive: boolean }[];
    raceTicks: number;
    again?: (seed: number) => MatchSession;
}

const randomSeed = () => (Math.random() * 2 ** 31) >>> 0;

export class Results extends Scene {
    constructor() { super('Results'); }

    create(d: ResultsData) {
        const cx = MENU_W / 2;
        const random = levelEntry(d.levelId).random;
        const single = d.mode === 'single';

        if (single) {
            const finished = d.winner === 0;
            backdrop(this, finished ? 'FINISHED!' : 'RUN OVER');
            if (finished) {
                const prevBest = bestTime(d.levelId, d.seed);
                const record = submitTime(d.levelId, d.seed, d.raceTicks);
                label(this, cx, 220, `TIME  ${formatTime(d.raceTicks)}`, 32, '#fce060');
                label(this, cx, 280, record ? (prevBest === null ? 'FIRST CLEAR!' : 'NEW BEST!') : `BEST  ${formatTime(prevBest!)}`, 18);
            } else {
                label(this, cx, 240, d.reason, 18);
            }
        } else {
            const w = d.players[d.winner];
            backdrop(this, w ? `${w.name.toUpperCase()} WINS!` : 'NO WINNER');
            label(this, cx, 200, d.reason, 14);
            d.players.forEach((p, i) => {
                const status = i === d.winner ? 'WINNER' : p.finishTick >= 0 ? formatTime(p.finishTick) : p.alive ? '-' : 'OUT';
                label(this, cx, 260 + i * 36, `${p.name.toUpperCase().padEnd(12)} ${status}`, 16, hex(characterById(p.character).color));
            });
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
            items.push({ kind: 'button', label: 'LEAVE', action: () => { net.disconnect(); this.scene.start('MainMenu'); } });
            label(this, cx, 680, 'Waiting for the host...', 10);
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
        new MenuList(this, items, { x: cx, y: 460, spacing: 50, size: 20 });
    }
}
