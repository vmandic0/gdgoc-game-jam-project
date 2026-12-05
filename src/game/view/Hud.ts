import { GameObjects, Math as PMath, Scene } from 'phaser';
import { MENU_W, OFFSCREEN_MARGIN, PLAYER_H, PLAYER_W, TICK_RATE, VIEW_H, VIEW_W } from '../../shared/constants';
import { characterById } from '../../shared/characters';
import { powerUp } from '../../shared/powerups';
import { formatTime, MatchState } from '../../shared/sim';
import { FONT } from '../assets/generated';
import { characterTexture } from '../assets/characterArt';
import { powerUpTexture } from '../assets/powerupArt';
import type { Vec } from '../session/MatchSession';

/** HUD sizes are written for the menu size and scaled up to the race view. */
const S = VIEW_W / MENU_W;
const BAR_W = 600 * S;
const text = (scene: Scene, x: number, y: number, size: number, color = '#fcfcfc') =>
    scene.add.text(x, y, '', { fontFamily: FONT, fontSize: size * S, color, stroke: '#000000', strokeThickness: Math.max(4, size / 6) * S, align: 'center' })
        .setScrollFactor(0).setDepth(1000);

/** An item slot for one locally controlled player. */
class ItemSlot {
    readonly icon: GameObjects.Image;
    readonly label: GameObjects.Text;
    readonly effectBar: GameObjects.Rectangle;
    constructor(scene: Scene, x: number, color: number, readonly player: number) {
        scene.add.rectangle(x, 44 * S, 44 * S, 44 * S, 0x000000, 0.45).setStrokeStyle(4 * S, color).setScrollFactor(0).setDepth(1000);
        this.icon = scene.add.image(x, 44 * S, 'box').setScale(S).setScrollFactor(0).setDepth(1001).setVisible(false);
        this.label = text(scene, x, 74 * S, 8).setOrigin(0.5, 0);
        this.effectBar = scene.add.rectangle(x - 22 * S, 96 * S, 44 * S, 5 * S, color).setOrigin(0, 0.5).setScrollFactor(0).setDepth(1000);
    }
}

/** Screen-space overlay: progress bar, items, timer, countdown, banners, edge warnings. */
export class Hud {
    private markers: GameObjects.Image[] = [];
    private slots: ItemSlot[] = [];
    private danger: GameObjects.Rectangle[] = [];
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
        scene.add.rectangle(barX, 24 * S, BAR_W, 8 * S, 0x000000, 0.5).setOrigin(0, 0.5).setScrollFactor(0).setDepth(1000);
        scene.add.image(barX + BAR_W + 6 * S, 24 * S, 'checker').setScale(S).setScrollFactor(0).setDepth(1000);
        this.markers = state.players.map((p, i) => scene.add.image(barX, 24 * S, characterTexture(p.character), 0)
            .setScale(0.6 * S).setScrollFactor(0).setDepth(1001 + state.players.length - i));

        // Item slots: one per player on this machine, spread along the top edges.
        const xs = localPlayers.length === 1 ? [44 * S]
            : localPlayers.map((_, k) => (k % 2 === 0 ? (44 + (k >> 1) * 64) * S : VIEW_W - (44 + (k >> 1) * 64) * S));
        this.slots = localPlayers.map((pi, k) => new ItemSlot(scene, xs[k], colorOf(state, pi), pi));

        if (state.rules.offscreenElimination) {
            const t = 50 * S;
            this.danger = [
                scene.add.rectangle(0, 0, t, VIEW_H, 0xff2244, 0).setOrigin(0),
                scene.add.rectangle(VIEW_W - t, 0, t, VIEW_H, 0xff2244, 0).setOrigin(0),
                scene.add.rectangle(0, 0, VIEW_W, t, 0xff2244, 0).setOrigin(0),
                scene.add.rectangle(0, VIEW_H - t, VIEW_W, t, 0xff2244, 0).setOrigin(0),
            ];
            this.danger.forEach(d => d.setScrollFactor(0).setDepth(999));
        }

        this.timer = text(scene, VIEW_W / 2, 44 * S, 16).setOrigin(0.5, 0);
        this.countdown = text(scene, VIEW_W / 2, VIEW_H / 2 - 120 * S, 96).setOrigin(0.5);
        this.banner = text(scene, VIEW_W / 2, VIEW_H / 2 - 120 * S, 48).setOrigin(0.5);
        this.note = text(scene, VIEW_W / 2, VIEW_H - 40 * S, 12).setOrigin(0.5);
        this.toastText = text(scene, VIEW_W / 2, 110 * S, 14).setOrigin(0.5);
    }

    update(s: MatchState, pos: readonly Vec[], cam: Vec) {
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
            this.note.setText(!me.alive && s.phase === 'running' ? 'YOU ARE OUT - SPECTATING' : '');
        }

        if (this.danger.length) {
            const dangers = [0, 0, 0, 0];
            s.players.forEach((p, i) => {
                if (!p.alive || s.phase !== 'running' || i === s.leader) return;
                const cx = pos[i].x + PLAYER_W / 2 - cam.x, cy = pos[i].y + PLAYER_H / 2 - cam.y;
                const lim = (half: number, v: number, range = 220 * S) =>
                    PMath.Clamp(1 - (half + OFFSCREEN_MARGIN - Math.abs(v)) / range, 0, 1);
                if (cx < 0) dangers[0] = Math.max(dangers[0], lim(VIEW_W / 2, cx)); else dangers[1] = Math.max(dangers[1], lim(VIEW_W / 2, cx));
                if (cy < 0) dangers[2] = Math.max(dangers[2], lim(VIEW_H / 2, cy)); else dangers[3] = Math.max(dangers[3], lim(VIEW_H / 2, cy, 100));
            });
            const pulse = 0.6 + 0.4 * Math.sin(s.tick * 0.4);
            this.danger.forEach((d, k) => d.setFillStyle(0xff2244, dangers[k] * 0.55 * pulse));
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

    showBanner(message: string, color = '#fcfcfc') {
        this.countdown.setText('');
        this.banner.setText(message).setColor(color);
    }
}

const colorOf = (s: MatchState, i: number) => characterById(s.players[i].character).color;
