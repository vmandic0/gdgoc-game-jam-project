import { Scene } from 'phaser';
import { characterById } from '../../shared/characters';
import { MENU_W } from '../../shared/constants';
import { isValidRoomCode, ROOM_CODE_LENGTH, ServerMsg } from '../../shared/net';
import { net } from '../net/NetClient';
import { getProfile } from '../storage/profile';
import { backdrop, label } from '../ui/backdrop';
import { MenuList } from '../ui/MenuList';

/** Create a room, or join one by its code. */
export class OnlineMenu extends Scene {
    private code = '';
    private busy = false;

    constructor() { super('OnlineMenu'); }

    create(data: { message?: string }) {
        const cx = MENU_W / 2;
        this.busy = false;
        this.code = '';
        backdrop(this, 'ONLINE');
        const status = label(this, cx, 600, data?.message ?? '', 14, data?.message ? '#ff8080' : '#fcfcfc');
        const back = () => { net.disconnect(); this.scene.start('MainMenu'); };

        const offs: (() => void)[] = [];
        this.events.once('shutdown', () => offs.forEach(o => o()));
        offs.push(net.on('lobby', m => this.scene.start('Lobby', { lobby: m })));
        offs.push(net.on('error', m => { this.busy = false; status.setText(m.message).setColor('#ff8080'); }));

        const go = async (action: () => void) => {
            if (this.busy) return;
            this.busy = true;
            status.setText('Connecting...').setColor('#fcfcfc');
            try {
                await net.connect();
                action();
            } catch (e) {
                this.busy = false;
                status.setText(`${(e as Error).message}\nIs the server running?`).setColor('#ff8080');
            }
        };
        // Name and character come from Options.
        const profile = getProfile();
        const name = profile.name || characterById(profile.character).name;
        const join = () => {
            if (isValidRoomCode(this.code)) go(() => net.join(this.code, name, profile.character));
            else status.setText(`Type the ${ROOM_CODE_LENGTH}-character room code, then press ENTER.`).setColor('#ff8080');
        };

        new MenuList(this, [
            { kind: 'button', label: 'CREATE ROOM', action: () => go(() => net.create(name, profile.character)) },
            {
                kind: 'text', label: 'JOIN ROOM', value: () => this.code, set: v => { this.code = v; },
                maxLength: ROOM_CODE_LENGTH, allowed: /^[A-Za-z0-9]$/, upper: true, onEnter: join,
            },
            { kind: 'button', label: 'BACK', action: back },
        ], { x: cx, y: 280, spacing: 60, size: 24, onBack: back });
    }
}

export type LobbyMsg = Extract<ServerMsg, { t: 'lobby' }>;
