import { GameObjects, Math as PMath, Scene } from 'phaser';
import { MENU_W, TICK_RATE, VIEW_H, VIEW_W } from '../../shared/constants';
import { characterById } from '../../shared/characters';
import { powerUp } from '../../shared/powerups';
import { formatTime, MatchState } from '../../shared/sim';
import { FONT } from '../assets/generated';
import { characterTexture } from '../assets/characterArt';
import { powerUpTexture } from '../assets/powerupArt';
import { blink } from '../ui/blink';
import { sfx } from '../audio';

/** HUD sizes are written for the menu size and scaled up to the race view. */
const S = VIEW_W / MENU_W;
const BAR_W = 600 * S;
const text = (scene: Scene, x: number, y: number, size: number, color = '#fcfcfc') =>
    scene.add.text(x, y, '', { fontFamily: FONT, fontSize: size * S, color, stroke: '#000000', strokeThickness: Math.max(4, size / 6) * S, align: 'center' })
        .setDepth(1000);

/** An item slot for one locally controlled player, in the top corner of their view. */
class ItemSlot {
    readonly icon: GameObjects.Image;
    readonly label: GameObjects.Text;
    readonly effectBar: GameObjects.Rectangle;
    constructor(scene: Scene, top: number, color: number, readonly player: number) {
        const x = 56 * S, size = 72 * S;
        scene.add.rectangle(x, top + 56 * S, size, size, 0x000000, 0.45).setStrokeStyle(5 * S, color);
        this.icon = scene.add.image(x, top + 56 * S, powerUpTexture('speed')).setScale(1.7 * S).setVisible(false);
        this.label = text(scene, 14 * S, top + 100 * S, 14).setOrigin(0, 0);
        this.effectBar = scene.add.rectangle(x - size / 2, top + 126 * S, size, 7 * S, color).setOrigin(0, 0.5);
    }
}

/** Screen-space overlay (drawn in its own scene, unzoomed): progress bar, items, timer, countdown, banners. */
export class Hud {
    private markers: GameObjects.Image[] = [];
    private slots: ItemSlot[] = [];
    private countdown: GameObjects.Text;
    private banner: GameObjects.Text;
    private timer: GameObjects.Text;
    /** per player on this machine, at the bottom of their view: spectating hints */
    private notes: { player: number; text: GameObjects.Text; keys: string }[];
    private flash: GameObjects.Rectangle;
    private shown = '';
    private toastText: GameObjects.Text;

    constructor(
        private scene: Scene, state: MatchState, private levelNodes: number, localPlayers: number[],
        private bestTicks: number | null, spectateKeys: string[],
    ) {
        const barX = VIEW_W / 2 - BAR_W / 2;
        scene.add.rectangle(barX, 24 * S, BAR_W, 8 * S, 0x000000, 0.5).setOrigin(0, 0.5);
        scene.add.image(barX + BAR_W + 6 * S, 24 * S, 'checker').setScale(S);
        this.markers = state.players.map((p, i) => scene.add.image(barX, 24 * S, characterTexture(p.skin ?? p.character), 0)
            .setScale(0.4 * S).setDepth(1001 + state.players.length - i));

        // Item slots: one per player on this machine, each in its own view.
        this.slots = localPlayers.map((pi, k) => new ItemSlot(scene, k * VIEW_H / localPlayers.length, colorOf(state, pi), pi));
        if (localPlayers.length > 1) scene.add.rectangle(0, VIEW_H / 2, VIEW_W, 6, 0x000000).setOrigin(0, 0.5);

        this.timer = text(scene, VIEW_W / 2, 44 * S, 16).setOrigin(0.5, 0);
        this.countdown = text(scene, VIEW_W / 2, VIEW_H / 2 - 120 * S, 96).setOrigin(0.5);
        this.banner = text(scene, VIEW_W / 2, VIEW_H / 2 - 120 * S, 48).setOrigin(0.5);
        const viewH = VIEW_H / localPlayers.length;
        this.notes = state.players.length > 1
            ? localPlayers.map((player, k) => ({ player, keys: spectateKeys[k] ?? 'LEFT / RIGHT', text: text(scene, VIEW_W / 2, (k + 1) * viewH - 40 * S, 12).setOrigin(0.5) }))
            : [];
        this.flash = scene.add.rectangle(0, 0, VIEW_W, VIEW_H, 0xffffff, 1).setOrigin(0).setAlpha(0).setDepth(999);
        this.toastText = text(scene, VIEW_W / 2, 110 * S, 14).setOrigin(0.5);
    }

