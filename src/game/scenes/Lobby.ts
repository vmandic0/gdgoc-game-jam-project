import { GameObjects, Scene } from 'phaser';
import { characterById } from '../../shared/characters';
import { MAX_PLAYERS, VIEW_W } from '../../shared/constants';
import { levelEntry, LEVELS } from '../../shared/level';
import { characterAnim, characterTexture } from '../assets/characterArt';
import { net } from '../net/NetClient';
import { OnlineSession } from '../session/OnlineSession';
import { backdrop, label } from '../ui/backdrop';
import { MenuList } from '../ui/MenuList';
import type { LobbyMsg } from './OnlineMenu';
import { hex } from '../view/RunnerView';

/** Waiting room: shows the code and who's in; the host picks the course and starts. */
export class Lobby extends Scene {
    private lobby: LobbyMsg;
    private slots: { sprite: GameObjects.Sprite; name: GameObjects.Text }[] = [];
    private info: GameObjects.Text;
    private menu: MenuList | null = null;

    constructor() { super('Lobby'); }

    create(data: { lobby: LobbyMsg }) {
        this.lobby = data.lobby;
        const cx = VIEW_W / 2;
        backdrop(this, `ROOM ${this.lobby.code}`, 48);
        label(this, cx, 170, 'Tell your friends this code', 12);

        this.slots = Array.from({ length: MAX_PLAYERS }, (_, i) => {
            const x = cx + (i - (MAX_PLAYERS - 1) / 2) * 220;
            return {
                sprite: this.add.sprite(x, 330, characterTexture('red')).setScale(2.5).setOrigin(0.5, 1),
                name: label(this, x, 360, '', 14),
            };
        });
        this.info = label(this, cx, 650, '', 12);

        const offs = [
            net.on('lobby', m => { this.lobby = m; this.render(); }),
            net.on('error', m => this.info.setText(m.message).setColor('#ff8080')),
            net.on('start', m => {
                const session = new OnlineSession(net, m.levelId, m.seed, m.you, m.players);
                this.scene.start('Game', { session });
            }),
            net.onClose(reason => this.scene.start('OnlineMenu', { message: reason })),
        ];
        this.events.once('shutdown', () => offs.forEach(o => o()));
        this.render();
    }

    private get isHost() { return this.lobby.you === this.lobby.host; }

    private leave() {
        net.disconnect();
        this.scene.start('OnlineMenu');
    }

    private render() {
        const l = this.lobby;
        this.slots.forEach((slot, i) => {
            const p = l.players[i];
            if (!p) { slot.sprite.setVisible(false); slot.name.setText('waiting...').setColor('#7c7c7c'); return; }
            slot.sprite.setVisible(true).play(characterAnim(p.character, 'idle'), true);
            const tags = [i === l.host ? 'HOST' : '', i === l.you ? 'YOU' : ''].filter(Boolean).join(' ');
            slot.name.setText(`${p.name.toUpperCase()}\n${tags}`).setColor(hex(characterById(p.character).color));
        });

        const keep = this.menu?.selectedIndex;
        this.menu?.destroy();
        this.children.list.filter(o => o.getData('menu')).forEach(o => o.destroy());
        const before = new Set(this.children.list);
        const cx = VIEW_W / 2;
        if (this.isHost) {
            this.menu = new MenuList(this, [
                {
                    kind: 'choice', label: 'COURSE', value: () => levelEntry(this.lobby.levelId).name.toUpperCase(),
                    change: d => {
                        const i = LEVELS.findIndex(x => x.id === this.lobby.levelId);
                        net.send({ t: 'setLevel', levelId: LEVELS[(i + d + LEVELS.length) % LEVELS.length].id });
                    },
                },
                { kind: 'button', label: 'START RACE', enabled: () => l.players.length >= 2, action: () => net.send({ t: 'start' }) },
                { kind: 'button', label: 'LEAVE', action: () => this.leave() },
            ], { x: cx, y: 460, spacing: 50, size: 20, onBack: () => this.leave() });
            this.menu.select(keep ?? (l.players.length >= 2 ? 1 : 0));
            this.info.setText(l.players.length < 2 ? 'Waiting for at least one more player...' : `${l.players.length} players ready`).setColor('#fcfcfc');
        } else {
            this.menu = new MenuList(this, [
                { kind: 'button', label: 'LEAVE', action: () => this.leave() },
            ], { x: cx, y: 560, size: 20, onBack: () => this.leave() });
            label(this, cx, 460, `COURSE: ${levelEntry(l.levelId).name.toUpperCase()}\n\nWaiting for the host to start...`, 14);
            this.info.setText('');
        }
        this.children.list.filter(o => !before.has(o)).forEach(o => o.setData('menu', true));
    }
}
