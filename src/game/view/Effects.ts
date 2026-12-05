import { Scene } from 'phaser';
import { PLAYER_H, PLAYER_W } from '../../shared/constants';
import type { GameEvent, PlayerState } from '../../shared/sim';
import type { Vec } from '../session/MatchSession';
import type { RunnerView } from './RunnerView';

/** Particles and screen effects. Purely cosmetic. */
export class Effects {
    constructor(private scene: Scene) {}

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
        const cam = this.scene.cameras.main;
        switch (e.type) {
            case 'jump': {
                const p = players[e.player], at = pos[e.player];
                const fx = at.x + PLAYER_W / 2, fy = at.y + PLAYER_H;
                if (e.kind === 'wall') this.puff(at.x + (p.facing > 0 ? 0 : PLAYER_W), at.y + PLAYER_H / 2, 6, 30, 40);
                else if (e.kind === 'double') this.puff(fx, fy, 8, 50, 10);
                else this.puff(fx, fy, 5, 40, 16);
                break;
            }
            case 'land': {
                const at = pos[e.player];
                this.puff(at.x + PLAYER_W / 2, at.y + PLAYER_H, 4, 36, 8);
                break;
            }
            case 'swap': cam.flash(180, 255, 255, 255); break;
            case 'die': cam.shake(300, 0.012); break;
            case 'respawn': {
                const at = pos[e.player];
                this.puff(at.x + PLAYER_W / 2, at.y + PLAYER_H / 2, 10, 60, 60);
                break;
            }
        }
    }

    /** Continuous effects, once per simulation tick: wall-slide sparks, sprint trails. */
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
            if (p.alive && ((p.sprinting && Math.abs(p.vx) > 200) || Math.abs(p.vx) > 520)) views[i].ghost(); // momentum trail
        });
    }
}
