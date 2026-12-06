import { GameObjects, Scene, Tilemaps } from 'phaser';
import { BANANA_SIZE, MENU_W, TILE, VIEW_H, VIEW_W, VIEW_ZOOM } from '../../shared/constants';
import { isSolidTile, Level, slopeRise, tileAt, TILE_AIR, TILE_BRICK, TILE_ITEM, TILE_PIPE, TILE_SOLID, TILE_SPIKE } from '../../shared/level';
import { hash32 } from '../../shared/rng';
import { projectilePos, type Banana, type Projectile } from '../../shared/sim';
import {
    BUSHES, FONT, FRAME_BRICK, FRAME_DEEP, FRAME_DEEP_ALT, FRAME_DEEP_TOP, FRAME_DIRT_ALT, FRAME_GRASS, FRAME_ITEM, FRAME_ITEM_USED, FRAME_PIPE,
    FRAME_PLATFORM, FRAME_SLOPE_L, FRAME_SLOPE_R, FRAME_SPIKE, GRASS_VARIANT_COUNT, MASK_DOWN, MASK_LEFT, MASK_RIGHT, MASK_UP, SKY, TUFTS,
} from '../assets/generated';

/** Rows drawn above the level's top edge, so the camera never sees where solid columns stop. */
const ROWS_ABOVE = 24;
/** Ground layers: grass on top (where it sees the sky), then this many rows of dirt (+0..1), then deep earth. */
const DIRT_ROWS = 3;
/** Open rows above a cave floor for it to get grass anyway (roomy caves and closed-top levels). */
const GRASS_HEADROOM = 3;
/** Tiles between bushes, at least. */
const BUSH_GAP = 3;
/** How much bigger the race view is than the menus; used to keep the backdrop's proportions. */
const ZOOM_OUT = VIEW_W / MENU_W;

interface Backdrop { clouds: GameObjects.TileSprite; hills: GameObjects.TileSprite; }

/** Draws the world: per-camera sky and parallax, terrain, power-up blocks, signs, finish gate, bananas. */
export class WorldView {
    private backdrops: Backdrop[];
    private layer: Tilemaps.TilemapLayer;
    private used: boolean[];
    private bananas: GameObjects.Image[] = [];
    private shots: GameObjects.Image[] = [];
    /** per column: first row from the top that isn't open air (rows above it see the sky) */
    private skyTop: Int32Array;

    constructor(private scene: Scene, private level: Level, private cameras: Phaser.Cameras.Scene2D.Camera[], localMultiplayer: boolean) {
        this.backdrops = cameras.map(cam => {
            cam.setBackgroundColor(SKY);
            // Shorter (split screen) views get smaller hills so they don't fill the sky.
            const hillScale = ZOOM_OUT * (cam.height < VIEW_H ? 0.6 : 1);
            // Sized to the view at its normal zoom; update() rescales them when the camera zooms or tilts.
            const clouds = scene.add.tileSprite(0, 0, cam.width, cam.height, 'clouds').setOrigin(0.5).setScrollFactor(0)
                .setTileScale(ZOOM_OUT * VIEW_ZOOM).setDepth(-10);
            const hills = scene.add.tileSprite(0, 0, cam.width, 260 * hillScale * VIEW_ZOOM, 'hills')
                .setOrigin(0.5, 1).setScrollFactor(0).setTileScale(hillScale * VIEW_ZOOM).setDepth(-9);
            for (const other of cameras) if (other !== cam) other.ignore([clouds, hills]);
            return { clouds, hills };
        });

        this.skyTop = new Int32Array(level.cols);
        for (let c = 0; c < level.cols; c++) {
            let r = 0;
            if (tileAt(level, c, -1) === TILE_AIR) while (r < level.rows && tileAt(level, c, r) === TILE_AIR) r++;
            else r = -1; // closed above the map: nothing in this column sees the sky
            this.skyTop[c] = r;
        }

        const data: number[][] = [];
        for (let r = -ROWS_ABOVE; r < level.rows; r++) {
            const row: number[] = [];
            for (let c = 0; c < level.cols; c++) row.push(this.frameFor(c, r));
            data.push(row);
        }
        const map = scene.make.tilemap({ data, tileWidth: TILE, tileHeight: TILE });
        this.layer = map.createLayer(0, map.addTilesetImage('tiles')!, 0, -ROWS_ABOVE * TILE) as Tilemaps.TilemapLayer;
        this.used = level.boxes.map(() => false);
        this.placeBushes();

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
        // Layers: grass where the top sees the sky, dirt below it, stone deeper down.
        const h = hash32(c, r);
        if ((mask & MASK_UP) && this.grassy(c, r)) return FRAME_GRASS + (hash32(c, r, 5) % GRASS_VARIANT_COUNT) * 16 + mask;
        const depth = this.depth(c, r);
        const deepFrom = DIRT_ROWS + (h % 2);
        if (depth >= deepFrom) {
            if (mask !== 0) return FRAME_DEEP + mask;
            // the first deep tile under dirt gets a wavy top, so the layers blend
            const above = hash32(c, r - 1);
            if (this.depth(c, r - 1) < DIRT_ROWS + (above % 2)) return FRAME_DEEP_TOP;
            return h % 13 === 0 ? FRAME_DEEP_ALT : FRAME_DEEP;
        }
        if ((mask & MASK_DOWN) && !(mask & MASK_UP) && h % 3 === 0) return FRAME_BRICK;
        return mask === 0 && h % 11 === 0 ? FRAME_DIRT_ALT : mask;
    }

