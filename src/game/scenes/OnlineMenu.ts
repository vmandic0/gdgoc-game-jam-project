import { Scene } from 'phaser';
import { CHARACTERS, characterById } from '../../shared/characters';
import { VIEW_W } from '../../shared/constants';
import { isValidRoomCode, ROOM_CODE_LENGTH, ServerMsg } from '../../shared/net';
import { net } from '../net/NetClient';
import { getProfile, setProfile } from '../storage/profile';
import { backdrop, label } from '../ui/backdrop';
import { MenuList } from '../ui/MenuList';

/** Name, character, and create-or-join a room by code. */
export class OnlineMenu extends Scene {
    private code = '';
    private busy = false;

    constructor() { super('OnlineMenu'); }

    create(data: { message?: string }) {
        const cx = VIEW_W / 2;
        this.busy = false;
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
        const profile = () => getProfile();
        const name = () => profile().name || characterById(profile().character).name;

        new MenuList(this, [
            {
                kind: 'text', label: 'NAME', value: () => profile().name, set: v => setProfile({ name: v }),
                maxLength: 12, allowed: /^[A-Za-z0-9_-]$/, upper: true,
            },
            {
                kind: 'choice', label: 'CHARACTER', value: () => characterById(profile().character).name.toUpperCase(),
                change: d => {
                    const i = CHARACTERS.findIndex(c => c.id === profile().character);
                    setProfile({ character: CHARACTERS[(i + d + CHARACTERS.length) % CHARACTERS.length].id });
                },
            },
            { kind: 'button', label: 'CREATE ROOM', action: () => go(() => net.create(name(), profile().character)) },
            {
                kind: 'text', label: 'ROOM CODE', value: () => this.code, set: v => { this.code = v; },
                maxLength: ROOM_CODE_LENGTH, allowed: /^[A-Za-z0-9]$/, upper: true,
                onEnter: () => { if (isValidRoomCode(this.code)) go(() => net.join(this.code, name(), profile().character)); },
            },
            {
                kind: 'button', label: 'JOIN ROOM', enabled: () => isValidRoomCode(this.code),
                action: () => go(() => net.join(this.code, name(), profile().character)),
            },
            { kind: 'button', label: 'BACK', action: back },
        ], { x: cx, y: 230, spacing: 52, size: 22, onBack: back });
        label(this, cx, 540, 'Create a room and tell your friends the code, or type theirs and join.', 12);
    }
}

export type LobbyMsg = Extract<ServerMsg, { t: 'lobby' }>;
