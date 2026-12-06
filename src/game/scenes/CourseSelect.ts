import { Scene } from 'phaser';
import { CHARACTERS } from '../../shared/characters';
import { MENU_W } from '../../shared/constants';
import { coursesFor } from '../../shared/level';
import { formatTime, GameMode } from '../../shared/sim';
import { LOCAL_KEYMAPS, SOLO_KEYMAP } from '../input/keymaps';
import { LocalSession } from '../session/LocalSession';
import { myLook } from '../shop/wardrobe';
import { bestTime } from '../storage/bestTimes';
import { getProfile } from '../storage/profile';
import { backdrop, label } from '../ui/backdrop';
import { MenuList } from '../ui/MenuList';

export interface CourseSelectData { mode: GameMode; }

const randomSeed = () => (Math.random() * 2 ** 31) >>> 0;

/** Build a local session for the chosen options (also used for rematches). */
export function makeLocalSession(mode: GameMode, levelId: string, seed: number) {
    if (mode === 'single') {
        const profile = getProfile();
        return new LocalSession('single', levelId, seed, [{ name: profile.name, character: profile.character, skin: myLook(profile.character), keys: SOLO_KEYMAP }]);
    }
    return new LocalSession('local', levelId, seed, LOCAL_KEYMAPS.map((keys, i) => ({
        name: CHARACTERS[i].name, character: CHARACTERS[i].id, skin: myLook(CHARACTERS[i].id), keys,
    })));
}

/** Pick a course, then start. */
export class CourseSelect extends Scene {
    /** last chosen course, per mode (the lists are ordered differently) */
    private chosen: Partial<Record<GameMode, number>> = {};

    constructor() { super('CourseSelect'); }

    create(data: CourseSelectData) {
        const mode = data.mode;
        const LEVELS = coursesFor(mode);
        const index = () => this.chosen[mode] ?? 0;
        const cx = MENU_W / 2;
        backdrop(this, mode === 'single' ? 'SINGLEPLAYER' : 'LOCAL MULTIPLAYER');
        const info = label(this, cx, 470, '', 14, '#fce060');
        const refresh = () => {
            const lvl = LEVELS[index()];
            const best = mode === 'single' && !lvl.random ? bestTime(lvl.id, 0) : null;
            info.setText(best !== null ? `BEST: ${formatTime(best)}` : '');
        };

        const items = [
            {
                kind: 'choice' as const, label: 'COURSE', value: () => LEVELS[index()].name.toUpperCase(),
                hint: () => LEVELS[index()].description,
                change: (d: -1 | 1) => { this.chosen[mode] = (index() + d + LEVELS.length) % LEVELS.length; refresh(); },
            },
            {
                kind: 'button' as const, label: 'START', action: () => {
                    const levelId = LEVELS[index()].id;
                    const again = (seed: number) => makeLocalSession(mode, levelId, seed);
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
