import { Scene } from 'phaser';
import { CHARACTERS } from '../../shared/characters';
import { MAX_PLAYERS, VIEW_W } from '../../shared/constants';
import { LEVELS } from '../../shared/level';
import { formatTime, GameMode } from '../../shared/sim';
import { LOCAL_KEYMAPS, SOLO_KEYMAP } from '../input/keymaps';
import { LocalSession } from '../session/LocalSession';
import { bestTime } from '../storage/bestTimes';
import { getProfile } from '../storage/profile';
import { backdrop, label } from '../ui/backdrop';
import { MenuList } from '../ui/MenuList';

export interface CourseSelectData { mode: GameMode; }

const randomSeed = () => (Math.random() * 2 ** 31) >>> 0;

/** Build a local session for the chosen options (also used for rematches). */
export function makeLocalSession(mode: GameMode, levelId: string, seed: number, playerCount: number) {
    if (mode === 'single') {
        const profile = getProfile();
        return new LocalSession('single', levelId, seed, [{ name: profile.name, character: profile.character, keys: SOLO_KEYMAP }]);
    }
    return new LocalSession('local', levelId, seed, Array.from({ length: playerCount }, (_, i) => ({
        name: CHARACTERS[i].name, character: CHARACTERS[i].id, keys: LOCAL_KEYMAPS[i],
    })));
}

/** Pick a course (and player count for local versus), then start. */
export class CourseSelect extends Scene {
    private levelIndex = 0;
    private players = 2;

    constructor() { super('CourseSelect'); }

    create(data: CourseSelectData) {
        const mode = data.mode;
        const cx = VIEW_W / 2;
        backdrop(this, mode === 'single' ? 'TIME TRIAL' : 'LOCAL VERSUS');
        const info = label(this, cx, 470, '', 12);
        const keys = label(this, cx, 600, '', 10);

        const refresh = () => {
            const lvl = LEVELS[this.levelIndex];
            const best = !lvl.random ? bestTime(lvl.id, 0) : null;
            info.setText(lvl.description + (mode === 'single' && best !== null ? `\n\nBEST: ${formatTime(best)}` : ''));
            keys.setText(mode === 'single'
                ? SOLO_KEYMAP.label
                : LOCAL_KEYMAPS.slice(0, this.players).map((k, i) => `${CHARACTERS[i].name.toUpperCase()}: ${k.label}`).join('\n'));
        };

        const items = [
            {
                kind: 'choice' as const, label: 'COURSE', value: () => LEVELS[this.levelIndex].name.toUpperCase(),
                change: (d: -1 | 1) => { this.levelIndex = (this.levelIndex + d + LEVELS.length) % LEVELS.length; refresh(); },
            },
            ...(mode === 'local' ? [{
                kind: 'choice' as const, label: 'PLAYERS', value: () => String(this.players),
                change: (d: -1 | 1) => { this.players = 2 + ((this.players - 2 + d + MAX_PLAYERS - 1) % (MAX_PLAYERS - 1)); refresh(); },
            }] : []),
            {
                kind: 'button' as const, label: 'START', action: () => {
                    const levelId = LEVELS[this.levelIndex].id;
                    const players = mode === 'single' ? 1 : this.players;
                    const again = (seed: number) => makeLocalSession(mode, levelId, seed, players);
                    this.scene.start('Game', { session: again(randomSeed()), again });
                },
            },
            { kind: 'button' as const, label: 'BACK', action: () => this.scene.start('MainMenu') },
        ];
        const menu = new MenuList(this, items, { x: cx, y: 230, spacing: 52, size: 22, onBack: () => this.scene.start('MainMenu') });
        menu.select(items.length - 2);
        refresh();
    }
}
