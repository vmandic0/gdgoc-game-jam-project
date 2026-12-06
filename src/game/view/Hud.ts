import { GameObjects, Math as PMath, Scene } from 'phaser';
import { MENU_W, TICK_RATE, VIEW_H, VIEW_W } from '../../shared/constants';
import { characterById } from '../../shared/characters';
import { powerUp } from '../../shared/powerups';
import { formatTime, MatchState } from '../../shared/sim';
import { FONT } from '../assets/generated';
import { characterTexture } from '../assets/characterArt';
import { powerUpTexture } from '../assets/powerupArt';
import { blink } from '../ui/blink';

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
    private note: GameObjects.Text;
    private toastText: GameObjects.Text;

    constructor(
        private scene: Scene, state: MatchState, private levelNodes: number, localPlayers: number[],
        private bestTicks: number | null, private spectatorFor: number | null,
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
        this.note = text(scene, VIEW_W / 2, VIEW_H - 40 * S, 12).setOrigin(0.5);
        this.toastText = text(scene, VIEW_W / 2, 110 * S, 14).setOrigin(0.5);
    }

    update(s: MatchState, watching: number | null) {
        if (s.phase === 'countdown') this.countdown.setText(String(Math.ceil(s.countdown / TICK_RATE)));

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

        if (this.spectatorFor !== null) {
            const me = s.players[this.spectatorFor];
            const spectating = s.phase === 'running' && (!me.alive || me.finished) && watching !== null;
            this.note.setText(spectating
                ? `${me.finished ? 'YOU FINISHED' : 'YOU ARE OUT'} - < WATCHING ${s.players[watching].name.toUpperCase()} >`
                : '');
        }
    }

    go() {
        this.countdown.setText('GO!');
        this.scene.time.delayedCall(600, () => this.countdown.setText(''));
    }

    toast(message: string, color = '#fcfcfc') {
        this.toastText.setText(message).setColor(color).setAlpha(1);
        this.scene.tweens.killTweensOf(this.toastText);
        this.scene.tweens.add({ targets: this.toastText, alpha: 0, delay: 1200, duration: 400 });
    }

    showBanner(message: string, color = '#fcfcfc', blinking = false) {
        this.countdown.setText('');
        this.banner.setText(message).setColor(color);
        if (blinking) blink(this.scene, this.banner);
    }
}

const colorOf = (s: MatchState, i: number) => characterById(s.players[i].character).color;
