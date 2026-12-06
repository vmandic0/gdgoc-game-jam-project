import { Scene } from 'phaser';
import { PLAYER_H, PLAYER_W } from '../../shared/constants';
import type { GameEvent, PlayerState } from '../../shared/sim';
import { deathTexture } from '../assets/deathArt';
import type { Vec } from '../session/MatchSession';
import type { CameraRig } from './CameraRig';
import type { RunnerView } from './RunnerView';

/** Particles and screen effects. Purely cosmetic. */
export class Effects {
    constructor(private scene: Scene, private rig: CameraRig) {}

    puff(x: number, y: number, n: number, spreadX: number, spreadY: number) {
        for (let k = 0; k < n; k++) {
            const d = this.scene.add.image(x, y, 'dust').setScale(0.4 + Math.random() * 0.5).setAlpha(0.9);
            this.scene.tweens.add({
                targets: d, x: x + (Math.random() - 0.5) * spreadX, y: y + (Math.random() - 0.7) * spreadY,
                scale: 0.1, alpha: 0, duration: 300 + Math.random() * 200, onComplete: () => d.destroy(),
            });
        }
    }

    /** Effects for a simulation event; `pos` = where each runner is drawn now. */
    onEvent(e: GameEvent, players: readonly PlayerState[], pos: readonly Vec[]) {
        switch (e.type) {
            case 'jump': {
                const p = players[e.player], at = pos[e.player];
                const fx = at.x + PLAYER_W / 2, fy = at.y + PLAYER_H;
                if (e.kind === 'wall') this.puff(at.x + (p.facing > 0 ? 0 : PLAYER_W), at.y + PLAYER_H / 2, 6, 30, 40);
                else if (e.kind === 'double') this.cloud(fx, fy);
                else this.puff(fx, fy, 5, 40, 16);
                break;
            }
            case 'land': {
                const at = pos[e.player];
                this.puff(at.x + PLAYER_W / 2, at.y + PLAYER_H, 4, 36, 8);
                break;
            }
            case 'die': {
                this.rig.cameraOf(e.player)?.shake(300, 0.012);
                const at = pos[e.player], p = players[e.player];
                this.knockOut(p.character, at.x + PLAYER_W / 2, at.y + PLAYER_H, p.facing);
                break;
            }
            case 'finish': {
                const at = pos[e.player];
                this.confetti(at.x + PLAYER_W / 2, at.y);
                break;
            }
            case 'slip': {
                const at = pos[e.player];
                this.puff(at.x + PLAYER_W / 2, at.y + PLAYER_H, 10, 80, 20);
                break;
            }
            case 'hook': this.rope(e.a, e.b); break;
            case 'hit': {
                const at = pos[e.player], cx = at.x + PLAYER_W / 2, cy = at.y + PLAYER_H / 2;
                if (e.item === 'zap') this.bolt(cx, cy);
                this.stars(cx, at.y);
                this.puff(cx, cy, 10, 70, 60);
                this.rig.cameraOf(e.player)?.shake(220, 0.01);
                break;
            }
            case 'blocked': {
                const at = pos[e.player];
                this.puff(at.x + PLAYER_W / 2, at.y + PLAYER_H / 2, 8, 70, 70);
                break;
            }
            case 'respawn': {
                const at = pos[e.player];
                this.puff(at.x + PLAYER_W / 2, at.y + PLAYER_H / 2, 10, 60, 60);
                break;
            }
        }
    }

    /** Double jump: a big puffy cloud under the feet, spreading out sideways, and a ring. */
    private cloud(x: number, y: number) {
        const ring = this.scene.add.ellipse(x, y, 20, 8).setStrokeStyle(4, 0xfcfcfc, 0.9).setDepth(90);
        this.scene.tweens.add({ targets: ring, scaleX: 5, scaleY: 3, alpha: 0, duration: 320, ease: 'Quad.out', onComplete: () => ring.destroy() });
        for (let k = 0; k < 16; k++) {
            const a = (k / 16) * Math.PI * 2;
            const d = this.scene.add.image(x + Math.cos(a) * 8, y + Math.sin(a) * 4, 'dust')
                .setScale(1 + Math.random() * 0.7).setAlpha(0.95).setDepth(90);
            this.scene.tweens.add({
                targets: d, x: x + Math.cos(a) * (50 + Math.random() * 25), y: y + 6 + Math.sin(a) * (16 + Math.random() * 10),
                scale: 0.2, alpha: 0, duration: 380 + Math.random() * 220, ease: 'Quad.out', onComplete: () => d.destroy(),
            });
        }
        for (let k = 0; k < 6; k++) {
            const d = this.scene.add.image(x + (Math.random() - 0.5) * 24, y, 'dust').setScale(1.6 + Math.random() * 0.6).setAlpha(0.9).setDepth(90);
            this.scene.tweens.add({ targets: d, y: y + 20 + Math.random() * 14, scale: 0.3, alpha: 0, duration: 450, ease: 'Quad.out', onComplete: () => d.destroy() });
        }
    }

