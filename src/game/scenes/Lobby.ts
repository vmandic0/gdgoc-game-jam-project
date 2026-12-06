import { GameObjects, Scene } from 'phaser';
import { characterById } from '../../shared/characters';
import { MAX_PLAYERS, MENU_W } from '../../shared/constants';
import { levelEntry, LEVELS } from '../../shared/level';
import { characterAnim, characterTexture } from '../assets/characterArt';
import { powerUpTexture } from '../assets/powerupArt';
import { account, idToken } from '../leaderboard/api';
import { net } from '../net/NetClient';
import { OnlineSession } from '../session/OnlineSession';
import { worn } from '../shop/wardrobe';
import { backdrop, label } from '../ui/backdrop';
import { confirmDialog, Dialog, dialog } from '../ui/dialog';
import { MenuList } from '../ui/MenuList';
import type { LobbyMsg } from './OnlineMenu';
import { hex } from '../view/RunnerView';

interface Slot { sprite: GameObjects.Sprite; name: GameObjects.Text; swap: GameObjects.Image; }

/**
 * Waiting room: shows the code and who's in; the host picks the course and starts.
 * Click the icon above another runner to ask them to trade characters.
 */
export class Lobby extends Scene {
    private lobby: LobbyMsg;
    private slots: Slot[] = [];
    private info: GameObjects.Text;
    private swapNote: GameObjects.Text;
    private menu: MenuList | null = null;
    private popup: Dialog | null = null;

    constructor() { super('Lobby'); }

    create(data: { lobby: LobbyMsg }) {
        this.lobby = data.lobby;
        this.menu = null;
        this.popup = null;
        const cx = MENU_W / 2;
        backdrop(this, `ROOM ${this.lobby.code}`, 48);
        label(this, cx, 170, 'Tell your friends this code', 12);

        this.slots = Array.from({ length: MAX_PLAYERS }, (_, i) => {
            const x = cx + (i - (MAX_PLAYERS - 1) / 2) * 220;
            const swap = this.add.image(x, 208, powerUpTexture('swap')).setInteractive({ useHandCursor: true });
            swap.on('pointerover', () => swap.setScale(1.25));
            swap.on('pointerout', () => swap.setScale(1));
            swap.on('pointerdown', () => {
                this.say('Swap request sent...', '#fcfcfc');
                net.send({ t: 'swapRequest', target: i });
            });
            return {
                sprite: this.add.sprite(x, 330, characterTexture('red')).setScale(1.6).setOrigin(0.5, 1),
                name: label(this, x, 360, '', 14),
                swap,
            };
        });
        this.swapNote = label(this, cx, 405, '', 12);
        this.info = label(this, cx, 680, '', 12);

        const offs = [
            net.on('lobby', m => { this.lobby = m; this.render(); }),
            net.on('error', m => this.info.setText(m.message).setColor('#ff8080')),
            net.on('start', m => {
                const session = new OnlineSession(net, m.levelId, m.seed, m.you, m.players, m.zone);
                // A swap that was still open when the race began counts as declined: say so.
                const note = this.swapNote.text.startsWith('Race started') ? this.swapNote.text : undefined;
                this.scene.start('Game', { session, notice: note });
            }),
            net.on('swapAsk', m => this.askSwap(m.name, m.character)),
            net.on('swapCancel', () => this.closePopup()),
            net.on('swapResult', m => this.say(m.message, m.ok ? '#80ff80' : '#ff8080')),
            net.onClose(reason => this.scene.start('OnlineMenu', { message: reason })),
        ];
        this.events.once('shutdown', () => offs.forEach(o => o()));
        this.render();
        void this.wearSkins();
    }

    /** Show others the skins you wear (the server checks you own them). */
    private async wearSkins() {
        const a = account();
        if (!a || !worn().length) return;
        try { net.send({ t: 'wear', token: await idToken(a), skins: worn() }); }
        catch (e) { console.warn('shop:', e); }
    }

    private get isHost() { return this.lobby.you === this.lobby.host; }