    /** Ground with a grassy top: it sees the sky, or has a roomy space above it (not a low cave). */
    private grassy(c: number, r: number) {
        if (this.skyTop[c] === r) return true;
        for (let k = 1; k <= GRASS_HEADROOM; k++) if (tileAt(this.level, c, r - k) !== TILE_AIR) return false;
        return true;
    }

    /** Solid (or slope) tiles stacked above this one, up to 6. */
    private depth(c: number, r: number) {
        let d = 0;
        while (d < 6) {
            const t = tileAt(this.level, c, r - d - 1);
            if (t === TILE_AIR || t === TILE_SPIKE) break;
            d++;
        }
        return d;
    }

    /** Bushes, tufts and flowers on flat grass. Pure decoration: drawn behind the runners. */
    private placeBushes() {
        const L = this.level, f = L.finish;
        const grassAt = (c: number, r: number) => tileAt(L, c, r) === TILE_SOLID && tileAt(L, c, r - 1) === TILE_AIR
            && this.grassy(c, r);
        for (let c = 1; c < L.cols - 1; c++) for (let r = 1; r < L.rows; r++) {
            if (!grassAt(c, r)) continue;
            // tufts and flowers on about half of the grass tiles
            const t = hash32(c, r, 31);
            if (t % 2 === 0) {
                this.scene.add.image(c * TILE + 6 + (t >> 4) % 20, r * TILE + 2, TUFTS[(t >> 8) % TUFTS.length])
                    .setOrigin(0.5, 1).setDepth(1).setFlipX(((t >> 12) & 1) === 1);
            }
            const h = hash32(c, r, 77);
            if (h % 5 !== 0) continue;
            const size = h % 3, w = size + 1; // tiles wide: small 1, medium 2, large 3
            let fits = true;
            for (let k = 0; k < w; k++) if (!grassAt(c + k, r)) fits = false;
            const x = (c + w / 2) * TILE, y = r * TILE;
            if (!fits || (x > f.x - TILE && x < f.x + f.w + TILE && y > f.y && y <= f.y + f.h + TILE)) continue;
            this.scene.add.image(x, y, BUSHES[size]).setOrigin(0.5, 1).setDepth(1).setFlipX(h % 2 === 1);
            c += w + BUSH_GAP - 1;
            break;
        }
    }

    /** Parallax, block states, bananas and thrown attack items. Call every frame. */
    update(tick: number, boxCooldown: readonly number[], bananas: readonly Banana[], projectiles: readonly Projectile[] = []) {
        this.backdrops.forEach(({ clouds, hills }, i) => {
            const cam = this.cameras[i];
            // Screen-fixed objects still zoom (and tilt) about the view's centre: undo that, with
            // some overscan for the tilt, so they always fill the view.
            const tilted = (cam as unknown as { rotation: number }).rotation !== 0;
            const k = (tilted ? 1.12 : 1) / cam.zoom, w = cam.width, h = cam.height;
            clouds.setPosition(w / 2, h / 2).setScale(k);
            hills.setPosition(w / 2, h / 2 + h * k / 2).setScale(k, 1 / cam.zoom);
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
        while (this.shots.length < projectiles.length) this.shots.push(this.scene.add.image(0, 0, 'boulder').setDepth(50));
        this.shots.forEach((img, i) => {
            const pr = projectiles[i];
            img.setVisible(!!pr);
            if (!pr) return;
            const at = projectilePos(pr);
            img.setTexture(pr.kind).setPosition(at.x, at.y);
            // Boulders spin the way they roll; seekers pulse.
            if (pr.kind === 'boulder') img.setAngle(tick * 18 * pr.dir).setScale(1);
            else img.setAngle(0).setScale(1 + 0.15 * Math.sin(tick * 0.6));
        });
    }
}