    /**
     * Knocked out: stumble, throw the arms up, jump, fall back and land face down, then fade.
     * (x, y) = where the feet were.
     */
    private knockOut(character: string, x: number, y: number, facing: number) {
        const key = deathTexture(character);
        if (!this.scene.textures.exists(key)) return;
        const s = this.scene.add.sprite(x, y, key, 0).setOrigin(0.5, 1).setFlipX(facing < 0).setDepth(120)
            .setScale(PLAYER_H / this.scene.textures.getFrame(key, 0).height * 1.05);
        // [ends at (ms), frame, height above the feet at the end]
        const keys: [number, number, number][] = [[160, 0, 0], [330, 1, 40], [520, 2, 78], [860, 3, 0], [1500, 4, 0]];
        const FADE = 350;
        this.scene.tweens.addCounter({
            from: 0, to: 1500 + FADE, duration: 1500 + FADE,
            onUpdate: tw => {
                const t = tw.getValue() ?? 0;
                const i = keys.findIndex(k => t < k[0]);
                const [end, frame, h] = keys[i < 0 ? keys.length - 1 : i];
                const start = i > 0 ? keys[i - 1][0] : 0, from = i > 0 ? keys[i - 1][2] : 0;
                const u = i < 0 ? 1 : (t - start) / (end - start);
                // Rise easing out, fall easing in.
                const lift = h >= from ? from + (h - from) * (1 - (1 - u) ** 2) : from + (h - from) * u * u;
                s.setFrame(frame).setY(y - lift).setX(x + (frame === 0 ? Math.sin(t * 0.12) * 2 : 0))
                    .setAlpha(t > 1500 ? 1 - (t - 1500) / FADE : 1);
            },
            onComplete: () => s.destroy(),
        });
    }

    /** Crossing the finish: a burst of colourful confetti. */
    private confetti(x: number, y: number) {
        const colors = [0xfce060, 0xff5a5a, 0x5ad0ff, 0x7cf07c, 0xff8cf0, 0xfcfcfc];
        for (let k = 0; k < 40; k++) {
            const a = -Math.PI / 2 + (Math.random() - 0.5) * 2.4, v = 120 + Math.random() * 200;
            const c = this.scene.add.rectangle(x, y, 6, 10, colors[k % colors.length]).setDepth(210).setAngle(Math.random() * 180);
            this.scene.tweens.add({
                targets: c, x: x + Math.cos(a) * v, y: y + Math.sin(a) * v + 140, angle: c.angle + 540,
                alpha: 0, duration: 1100 + Math.random() * 500, ease: 'Sine.out', onComplete: () => c.destroy(),
            });
        }
    }

    /** A jagged lightning bolt from high above down onto (x, y). */
    private bolt(x: number, y: number) {
        const g = this.scene.add.graphics().setDepth(200);
        const pts: [number, number][] = [];
        for (let k = 0, yy = y - 700; yy < y; k++, yy += 70) pts.push([x + (k % 2 ? 22 : -22) * Math.random(), yy]);
        pts.push([x, y]);
        for (const [w, c] of [[12, 0x2040c0], [5, 0xfcfcfc]] as const) {
            g.lineStyle(w, c);
            for (let k = 1; k < pts.length; k++) g.lineBetween(pts[k - 1][0], pts[k - 1][1], pts[k][0], pts[k][1]);
        }
        this.scene.tweens.add({ targets: g, alpha: 0, duration: 350, onComplete: () => g.destroy() });
    }

    /** Little stars flying off a stunned runner's head. */
    private stars(x: number, y: number) {
        for (let k = 0; k < 6; k++) {
            const s = this.scene.add.image(x, y, 'spark').setTint(k % 2 ? 0xfce060 : 0xfcfcfc).setScale(1.5).setDepth(200);
            const a = (k / 6) * Math.PI * 2;
            this.scene.tweens.add({
                targets: s, x: x + Math.cos(a) * 40, y: y - 20 + Math.sin(a) * 20, alpha: 0, duration: 600, onComplete: () => s.destroy(),
            });
        }
    }

    /** The hook's rope, fading out as the two are yanked together. */
    private rope(a: Vec, b: Vec) {
        const g = this.scene.add.graphics().setDepth(200);
        g.lineStyle(7, 0x1c0a02).lineBetween(a.x, a.y, b.x, b.y);
        g.lineStyle(3, 0xe8e8e8).lineBetween(a.x, a.y, b.x, b.y);
        this.scene.tweens.add({ targets: g, alpha: 0, duration: 450, onComplete: () => g.destroy() });
    }

    /** Continuous effects, once per simulation tick: wall-slide sparks, speed trails. */
    perTick(tick: number, players: readonly PlayerState[], pos: readonly Vec[], views: readonly RunnerView[]) {
        players.forEach((p, i) => {
            if (!p.alive || p.wallDir === 0 || p.vy <= 60 || tick % 2) return;
            const at = pos[i];
            const wx = p.wallDir > 0 ? at.x + PLAYER_W + 1 : at.x - 1;
            for (const yy of [at.y + 8, at.y + PLAYER_H - 4]) {
                const spark = this.scene.add.image(wx, yy, 'spark').setTint(Math.random() < 0.5 ? 0xffd060 : 0xfcfcfc);
                this.scene.tweens.add({
                    targets: spark, x: wx - p.wallDir * (8 + Math.random() * 14), y: yy - 10 - Math.random() * 16,
                    alpha: 0, duration: 260, onComplete: () => spark.destroy(),
                });
            }
            if (tick % 6 === 0) this.puff(wx, at.y + PLAYER_H - 6, 1, 16, 12);
        });
        if (tick % 3) return;
        players.forEach((p, i) => {
            if (p.alive && Math.abs(p.vx) > 400) views[i].ghost(); // momentum trail
        });
    }
}
