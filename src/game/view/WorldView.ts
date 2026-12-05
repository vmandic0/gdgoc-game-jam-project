import { GameObjects, Scene } from 'phaser';
import { BOX_SIZE, MENU_W, TILE, VIEW_H, VIEW_W } from '../../shared/constants';
import { Level, slopeRise, tileAt, TILE_AIR, TILE_SOLID, TILE_SPIKE, TILE_VOID } from '../../shared/level';
import { hash32 } from '../../shared/rng';
import { itemBoxes } from '../../shared/sim';
import {
    FONT, FRAME_BRICK, FRAME_SLOPE_L, FRAME_SLOPE_R, FRAME_SPIKE, FRAME_VOID, FRAME_VOID_TOP, MASK_DOWN, MASK_LEFT,
    MASK_RIGHT, MASK_UP, SKY,
} from '../assets/generated';

/** Rows drawn above the level's top edge, so the camera never sees where solid columns stop. */
const ROWS_ABOVE = 24;
/** How much bigger the race view is than the menus; used to keep the backdrop's proportions. */
const ZOOM_OUT = VIEW_W / MENU_W;

/** Draws the static world: sky and parallax, terrain, finish gate and item boxes. */
export class WorldView {
    private hills: GameObjects.TileSprite;
    private clouds: GameObjects.TileSprite;
    private boxes: GameObjects.Image[];

    constructor(private scene: Scene, private level: Level, players: number) {
        scene.cameras.main.setBackgroundColor(SKY);
        this.clouds = scene.add.tileSprite(0, 0, VIEW_W, VIEW_H, 'clouds').setOrigin(0).setScrollFactor(0).setTileScale(ZOOM_OUT);
        this.hills = scene.add.tileSprite(0, VIEW_H - 260 * ZOOM_OUT, VIEW_W, 260 * ZOOM_OUT, 'hills')
            .setOrigin(0).setScrollFactor(0).setTileScale(ZOOM_OUT);

        const data: number[][] = [];
        for (let r = -ROWS_ABOVE; r < level.rows; r++) {
            const row: number[] = [];
            for (let c = 0; c < level.cols; c++) row.push(this.frameFor(c, r));
            data.push(row);
        }
        const map = scene.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
        map.createLayer(0, map.addTilesetImage('tiles')!, 0, -ROWS_ABOVE * TILE);

        const f = level.finish;
        scene.add.tileSprite(f.x, f.y, 16, f.h, 'checker').setOrigin(0).setAlpha(0.9);
        scene.add.tileSprite(f.x + f.w - 16, f.y, 16, f.h, 'checker').setOrigin(0).setAlpha(0.9);
        scene.add.text(f.x + f.w / 2, f.y + 20, 'FINISH', {
            fontFamily: FONT, fontSize: 20, color: '#fcfcfc', stroke: '#000000', strokeThickness: 6,
        }).setOrigin(0.5, 0);

        this.boxes = itemBoxes(level, players).map(b => {
            const img = scene.add.image(b.x + BOX_SIZE / 2, b.y + BOX_SIZE / 2, 'box');
            scene.tweens.add({ targets: img, y: img.y - 5, duration: 600, yoyo: true, repeat: -1, ease: 'Sine.inOut' });
            return img;
        });
    }

    /** Auto-tiling: which sides of a solid tile face open air. */
    private frameFor(c: number, r: number): number {
        const L = this.level;
        const t = tileAt(L, c, r);
        if (t === TILE_SPIKE) return FRAME_SPIKE;
        if (t === TILE_VOID) return tileAt(L, c, r - 1) === TILE_VOID ? FRAME_VOID : FRAME_VOID_TOP;
        const rise = slopeRise(t);
        if (rise) return rise > 0 ? FRAME_SLOPE_R : FRAME_SLOPE_L;
        if (t !== TILE_SOLID) return -1;
        const open = (dc: number, dr: number) => {
            const n = tileAt(L, c + dc, r + dr);
            return n === TILE_AIR || n === TILE_SPIKE || n === TILE_VOID;
        };
        const mask = (open(0, -1) ? MASK_UP : 0) | (open(1, 0) ? MASK_RIGHT : 0)
            | (open(0, 1) ? MASK_DOWN : 0) | (open(-1, 0) ? MASK_LEFT : 0);
        if ((mask & MASK_DOWN) && !(mask & MASK_UP) && hash32(c, r) % 3 === 0) return FRAME_BRICK;
        return mask;
    }

    /** Scroll parallax and show/hide boxes. Call every frame. */
    update(scrollX: number, scrollY: number, tick: number, boxCooldown: readonly number[]) {
        this.hills.tilePositionX = scrollX * 0.3;
        this.clouds.tilePositionX = scrollX * 0.1 + tick * 0.15;
        this.clouds.tilePositionY = scrollY * 0.1;
        this.boxes.forEach((img, i) => {
            const available = (boxCooldown[i] ?? 0) === 0;
            if (available && !img.visible) {
                img.setVisible(true).setScale(0.2).setAlpha(1);
                this.scene.tweens.add({ targets: img, scale: 1, duration: 250, ease: 'Back.out' });
            }
        });
    }

    popBox(i: number) {
        const img = this.boxes[i];
        if (!img?.visible) return;
        this.scene.tweens.add({
            targets: img, scale: 1.8, alpha: 0, duration: 250,
            onComplete: () => img.setVisible(false).setScale(1).setAlpha(1),
        });
    }
}
