import { GameObjects, Scene, Tilemaps } from 'phaser';
import { BANANA_SIZE, MENU_W, TILE, VIEW_H, VIEW_W } from '../../shared/constants';
import { isSolidTile, Level, slopeRise, tileAt, TILE_AIR, TILE_BRICK, TILE_ITEM, TILE_PIPE, TILE_SPIKE } from '../../shared/level';
import { hash32 } from '../../shared/rng';
import type { Banana } from '../../shared/sim';
import {
    FONT, FRAME_BRICK, FRAME_ITEM, FRAME_ITEM_USED, FRAME_PIPE, FRAME_PLATFORM, FRAME_SLOPE_L, FRAME_SLOPE_R,
    FRAME_SPIKE, MASK_DOWN, MASK_LEFT, MASK_RIGHT, MASK_UP, SKY,
} from '../assets/generated';

/** Rows drawn above the level's top edge, so the camera never sees where solid columns stop. */
const ROWS_ABOVE = 24;
/** How much bigger the race view is than the menus; used to keep the backdrop's proportions. */
const ZOOM_OUT = VIEW_W / MENU_W;

interface Backdrop { clouds: GameObjects.TileSprite; hills: GameObjects.TileSprite; }

/** Draws the world: per-camera sky and parallax, terrain, power-up blocks, signs, finish gate, bananas. */
export class WorldView {
    private backdrops: Backdrop[];
    private layer: Tilemaps.TilemapLayer;
    private used: boolean[];
    private bananas: GameObjects.Image[] = [];

    constructor(private scene: Scene, private level: Level, private cameras: Phaser.Cameras.Scene2D.Camera[], localMultiplayer: boolean) {
        this.backdrops = cameras.map(cam => {
            cam.setBackgroundColor(SKY);
            // Shorter (split screen) views get smaller hills so they don't fill the sky.
            const hillScale = ZOOM_OUT * (cam.height < VIEW_H ? 0.6 : 1);
            const clouds = scene.add.tileSprite(0, 0, cam.width, cam.height, 'clouds').setOrigin(0).setScrollFactor(0)
                .setTileScale(ZOOM_OUT).setDepth(-10);
            const hills = scene.add.tileSprite(0, cam.height - 260 * hillScale, cam.width, 260 * hillScale, 'hills')
                .setOrigin(0).setScrollFactor(0).setTileScale(hillScale).setDepth(-9);
            for (const other of cameras) if (other !== cam) other.ignore([clouds, hills]);
            return { clouds, hills };
        });

        const data: number[][] = [];
        for (let r = -ROWS_ABOVE; r < level.rows; r++) {
            const row: number[] = [];
            for (let c = 0; c < level.cols; c++) row.push(this.frameFor(c, r));
            data.push(row);
        }
        const map = scene.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
        this.layer = map.createLayer(0, map.addTilesetImage('tiles')!, 0, -ROWS_ABOVE * TILE) as Tilemaps.TilemapLayer;
        this.used = level.boxes.map(() => false);

        const f = level.finish;
        scene.add.tileSprite(f.x, f.y, 16, f.h, 'checker').setOrigin(0).setAlpha(0.9);
        scene.add.tileSprite(f.x + f.w - 16, f.y, 16, f.h, 'checker').setOrigin(0).setAlpha(0.9);
        const style = { fontFamily: FONT, color: '#fcfcfc', stroke: '#000000', strokeThickness: 5, align: 'center', lineSpacing: 6 };
        scene.add.text(f.x + f.w / 2, f.y + 20, 'FINISH', { ...style, fontSize: 20 }).setOrigin(0.5, 0);
        for (const s of level.signs ?? []) {
            scene.add.text(s.x, s.y, (localMultiplayer && s.localText) || s.text, { ...style, fontSize: 11 }).setOrigin(0.5);
        }
    }

    /** Terrain frame: auto-tiled ground (which sides face open air) or one of the special blocks. */
    private frameFor(c: number, r: number): number {
        const L = this.level;
        const t = tileAt(L, c, r);
        if (t === TILE_SPIKE) return FRAME_SPIKE;
        if (t === TILE_BRICK) return FRAME_PLATFORM;
        if (t === TILE_ITEM) return FRAME_ITEM;
        if (t === TILE_PIPE) {
            // Pipes are 2 wide: an even run of pipe cells to the left means this is the left half.
            let left = 0;
            while (tileAt(L, c - left - 1, r) === TILE_PIPE) left++;
            return FRAME_PIPE + (left % 2) + (tileAt(L, c, r - 1) === TILE_PIPE ? 2 : 0);
        }
        const rise = slopeRise(t);
        if (rise) return rise > 0 ? FRAME_SLOPE_R : FRAME_SLOPE_L;
        if (!isSolidTile(t)) return -1;
        const open = (dc: number, dr: number) => {
            const n = tileAt(L, c + dc, r + dr);
            return n === TILE_AIR || n === TILE_SPIKE;
        };
        const mask = (open(0, -1) ? MASK_UP : 0) | (open(1, 0) ? MASK_RIGHT : 0)
            | (open(0, 1) ? MASK_DOWN : 0) | (open(-1, 0) ? MASK_LEFT : 0);
        if ((mask & MASK_DOWN) && !(mask & MASK_UP) && hash32(c, r) % 3 === 0) return FRAME_BRICK;
        return mask;
    }

    /** Parallax, block states and bananas. Call every frame. */
    update(tick: number, boxCooldown: readonly number[], bananas: readonly Banana[]) {
        this.backdrops.forEach(({ clouds, hills }, i) => {
            const cam = this.cameras[i];
            hills.tilePositionX = cam.scrollX * 0.3;
            clouds.tilePositionX = cam.scrollX * 0.1 + tick * 0.15;
            clouds.tilePositionY = cam.scrollY * 0.1;
        });
        this.level.boxes.forEach((b, i) => {
            const used = (boxCooldown[i] ?? 0) > 0;
            if (used === this.used[i]) return;
            this.used[i] = used;
            this.layer.putTileAt(used ? FRAME_ITEM_USED : FRAME_ITEM, b.tx, b.ty + ROWS_ABOVE);
        });
        while (this.bananas.length < bananas.length) this.bananas.push(this.scene.add.image(0, 0, 'banana').setDepth(50));
        this.bananas.forEach((img, i) => {
            const b = bananas[i];
            img.setVisible(!!b);
            if (b) img.setPosition(b.x + BANANA_SIZE / 2, b.y + BANANA_SIZE / 2).setAngle(b.resting ? 0 : tick * 20);
        });
    }
}
