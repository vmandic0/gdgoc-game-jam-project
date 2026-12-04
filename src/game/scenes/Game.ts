import { Scene, GameObjects, Math as PMath } from 'phaser';
import {
    BOX_SIZE, MIN_SPEED, PLAYER_NAMES, PLAYER_W, START_X, STEP_MS, TICK_RATE, TILE, VIEW_H, VIEW_W,
} from '../../shared/constants';
import {
    generateLevel, Level, tileAt, TILE_BRICK, TILE_EMPTY, TILE_GROUND, TILE_HARD, TILE_PIPE,
} from '../../shared/level';
import { createMatch, GameEvent, MatchState, stepMatch } from '../../shared/sim';
import { InputSource, KeyboardInput } from '../input';
import { FONT, FRAME, PLAYER_COLORS } from '../textures';
import type { GameOverData } from './GameOver';

const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export class Game extends Scene
{
    private level: Level;
    private state: MatchState;
    private inputs: InputSource[];
    private acc = 0;
    private prevPos: { x: number; y: number }[] = [];
    private prevCam = 0;
    private endScheduled = false;
    private lastSpeedStep = 0;

    private runners: GameObjects.Image[] = [];
    private tags: GameObjects.Text[] = [];
    private boxes: GameObjects.Image[] = [];
    private hills: GameObjects.TileSprite;
    private clouds: GameObjects.TileSprite;
    private countdownText: GameObjects.Text;
    private bannerText: GameObjects.Text;
    private speedText: GameObjects.Text;
    private progressMarkers: GameObjects.Image[] = [];
    private itemSlots: GameObjects.Image[] = [];
    private dangerLeft: GameObjects.Rectangle;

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
        this.prevCam = 0;
        this.lastSpeedStep = 0;
        this.snapshot();

        this.inputs = [
            new KeyboardInput(this, ['SPACE', 'W'], ['S']),
            new KeyboardInput(this, ['UP'], ['DOWN']),
        ];

        this.buildWorld();
        this.buildHud();
    }

    // ---------------------------------------------------------------- world

    private buildWorld ()
    {
        const L = this.level;

        // Parallax background (fixed to screen, scrolled via tilePosition)
        this.clouds = this.add.tileSprite(0, 30, VIEW_W, 150, 'clouds').setOrigin(0).setScrollFactor(0);
        this.hills = this.add.tileSprite(0, VIEW_H - 220, VIEW_W, 220, 'hills').setOrigin(0).setScrollFactor(0);

        // Finish line: checkered band behind the terrain
        this.add.tileSprite(L.finishX, 0, 32, VIEW_H, 'checker').setOrigin(0).setAlpha(0.9);

        // Terrain as a tilemap
        const data: number[][] = [];
        for (let r = 0; r < L.rows; r++) {
            const row: number[] = [];
            for (let c = 0; c < L.cols; c++) row.push(this.frameFor(c, r));
            data.push(row);
        }
        const map = this.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
        const tileset = map.addTilesetImage('tiles')!;
        map.createLayer(0, tileset, 0, 0);

        // Bushes on some flat ground (decoration only, deterministic per column)
        for (let c = 1; c < L.cols - 2; c++) {
            for (let r = 1; r < L.rows; r++) {
                if (tileAt(L, c, r) !== TILE_GROUND || tileAt(L, c, r - 1) !== TILE_EMPTY) continue;
                const flat = tileAt(L, c + 1, r) === TILE_GROUND && tileAt(L, c + 1, r - 1) === TILE_EMPTY;
                if (flat && hash(c * 31 + L.seed) % 100 < 6) {
                    this.add.image(c * TILE, r * TILE, 'bush').setOrigin(0, 1);
                }
                break;
            }
        }

        // Flagpole standing on the finish ground
        let groundRow = 0;
        while (groundRow < L.rows && tileAt(L, Math.floor(L.finishX / TILE) + 2, groundRow) === TILE_EMPTY) groundRow++;
        const poleX = L.finishX + 3 * TILE, poleTop = groundRow * TILE - 9 * TILE;
        this.add.rectangle(poleX, poleTop, 6, 9 * TILE, 0xd8d8d8).setOrigin(0.5, 0).setStrokeStyle(2, 0x000000);
        this.add.tileSprite(poleX + 3, poleTop + 12, 64, 48, 'checker').setOrigin(0);
        this.add.circle(poleX, poleTop, 8, 0xfcd000).setStrokeStyle(2, 0x000000);

        this.add.text(L.finishX + 16, 150, 'FINISH', {
            fontFamily: FONT, fontSize: 28, color: '#ffffff', stroke: '#000000', strokeThickness: 6,
        }).setOrigin(0.5);

        this.boxes = L.boxes.map(b => {
            const img = this.add.image(b.x + BOX_SIZE / 2, b.y + BOX_SIZE / 2, 'box');
            this.tweens.add({ targets: img, y: img.y - 4, duration: 500, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
            return img;
        });

        // Runners: P1 drawn on top
        this.runners = [1, 0].map(i => this.add.image(0, 0, `p${i}_run0`).setOrigin(0)).reverse();
        this.tags = PLAYER_NAMES.map((name, i) => this.add.text(0, 0, name.toUpperCase(), {
            fontFamily: FONT, fontSize: 10, color: hex(PLAYER_COLORS[i].main),
            stroke: '#000000', strokeThickness: 4,
        }).setOrigin(0.5, 1));
    }

    /** Tile id -> tileset frame, with simple auto-tiling (ground tops, pipe halves). */
    private frameFor (c: number, r: number): number
    {
        const L = this.level;
        switch (tileAt(L, c, r)) {
            case TILE_GROUND: return tileAt(L, c, r - 1) === TILE_GROUND ? FRAME.groundFill : FRAME.groundTop;
            case TILE_BRICK: return FRAME.brick;
            case TILE_HARD: return FRAME.hard;
            case TILE_PIPE: {
                let run = 0;
                while (tileAt(L, c - run - 1, r) === TILE_PIPE) run++;
                const right = run % 2 === 1;
                const top = tileAt(L, c, r - 1) !== TILE_PIPE;
                return top ? (right ? FRAME.pipeTopR : FRAME.pipeTopL) : (right ? FRAME.pipeR : FRAME.pipeL);
            }
            default: return -1;
        }
    }

    private buildHud ()
    {
        const barX = VIEW_W / 2 - 300;
        this.add.rectangle(barX, 24, 600, 8, 0x000000, 0.5).setOrigin(0, 0.5).setScrollFactor(0);
        this.add.image(barX + 606, 24, 'checker').setScrollFactor(0);
        this.progressMarkers = [1, 0].map(i =>
            this.add.image(barX, 24, `p${i}_run0`).setScale(0.6).setScrollFactor(0)).reverse();

        this.speedText = this.add.text(VIEW_W / 2, 48, '', {
            fontFamily: FONT, fontSize: 14, color: '#ffffff', stroke: '#000000', strokeThickness: 4,
        }).setOrigin(0.5, 0).setScrollFactor(0);

        this.itemSlots = [0, 1].map(i => {
            const x = i === 0 ? 44 : VIEW_W - 44;
            this.add.rectangle(x, 44, 44, 44, 0x000000, 0.45)
                .setStrokeStyle(4, PLAYER_COLORS[i].main).setScrollFactor(0);
            this.add.text(x, 74, i === 0 ? 'S' : 'DOWN', {
                fontFamily: FONT, fontSize: 10, color: '#ffffff', stroke: '#000', strokeThickness: 4,
            }).setOrigin(0.5, 0).setScrollFactor(0);
            return this.add.image(x, 44, 'box').setScrollFactor(0).setVisible(false);
        });

        this.dangerLeft = this.add.rectangle(0, 0, 60, VIEW_H, 0xff1744, 0).setOrigin(0).setScrollFactor(0);

        this.countdownText = this.add.text(VIEW_W / 2, VIEW_H / 2 - 120, '', {
            fontFamily: FONT, fontSize: 96, color: '#ffffff', stroke: '#000000', strokeThickness: 12,
        }).setOrigin(0.5).setScrollFactor(0);

        this.bannerText = this.add.text(VIEW_W / 2, VIEW_H / 2 - 120, '', {
            fontFamily: FONT, fontSize: 48, color: '#ffffff', stroke: '#000000', strokeThickness: 10,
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
        this.prevPos = this.state.players.map(p => ({ x: p.x, y: p.y }));
        this.prevCam = this.state.camX;
    }

    private onEvent (e: GameEvent)
    {
        switch (e.type) {
            case 'go':
                this.countdownText.setText('GO!');
                this.time.delayedCall(600, () => this.countdownText.setText(''));
                break;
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

        const camX = lerp(this.prevCam, s.camX);
        this.cameras.main.scrollX = camX;
        this.hills.tilePositionX = camX * 0.25;
        this.clouds.tilePositionX = camX * 0.08 + s.tick * 0.15;

        if (s.phase === 'countdown') {
            this.countdownText.setText(String(Math.ceil(s.countdown / TICK_RATE)));
        }

        // Speed readout; pulses each time it ticks up by 0.1x
        const mult = s.speed / MIN_SPEED;
        const step = Math.floor(mult * 10);
        this.speedText.setText(`SPEED ${mult.toFixed(1)}x`);
        this.speedText.setColor(mult > 1.6 ? '#ff5252' : mult > 1.3 ? '#ffd740' : '#ffffff');
        if (step !== this.lastSpeedStep) {
            if (this.lastSpeedStep !== 0) {
                this.tweens.add({ targets: this.speedText, scale: 1.4, duration: 120, yoyo: true });
            }
            this.lastSpeedStep = step;
        }

        // Blink boxes in place (retro style)
        const blink = Math.floor(s.tick / 20) % 2 ? 'box_dim' : 'box';
        this.boxes.forEach(b => b.setTexture(blink));

        let danger = 0;
        s.players.forEach((p, i) => {
            // Don't interpolate across a swap teleport
            const prev = this.prevPos[i];
            const teleported = Math.abs(prev.x - p.x) > 40 || Math.abs(prev.y - p.y) > 60;
            const x = teleported ? p.x : lerp(prev.x, p.x);
            const y = teleported ? p.y : lerp(prev.y, p.y);

            const animRate = Math.max(3, Math.round(8 - (mult - 1) * 6)); // legs speed up with speed
            const frame = !p.onGround ? 'jump'
                : (p.blocked || s.phase !== 'running') ? 'run0'
                : (Math.floor(s.tick / animRate) % 2 ? 'run1' : 'run0');
            const runner = this.runners[i];
            runner.setTexture(`p${i}_${frame}`);
            runner.setPosition(Math.round(x), Math.round(y));
            runner.setVisible(p.alive || p.y < VIEW_H + 200);

            this.tags[i].setPosition(Math.round(x + PLAYER_W / 2), Math.round(y - 4)).setVisible(p.alive);

            const progress = PMath.Clamp((p.x - START_X) / (this.level.finishX - START_X), 0, 1);
            this.progressMarkers[i].x = VIEW_W / 2 - 300 + progress * 600;
            this.itemSlots[i].setVisible(p.item !== null);

            if (p.alive && s.phase === 'running') {
                const distFromEdge = p.x + PLAYER_W - camX;
                danger = Math.max(danger, 1 - distFromEdge / 220);
            }
        });

        const pulse = 0.6 + 0.4 * Math.sin(s.tick * 0.4);
        this.dangerLeft.setFillStyle(0xff1744, PMath.Clamp(danger, 0, 1) * 0.55 * pulse);
    }
}

function hash(n: number) {
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    n = Math.imul(n ^ (n >>> 16), 0x45d9f3b);
    return (n ^ (n >>> 16)) >>> 0;
}
