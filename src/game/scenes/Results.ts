import { Scene } from 'phaser';
import { characterById } from '../../shared/characters';
import { MENU_W } from '../../shared/constants';
import { levelEntry } from '../../shared/level';
import { formatTime, GameMode, PlayerState, standings } from '../../shared/sim';
import { leaderboardEnabled } from '../leaderboard/api';
import { showLeaderboard } from '../leaderboard/view';
import { net } from '../net/NetClient';
import type { MatchSession } from '../session/MatchSession';
import { bestTime, submitTime } from '../storage/bestTimes';
import { backdrop, label } from '../ui/backdrop';
import { blink } from '../ui/blink';
import { confirmDialog } from '../ui/dialog';
import { MenuList, MenuItem } from '../ui/MenuList';
import { hex } from '../view/RunnerView';

export interface ResultsData {
    mode: GameMode;
    levelId: string;
    seed: number;
    winner: number;
    reason: string;
    players: Pick<PlayerState, 'name' | 'character' | 'finishTick' | 'alive' | 'progress' | 'outTick'>[];
    raceTicks: number;
    again?: (seed: number) => MatchSession;
}

const randomSeed = () => (Math.random() * 2 ** 31) >>> 0;
const PLACES = ['1ST', '2ND', '3RD', '4TH'];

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
            label(this, cx, 200, d.reason, 14);
            const row = (place: string, name: string, time: string) => `${place.padEnd(6)}${name.padEnd(14)}${time.padStart(8)}`;
            label(this, cx, 255, row('PLACE', 'NAME', 'TIME'), 16, '#fce060');
            standings(d.players).forEach((i, place) => {
                const p = d.players[i];
                const time = p.finishTick >= 0 ? formatTime(p.finishTick) : !p.alive ? 'OUT' : i === d.winner ? '-' : 'DNF';
                label(this, cx, 295 + place * 36, row(PLACES[place], p.name.toUpperCase(), time), 16, hex(characterById(p.character).color));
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
            items.push({
                kind: 'button', label: 'LEAVE',
                action: () => confirmDialog(this, 'LEAVE THE ROOM?', () => { net.disconnect(); this.scene.start('MainMenu'); }),
            });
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
        new MenuList(this, items, { x: cx, y: board ? 600 : 500, spacing: 50, size: 20 });
    }
}
