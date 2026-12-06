import { Scene } from 'phaser';
import { CHARACTERS, characterById } from '../../shared/characters';
import { MENU_W } from '../../shared/constants';
import { changeMasterVolume, sfx } from '../audio';
import { toggleFullscreen } from '../fullscreen';
import { account, claimName, forgetAccount, leaderboardEnabled, PIN_LENGTH } from '../leaderboard/api';
import { getProfile, setProfile } from '../storage/profile';
import { getVolume, VOLUME_STEPS } from '../storage/settings';
import { backdrop, label } from '../ui/backdrop';
import { MenuItem, MenuList } from '../ui/MenuList';

/**
 * Options screen: name, character, sound volume, fullscreen. Add settings here as needed. With the online
 * leaderboard on, a name has to be saved with a PIN, so nobody can take someone else's.
 */
export class Options extends Scene {
    constructor() { super('Options'); }

    create() {
        const cx = MENU_W / 2;
        backdrop(this, 'OPTIONS');
        const back = () => this.scene.start('MainMenu');
        let draft = getProfile().name, pin = '', busy = false, message = '';
        let status: Phaser.GameObjects.Text | null = null;
        const reserved = () => !!draft && account()?.name === draft && getProfile().name === draft;
        const showStatus = () => status?.setText(message || (reserved()
            ? 'THIS NAME IS RESERVED FOR YOU'
            : `TYPE A NAME AND A ${PIN_LENGTH} DIGIT PIN, THEN SAVE.\nTHE PIN GETS YOUR NAME BACK ON ANOTHER COMPUTER.`));

        const saveName = async () => {
            if (busy) return;
            if (!draft) {
                forgetAccount();
                setProfile({ name: '' });
                message = 'NAME CLEARED';
            } else if (pin.length !== PIN_LENGTH) {
                message = `THE PIN IS ${PIN_LENGTH} DIGITS`;
            } else {
                busy = true;
                message = 'SAVING...';
                showStatus();
                const name = draft;
                const error = await claimName(name, pin);
                busy = false;
                if (!error) setProfile({ name });
                if (!this.scene.isActive()) return;
                message = error ?? 'NAME SAVED!';
                if (!error) pin = '';
            }
            menu.refresh();
            showStatus();
        };

        const name: MenuItem = {
            kind: 'text', label: 'NAME', value: () => (leaderboardEnabled ? draft : getProfile().name),
            set: v => {
                if (!leaderboardEnabled) return setProfile({ name: v });
                draft = v; message = ''; showStatus();
            },
            maxLength: 12, allowed: /^[A-Za-z0-9_-]$/, upper: true,
        };
        const pinItems: MenuItem[] = [
            {
                kind: 'text', label: 'PIN', value: () => pin, set: v => { pin = v; message = ''; showStatus(); },
                maxLength: PIN_LENGTH, allowed: /^[0-9]$/, mask: true, onEnter: () => void saveName(),
            },
            { kind: 'button', label: 'SAVE NAME', action: () => void saveName() },
        ];
        const menu = new MenuList(this, [
            name,
            ...(leaderboardEnabled ? pinItems : []),
            {
                kind: 'choice', label: 'CHARACTER', value: () => characterById(getProfile().character).name.toUpperCase(),
                change: d => {
                    const i = CHARACTERS.findIndex(c => c.id === getProfile().character);
                    setProfile({ character: CHARACTERS[(i + d + CHARACTERS.length) % CHARACTERS.length].id });
                },
            },
            {
                kind: 'choice', label: 'SOUND',
                value: () => {
                    const v = getVolume();
                    return v === 0 ? 'OFF' : `${'|'.repeat(v)}${'.'.repeat(VOLUME_STEPS - v)} ${v}`;
                },
                change: d => {
                    // RIGHT / ENTER at 10 wraps to 0, so ENTER alone can cycle it too.
                    const v = getVolume();
                    changeMasterVolume(this, d > 0 && v === VOLUME_STEPS ? -VOLUME_STEPS : d);
                    sfx(this, 'select');
                },
                hint: () => 'LEFT / RIGHT: 0 (OFF) TO 10',
            },
            { kind: 'button', label: 'TOGGLE FULLSCREEN', action: () => toggleFullscreen() },
            { kind: 'button', label: 'BACK', action: back },
        ], { x: cx, y: 230, spacing: 52, size: 22, onBack: back });

        if (leaderboardEnabled) {
            status = label(this, cx, 580, '', 12, '#fce060');
            showStatus();
        }
        label(this, cx, 640, 'Name and character are used in single player and online.', 12);
    }
}
