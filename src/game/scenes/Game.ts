import { Scene, GameObjects, Math as PMath } from 'phaser';
import {
    BOX_SIZE, OFFSCREEN_MARGIN, PLAYER_H, PLAYER_NAMES, PLAYER_W, STEP_MS, TICK_RATE, TILE, VIEW_H, VIEW_W,
} from '../../shared/constants';
import { generateLevel, Level, tileAt, TILE_SOLID, TILE_SPIKE } from '../../shared/level';
import { createMatch, GameEvent, MatchState, stepMatch } from '../../shared/sim';
import { InputSource, KeyboardInput, P1_KEYS, P2_KEYS } from '../input';
import {
    FONT, FRAME_BRICK, FRAME_SPIKE, MASK_DOWN, MASK_LEFT, MASK_RIGHT, MASK_UP, PLAYER_COLORS, SKY,
} from '../textures';
import type { GameOverData } from './GameOver';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export class Game extends Scene
{
    private level: Level;
    private state: MatchState;
    private inputs: InputSource[] = [];
    private acc = 0;
    private prev: { x: number; y: number }[] = [];
    private prevCam = { x: 0, y: 0 };
    private endScheduled = false;

    private runners: GameObjects.Image[] = [];
    private tags: GameObjects.Text[] = [];
    private boxes: GameObjects.Image[] = [];
    private hills: GameObjects.TileSprite;
    private clouds: GameObjects.TileSprite;
    private countdownText: GameObjects.Text;
    private bannerText: GameObjects.Text;
    private progressMarkers: GameObjects.Image[] = [];
    private itemSlots: GameObjects.Image[] = [];
    private danger: GameObjects.Rectangle[] = [];

    constructor ()
    {
        super('Game');
    }

    create (data: { seed?: number })
    {
        const seed = data.seed ?? ((Math.random() * 2 ** 31) >>> 0);
        this.level = generateLevel(seed);
        this.state = createMatch(this.level);
        this.acc = 0;
        this.endScheduled = false;
        this.snapshot();

        this.inputs.forEach(i => i.destroy?.());
        this.inputs = [new KeyboardInput(P1_KEYS), new KeyboardInput(P2_KEYS)];
        this.events.once('shutdown', () => this.inputs.forEach(i => i.destroy?.()));

        this.buildWorld();
        this.buildHud();
    }

    // ---------------------------------------------------------------- world

    private buildWorld ()
    {
        const L = this.level;

        // Sky with parallax clouds and hills, fixed to the screen
        this.cameras.main.setBackgroundColor(SKY);
        this.clouds = this.add.tileSprite(0, 0, VIEW_W, VIEW_H, 'clouds').setOrigin(0).setScrollFactor(0);
        this.hills = this.add.tileSprite(0, VIEW_H - 260, VIEW_W, 260, 'hills').setOrigin(0).setScrollFactor(0);

        // Terrain
        const data: number[][] = [];
        for (let r = 0; r < L.rows; r++) {
            const row: number[] = [];
            for (let c = 0; c < L.cols; c++) row.push(this.frameFor(c, r));
            data.push(row);
        }
        const map = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
        map.createLayer(0, map.addTilesetImage('tiles')!, 0, 0);

        // Finish gate
        const f = L.finish;
        this.add.tileSprite(f.x, f.y, 16, f.h, 'checker').setOrigin(0).setAlpha(0.9);
        this.add.tileSprite(f.x + f.w - 16, f.y, 16, f.h, 'checker').setOrigin(0).setAlpha(0.9);
        this.add.text(f.x + f.w / 2, f.y + 20, 'FINISH', {
            fontFamily: FONT, fontSize: 20, color: '#fcfcfc', stroke: '#000000', strokeThickness: 6,
        }).setOrigin(0.5, 0);

        this.boxes = L.boxes.map(b => {
            const img = this.add.image(b.x + BOX_SIZE / 2, b.y + BOX_SIZE / 2, 'box');
            this.tweens.add({ targets: img, y: img.y - 5, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
            return img;
        });

        // Runners (P1 on top)
        this.runners = [1, 0].map(i => this.add.image(0, 0, `p${i}_idle`).setOrigin(0.5, 1)).reverse();
        this.tags = PLAYER_NAMES.map((name, i) => this.add.text(0, 0, name.toUpperCase(), {
            fontFamily: FONT, fontSize: 10, color: hex(PLAYER_COLORS[i].main),
            stroke: '#000000', strokeThickness: 4,
        }).setOrigin(0.5, 1));
    }

    /** Auto-tiling: which sides of a solid tile face open air. */
    private frameFor (c: number, r: number): number
    {
        const L = this.level;
        const t = tileAt(L, c, r);
        if (t === TILE_SPIKE) return FRAME_SPIKE;
        if (t !== TILE_SOLID) return -1;
        const open = (dc: number, dr: number) => tileAt(L, c + dc, r + dr) !== TILE_SOLID;
        const mask = (open(0, -1) ? MASK_UP : 0) | (open(1, 0) ? MASK_RIGHT : 0)
            | (open(0, 1) ? MASK_DOWN : 0) | (open(-1, 0) ? MASK_LEFT : 0);
        // Ceilings (open below, solid above) sometimes read as brick rows
        if ((mask & MASK_DOWN) && !(mask & MASK_UP) && hash(c * 7919 + r * 104729) % 3 === 0) return FRAME_BRICK;
        return mask;
    }

    private buildHud ()
    {
        const barX = VIEW_W / 2 - 300;
        this.add.rectangle(barX, 24, 600, 8, 0x000000, 0.5).setOrigin(0, 0.5).setScrollFactor(0);
        this.add.image(barX + 606, 24, 'checker').setScrollFactor(0);
        this.progressMarkers = [1, 0].map(i =>
            this.add.image(barX, 24, `p${i}_idle`).setScale(0.6).setScrollFactor(0)).reverse();

        this.itemSlots = [0, 1].map(i => {
            const x = i === 0 ? 44 : VIEW_W - 44;
            this.add.rectangle(x, 44, 44, 44, 0x000000, 0.45)
                .setStrokeStyle(4, PLAYER_COLORS[i].main).setScrollFactor(0);
            this.add.text(x, 74, i === 0 ? 'S' : 'DOWN', {
                fontFamily: FONT, fontSize: 10, color: '#fcfcfc', stroke: '#000000', strokeThickness: 4,
            }).setOrigin(0.5, 0).setScrollFactor(0);
            return this.add.image(x, 44, 'box').setScrollFactor(0).setVisible(false);
        });

        // Edge warnings: light up the side of the screen a trailing runner is about to fall off
        const t = 50;
        this.danger = [
            this.add.rectangle(0, 0, t, VIEW_H, 0xff2244, 0).setOrigin(0),
            this.add.rectangle(VIEW_W - t, 0, t, VIEW_H, 0xff2244, 0).setOrigin(0),
            this.add.rectangle(0, 0, VIEW_W, t, 0xff2244, 0).setOrigin(0),
            this.add.rectangle(0, VIEW_H - t, VIEW_W, t, 0xff2244, 0).setOrigin(0),
        ];
        this.danger.forEach(d => d.setScrollFactor(0));

        this.countdownText = this.add.text(VIEW_W / 2, VIEW_H / 2 - 120, '', {
            fontFamily: FONT, fontSize: 96, color: '#fcfcfc', stroke: '#000000', strokeThickness: 12,
        }).setOrigin(0.5).setScrollFactor(0);

        this.bannerText = this.add.text(VIEW_W / 2, VIEW_H / 2 - 120, '', {
            fontFamily: FONT, fontSize: 48, color: '#fcfcfc', stroke: '#000000', strokeThickness: 10,
            align: 'center',
        }).setOrigin(0.5).setScrollFactor(0);
    }

    // ---------------------------------------------------------------- loop

    update (_time: number, delta: number)
    {
        this.acc += Math.min(delta, 250);
        while (this.acc >= STEP_MS) {
            this.acc -= STEP_MS;
            this.snapshot();
            stepMatch(this.state, this.level, this.inputs.map(src => src.read()));
            this.state.events.forEach(e => this.onEvent(e));
            this.afterimages();
        }
        this.render(this.acc / STEP_MS);

        if (this.state.phase === 'over' && !this.endScheduled) {
            this.endScheduled = true;
            const s = this.state;
            this.bannerText.setText(s.winner! >= 0 ? `${PLAYER_NAMES[s.winner!].toUpperCase()}\nWINS!` : 'DRAW!');
            if (s.winner! >= 0) this.bannerText.setColor(hex(PLAYER_COLORS[s.winner!].main));
            this.time.delayedCall(1800, () => {
                const data: GameOverData = { winner: s.winner!, reason: s.endReason };
                this.scene.start('GameOver', data);
            });
        }
    }

    private snapshot ()
    {
        this.prev = this.state.players.map(p => ({ x: p.x, y: p.y }));
        this.prevCam = { x: this.state.camX, y: this.state.camY };
    }

    private feet (i: number) {
        const p = this.state.players[i];
        return { x: p.x + PLAYER_W / 2, y: p.y + PLAYER_H };
    }

    private puff (x: number, y: number, n: number, spreadX: number, spreadY: number)
    {
        for (let k = 0; k < n; k++) {
            const d = this.add.image(x, y, 'dust').setScale(0.4 + Math.random() * 0.5).setAlpha(0.9);
            this.tweens.add({
                targets: d, x: x + (Math.random() - 0.5) * spreadX, y: y + (Math.random() - 0.7) * spreadY,
                scale: 0.1, alpha: 0, duration: 300 + Math.random() * 200, onComplete: () => d.destroy(),
            });
        }
    }

    private afterimages ()
    {
        // Wall slide: sparks and dust scrape off where hands and feet touch the wall
        this.state.players.forEach(p => {
            if (!p.alive || p.wallDir === 0 || p.vy <= 0 || this.state.tick % 2) return;
            const wx = p.wallDir > 0 ? p.x + PLAYER_W + 1 : p.x - 1;
            for (const yy of [p.y + 8, p.y + PLAYER_H - 4]) {
                const spark = this.add.image(wx, yy, 'spark').setTint(Math.random() < 0.5 ? 0xffd060 : 0xfcfcfc);
                this.tweens.add({
                    targets: spark, x: wx - p.wallDir * (8 + Math.random() * 14), y: yy - 10 - Math.random() * 16,
                    alpha: 0, duration: 260, onComplete: () => spark.destroy(),
                });
            }
            if (this.state.tick % 6 === 0) this.puff(wx, p.y + PLAYER_H - 6, 1, 16, 12);
        });

        // Sprinting leaves a short trail of fading copies
        if (this.state.tick % 3) return;
        this.state.players.forEach((p, i) => {
            if (!p.alive || !p.sprinting || Math.abs(p.vx) < 200) return;
            const r = this.runners[i];
            const ghost = this.add.image(r.x, r.y, r.texture.key).setOrigin(0.5, 1).setFlipX(r.flipX)
                .setTint(PLAYER_COLORS[i].main).setAlpha(0.45);
            ghost.setDepth(r.depth - 1);
            this.tweens.add({ targets: ghost, alpha: 0, duration: 220, onComplete: () => ghost.destroy() });
        });
    }

    private onEvent (e: GameEvent)
    {
        switch (e.type) {
            case 'go':
                this.countdownText.setText('GO!');
                this.time.delayedCall(600, () => this.countdownText.setText(''));
                break;
            case 'jump': {
                const p = this.state.players[e.player];
                const f = this.feet(e.player);
                if (e.kind === 'wall') this.puff(p.x + (p.facing > 0 ? 0 : PLAYER_W), p.y + PLAYER_H / 2, 6, 30, 40);
                else if (e.kind === 'double') this.puff(f.x, f.y, 8, 50, 10);
                else this.puff(f.x, f.y, 5, 40, 16);
                break;
            }
            case 'land': {
                const f = this.feet(e.player);
                this.puff(f.x, f.y, 4, 36, 8);
                break;
            }
            case 'pickup':
                this.tweens.killTweensOf(this.boxes[e.box]);
                this.tweens.add({
                    targets: this.boxes[e.box], scale: 1.8, alpha: 0, duration: 250,
                    onComplete: () => this.boxes[e.box].setVisible(false),
                });
                break;
            case 'swap':
                this.cameras.main.flash(180, 255, 255, 255);
                break;
            case 'die':
                this.cameras.main.shake(300, 0.012);
                break;
        }
    }

    // ---------------------------------------------------------------- render

    private render (alpha: number)
    {
        const s = this.state;
        const lerp = (a: number, b: number) => a + (b - a) * alpha;

        const camX = lerp(this.prevCam.x, s.camX), camY = lerp(this.prevCam.y, s.camY);
        const cam = this.cameras.main;
        cam.scrollX = Math.round(camX - VIEW_W / 2);
        cam.scrollY = Math.round(camY - VIEW_H / 2);
        this.hills.tilePositionX = cam.scrollX * 0.3;
        this.clouds.tilePositionX = cam.scrollX * 0.1 + s.tick * 0.15;
        this.clouds.tilePositionY = cam.scrollY * 0.1;

        if (s.phase === 'countdown') this.countdownText.setText(String(Math.ceil(s.countdown / TICK_RATE)));

        const dangers = [0, 0, 0, 0]; // left, right, top, bottom
        s.players.forEach((p, i) => {
            const prev = this.prev[i];
            const teleported = Math.abs(prev.x - p.x) > 60 || Math.abs(prev.y - p.y) > 60;
            const x = teleported ? p.x : lerp(prev.x, p.x);
            const y = teleported ? p.y : lerp(prev.y, p.y);

            const speed = Math.abs(p.vx);
            const animRate = Math.max(3, Math.round(9 - speed / 80));
            const frame = p.wallDir !== 0 ? 'wall'
                : !p.onGround ? 'jump'
                : speed < 20 ? 'idle'
                : (Math.floor(s.tick / animRate) % 2 ? 'run1' : 'run0');
            const runner = this.runners[i];
            runner.setTexture(`p${i}_${frame}`);
            // Face the direction of travel; on a wall, the slide pose presses against it
            runner.setFlipX(p.wallDir !== 0 ? p.wallDir < 0 : p.facing < 0);
            runner.setPosition(Math.round(x + PLAYER_W / 2), Math.round(y + PLAYER_H));
            // Wobble slightly while sliding so it reads clearly at speed
            runner.setAngle(p.wallDir !== 0 && p.vy > 0 ? Math.sin(s.tick * 0.9) * 2 * p.wallDir : 0);
            runner.setVisible(p.alive);
            this.tags[i].setPosition(Math.round(x + PLAYER_W / 2), Math.round(y - 6)).setVisible(p.alive);

            const progress = PMath.Clamp(p.progress / (this.level.nodes.length - 1), 0, 1);
            this.progressMarkers[i].x = VIEW_W / 2 - 300 + progress * 600;
            this.itemSlots[i].setVisible(p.item !== null);

            if (p.alive && s.phase === 'running' && i !== s.leader) {
                const cx = p.x + PLAYER_W / 2 - s.camX, cy = p.y + PLAYER_H / 2 - s.camY;
                const lim = (half: number, v: number) => PMath.Clamp(1 - (half + OFFSCREEN_MARGIN - Math.abs(v)) / 220, 0, 1);
                if (cx < 0) dangers[0] = lim(VIEW_W / 2, cx); else dangers[1] = lim(VIEW_W / 2, cx);
                if (cy < 0) dangers[2] = lim(VIEW_H / 2, cy); else dangers[3] = lim(VIEW_H / 2, cy);
            }
        });

        const pulse = 0.6 + 0.4 * Math.sin(s.tick * 0.4);
        this.danger.forEach((d, k) => d.setFillStyle(0xff2244, dangers[k] * 0.55 * pulse));
    }
}

function hash(n: number) {
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return (n ^ (n >>> 16)) >>> 0;
}