    private say(message: string, color: string) { this.swapNote.setText(message).setColor(color); }

    private closePopup() { this.popup?.close(); this.popup = null; }

    private askSwap(name: string, character: string) {
        this.closePopup();
        const reply = (accept: boolean) => () => { this.closePopup(); net.send({ t: 'swapReply', accept }); };
        this.popup = dialog(this, `${name.toUpperCase()} WANTS TO SWAP\n\nYOU WOULD GET ${characterById(character).name.toUpperCase()}`, [
            { kind: 'button', label: 'ACCEPT', action: reply(true) },
            { kind: 'button', label: 'DECLINE', action: reply(false) },
        ], reply(false));
    }

    private leave() {
        this.closePopup();
        this.popup = confirmDialog(this, 'LEAVE THE ROOM?', () => {
            net.disconnect();
            this.scene.start('OnlineMenu');
        }, () => { this.popup = null; });
    }

    private render() {
        const l = this.lobby;
        this.slots.forEach((slot, i) => {
            const p = l.players[i];
            slot.swap.setVisible(!!p && i !== l.you && p.connected);
            if (!p) { slot.sprite.setVisible(false); slot.name.setText('waiting...').setColor('#7c7c7c'); return; }
            slot.sprite.setVisible(true).play(characterAnim(p.skin ?? p.character, 'idle'), true);
            const tags = [i === l.host ? 'HOST' : '', i === l.you ? 'YOU' : ''].filter(Boolean).join(' ');
            slot.name.setText(`${p.name.toUpperCase()}\n${tags}`).setColor(hex(characterById(p.character).color));
        });

        const keep = this.menu?.selectedIndex;
        this.menu?.destroy();
        this.children.list.filter(o => o.getData('menu')).forEach(o => o.destroy());
        const before = new Set(this.children.list);
        const cx = MENU_W / 2;
        const hint = () => levelEntry(this.lobby.levelId).description;
        const leave = () => this.leave();
        if (this.isHost) {
            this.menu = new MenuList(this, [
                {
                    kind: 'choice', label: 'COURSE', value: () => levelEntry(this.lobby.levelId).name.toUpperCase(), hint,
                    change: d => {
                        const i = LEVELS.findIndex(x => x.id === this.lobby.levelId);
                        net.send({ t: 'setLevel', levelId: LEVELS[(i + d + LEVELS.length) % LEVELS.length].id });
                    },
                },
                {
                    kind: 'choice', label: 'DEATH ZONE', value: () => (this.lobby.zone ? 'ON' : 'OFF'),
                    hint: () => 'ON: fall a screen behind the leader and you are out. OFF: only spikes knock you out.',
                    change: () => net.send({ t: 'setZone', on: !this.lobby.zone }),
                },
                { kind: 'button', label: 'START RACE', enabled: () => l.players.length >= 2, action: () => net.send({ t: 'start' }) },
                { kind: 'button', label: 'LEAVE', action: leave },
            ], { x: cx, y: 460, spacing: 46, size: 20, onBack: leave });
            this.menu.select(keep ?? (l.players.length >= 2 ? 2 : 0));
            this.info.setText(l.players.length < 2 ? 'Waiting for at least one more player...' : `${l.players.length} players ready`).setColor('#fcfcfc');
        } else {
            this.menu = new MenuList(this, [
                // Read only: just shows the course (hover for its description).
                { kind: 'button', label: `COURSE: ${levelEntry(l.levelId).name.toUpperCase()}`, hint, action: () => {} },
                { kind: 'button', label: `DEATH ZONE: ${l.zone ? 'ON' : 'OFF'}`, action: () => {} },
                { kind: 'button', label: 'LEAVE', action: leave },
            ], { x: cx, y: 460, spacing: 46, size: 20, onBack: leave });
            this.menu.select(2);
            label(this, cx, 620, 'Waiting for the host to start...', 14);
            this.info.setText('');
        }
        this.children.list.filter(o => !before.has(o)).forEach(o => o.setData('menu', true));
    }
}