    /** `watching(player)`: who that local player's view is showing, or null for themselves. */
    update(s: MatchState, watching: (player: number) => number | null) {
        if (s.phase === 'countdown') this.count(String(Math.ceil(s.countdown / TICK_RATE)));

        s.players.forEach((p, i) => {
            const progress = PMath.Clamp(p.progress / Math.max(1, this.levelNodes - 1), 0, 1);
            this.markers[i].x = VIEW_W / 2 - BAR_W / 2 + progress * BAR_W;
            this.markers[i].setAlpha(p.alive ? 1 : 0.35);
        });

        for (const slot of this.slots) {
            const p = s.players[slot.player];
            slot.icon.setVisible(p.item !== null);
            if (p.item) slot.icon.setTexture(powerUpTexture(p.item));
            slot.label.setText(p.item ? (powerUp(p.item)?.name ?? '').toUpperCase() : '');
            const e = p.effects[0];
            const def = e && powerUp(e.id);
            slot.effectBar.setVisible(!!def?.durationTicks).setScale(def?.durationTicks ? e.ticks / def.durationTicks : 0, 1);
        }

        const showTimer = s.players.length === 1 || s.phase !== 'countdown';
        const best = this.bestTicks !== null ? `\nBEST ${formatTime(this.bestTicks)}` : '';
        this.timer.setText(showTimer ? formatTime(s.raceTicks) + (s.players.length === 1 ? best : '') : '');

        const racing = s.players.some(p => p.alive && !p.finished);
        for (const n of this.notes) {
            const me = s.players[n.player], w = watching(n.player);
            const done = s.phase === 'running' && (!me.alive || me.finished);
            n.text.setText(!done ? ''
                : w !== null ? `< WATCHING ${s.players[w].name.toUpperCase()} >   (${n.keys})`
                : `${me.finished ? 'YOU FINISHED!' : 'YOU ARE OUT'}${racing ? `   ${n.keys}: WATCH THE OTHERS` : ''}`);
        }
    }

    /** A countdown number: punches in big and tilted, with a flash, as the camera cuts. */
    private count(n: string) {
        if (n === this.shown) return;
        this.shown = n;
        const colors: Record<string, string> = { '3': '#ff5050', '2': '#fcb030', '1': '#fce060' };
        this.scene.tweens.killTweensOf(this.countdown);
        this.countdown.setText(n).setColor(colors[n] ?? '#fcfcfc').setAlpha(1)
            .setScale(2.6).setAngle(n === '2' ? 10 : -10);
        this.scene.tweens.add({ targets: this.countdown, scale: 1, angle: 0, duration: 380, ease: 'Back.out' });
        this.scene.tweens.add({ targets: this.countdown, scale: 1.25, alpha: 0.85, delay: 700, duration: 300, ease: 'Quad.in' });
        sfx(this.scene, 'select');
        this.flash.setAlpha(0.55);
        this.scene.tweens.killTweensOf(this.flash);
        this.scene.tweens.add({ targets: this.flash, alpha: 0, duration: 260 });
    }

    go() {
        this.shown = 'GO!';
        this.scene.tweens.killTweensOf(this.countdown);
        this.countdown.setText('GO!').setColor('#7cf07c').setAlpha(1).setScale(0.6).setAngle(0);
        this.scene.tweens.add({ targets: this.countdown, scale: 1.7, duration: 260, ease: 'Back.out' });
        this.scene.tweens.add({ targets: this.countdown, alpha: 0, scale: 2.4, delay: 450, duration: 300, onComplete: () => this.countdown.setText('') });
        this.flash.setAlpha(0.35);
        this.scene.tweens.add({ targets: this.flash, alpha: 0, duration: 300 });
    }

    toast(message: string, color = '#fcfcfc') {
        this.toastText.setText(message).setColor(color).setAlpha(1);
        this.scene.tweens.killTweensOf(this.toastText);
        this.scene.tweens.add({ targets: this.toastText, alpha: 0, delay: 1200, duration: 400 });
    }

    showBanner(message: string, color = '#fcfcfc', blinking = false) {
        this.scene.tweens.killTweensOf(this.countdown);
        this.countdown.setText('');
        this.banner.setText(message).setColor(color);
        if (blinking) blink(this.scene, this.banner);
    }
}

const colorOf = (s: MatchState, i: number) => characterById(s.players[i].character).color;
