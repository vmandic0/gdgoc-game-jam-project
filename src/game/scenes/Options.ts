import { Scene } from 'phaser';
import { CHARACTERS, characterById } from '../../shared/characters';
import { VIEW_W } from '../../shared/constants';
import { toggleFullscreen } from '../fullscreen';
import { getProfile, setProfile } from '../storage/profile';
import { backdrop, label } from '../ui/backdrop';
import { MenuList } from '../ui/MenuList';

/** Placeholder options screen: name, character, fullscreen. Add settings here as needed. */
export class Options extends Scene {
    constructor() { super('Options'); }

    create() {
        const cx = VIEW_W / 2;
        backdrop(this, 'OPTIONS');
        const back = () => this.scene.start('MainMenu');
        new MenuList(this, [
            {
                kind: 'text', label: 'NAME', value: () => getProfile().name, set: v => setProfile({ name: v }),
                maxLength: 12, allowed: /^[A-Za-z0-9_-]$/, upper: true,
            },
            {
                kind: 'choice', label: 'CHARACTER', value: () => characterById(getProfile().character).name.toUpperCase(),
                change: d => {
                    const i = CHARACTERS.findIndex(c => c.id === getProfile().character);
                    setProfile({ character: CHARACTERS[(i + d + CHARACTERS.length) % CHARACTERS.length].id });
                },
            },
            { kind: 'button', label: 'TOGGLE FULLSCREEN', action: () => toggleFullscreen() },
            { kind: 'button', label: 'BACK', action: back },
        ], { x: cx, y: 260, spacing: 56, size: 22, onBack: back });
        label(this, cx, 560, 'Name and character are used in single player and online.\nMore options (sound, controls) can go here later.', 12);
    }
}
