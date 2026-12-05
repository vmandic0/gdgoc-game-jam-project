import { Scene } from 'phaser';
import { MENU_W } from '../../shared/constants';
import { formatTime } from '../../shared/sim';
import { label } from '../ui/backdrop';
import { account, fetchBoard, Row, submitScore } from './api';

const WHITE = '#fcfcfc', MINE = '#fce060';
const LINE = 23;

/**
 * Sends the run (if there is one) and draws the course's top 10, plus your row if you're
 * further down. Starts at height `y`.
 */
export async function showLeaderboard(scene: Scene, levelId: string, ticks: number | null, y: number) {
    let gone = false;
    scene.events.once('shutdown', () => { gone = true; });
    const x = MENU_W / 2;
    const line = (i: number, text: string, color = WHITE, size = 14) => label(scene, x, y + i * LINE, text, size, color);
    const status = line(1, 'LOADING LEADERBOARD...');

    let failed = false;
    if (ticks !== null) await submitScore(levelId, ticks).catch(e => { failed = true; console.warn('leaderboard:', e); });
    const board = await fetchBoard(levelId).catch(e => { console.warn('leaderboard:', e); return null; });
    if (gone) return;
    if (!board) { status.setText("CAN'T REACH THE LEADERBOARD"); return; }
    status.destroy();

    const row = (r: Row) => `${`${r.rank}.`.padEnd(5)}${r.name.padEnd(14)}${formatTime(r.ticks).padStart(8)}`;
    line(0, 'LEADERBOARD', MINE, 16);
    board.top.forEach((r, i) => line(i + 1, row(r), r.mine ? MINE : WHITE));
    let n = board.top.length + 1;
    if (!board.top.length) line(n++, 'NO TIMES YET');
    if (board.me) line(n++, row(board.me), MINE);
    const note = !account() ? 'SET A NAME AND PIN IN OPTIONS TO ENTER' : failed ? 'YOUR TIME COULD NOT BE SAVED' : '';
    if (note) line(n, note, WHITE, 10);
}
