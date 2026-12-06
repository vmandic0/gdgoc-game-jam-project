import { GameObjects, Scene } from 'phaser';
import { characterById } from '../../shared/characters';
import { PLAYER_H, PLAYER_W } from '../../shared/constants';
import type { PlayerState } from '../../shared/sim';
import { FONT } from '../assets/generated';
import { CHARACTER_ART, CharacterArt, characterAnim, characterTexture, Pose } from '../assets/characterArt';
import { cheerTexture, hasCheer } from '../assets/deathArt';
import { powerUpTexture } from '../assets/powerupArt';

export const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

export const PLACE_NAMES = ['1ST', '2ND', '3RD', '4TH'];
const PLACE_COLORS = ['#fce060', '#dcdcdc', '#e09048', '#bcbcbc'];

/** The finish celebration: a high hop with a full flip, then little victory hops. */
const FLIP_MS = 900, FLIP_HEIGHT = 120, HOP_EVERY_MS = 1100, HOP_MS = 380, HOP_HEIGHT = 34;

/** One runner on screen: animated sprite, name tag (with place and held item), power-up glow. */
export class RunnerView {
    readonly sprite: GameObjects.Sprite;
    private tag: GameObjects.Text;
    private place: GameObjects.Text;
    private item: GameObjects.Image;
    private art: CharacterArt;
    private pose: Pose | null = null;
    readonly color: number;
    /** scene time the finish celebration started, or null */
    private cheerAt: number | null = null;

    private readonly look: string;
    private readonly character: string;
    private readonly cheerArt: boolean;
    private cheering = false;

    constructor(private scene: Scene, character: string, name: string, depth: number, skin?: string) {
        this.look = skin ?? character;
        this.cheerArt = !skin && hasCheer(scene, character);
        this.character = character;
        this.art = CHARACTER_ART[character] ?? Object.values(CHARACTER_ART)[0];
        this.color = characterById(character).color;
        this.sprite = scene.add.sprite(0, 0, characterTexture(this.look), 0)
            .setOrigin(0.5, 1).setScale(this.art.scale).setDepth(depth);
        this.tag = scene.add.text(0, 0, name.toUpperCase(), {
            fontFamily: FONT, fontSize: 12.35, color: hex(this.color), stroke: '#000000', strokeThickness: 5,
        }).setOrigin(0.5, 1).setDepth(depth + 10);
        this.place = scene.add.text(0, 0, '', {
            fontFamily: FONT, fontSize: 11, color: '#fcfcfc', stroke: '#000000', strokeThickness: 5,
        }).setOrigin(0.5, 1).setDepth(depth + 10);
        // Item icons are 32 px; draw them as tall as the name.
        this.item = scene.add.image(0, 0, powerUpTexture('speed')).setOrigin(1, 1)
            .setScale(this.tag.height / 32).setDepth(depth + 10).setVisible(false);
    }

    /** Start the finish celebration (once). */
    celebrate() { if (this.cheerAt === null) this.cheerAt = this.scene.time.now; }

    /** `place` = 0-based position in the race, or null to hide it (single player). */
    update(p: PlayerState, x: number, y: number, tick: number, place: number | null = null) {
        const speed = Math.abs(p.vx);
        let pose: Pose = p.wallDir !== 0 ? 'wall'
            : !p.onGround ? (p.vy < 0 ? 'jump' : 'fall')
            : speed < 20 ? 'idle' : 'run';

        let lift = 0, spin = 0;
        if (this.cheerAt !== null && this.cheerArt) {
            // Hand-drawn celebration: it loops its own frames, so just a few small hops.
            const h = (this.scene.time.now - this.cheerAt) % HOP_EVERY_MS;
            lift = h < HOP_MS ? HOP_HEIGHT * Math.sin(Math.PI * h / HOP_MS) : 0;
            if (!this.cheering) {
                this.cheering = true;
                const key = cheerTexture(this.character), anim = `${key}_loop`;
                if (!this.scene.anims.exists(anim)) {
                    this.scene.anims.create({ key: anim, frames: this.scene.anims.generateFrameNumbers(key, {}), frameRate: 6, repeat: -1 });
                }
                this.sprite.setTexture(key).setScale(PLAYER_H / 62 * 1.05).play(anim);
                this.pose = null;
            }
        } else if (this.cheerAt !== null) {
            const e = this.scene.time.now - this.cheerAt;
            if (e < FLIP_MS) {
                const t = e / FLIP_MS;
                lift = FLIP_HEIGHT * Math.sin(Math.PI * t);
                spin = 360 * (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2) * p.facing;
                pose = t < 0.5 ? 'jump' : 'fall';
            } else {
                const h = (e - FLIP_MS) % HOP_EVERY_MS;
                lift = h < HOP_MS ? HOP_HEIGHT * Math.sin(Math.PI * h / HOP_MS) : 0;
                pose = h < HOP_MS ? 'jump' : 'idle';
            }
        }

        if (!this.cheering && pose !== this.pose) { this.sprite.play(characterAnim(this.look, pose)); this.pose = pose; }
        if (!this.cheering) this.sprite.anims.timeScale = pose === 'run' ? Math.max(0.6, speed / 300) : 1;

        // Art faces right; on a wall, the pose presses against it (or away, per config).
        const faceRight = p.wallDir !== 0 ? (this.art.wallFacing === 'wall' ? p.wallDir > 0 : p.wallDir < 0) : p.facing > 0;
        this.sprite.setFlipX(!faceRight);
        const feetX = Math.round(x + PLAYER_W / 2), feetY = Math.round(y + PLAYER_H + this.art.footInset * this.art.scale - lift);
        // Spin about the middle of the body, not the feet.
        const mid = PLAYER_H / 2 * (1 - Math.cos(spin * Math.PI / 180));
        const side = PLAYER_H / 2 * Math.sin(spin * Math.PI / 180);
        this.sprite.setPosition(feetX - side, feetY - mid);
        // Lean into slopes; jitter while sliding down a wall.
        this.sprite.setAngle(spin || (p.onGround && p.slope ? -p.slope * 22
            : p.wallDir !== 0 && p.vy > 60 ? Math.sin(tick * 0.9) * 2 * p.wallDir : 0));

        // Blink while invulnerable after a respawn, glow while a power-up is active.
        const blink = p.invuln > 0 && Math.floor(tick / 4) % 2 === 0;
        this.sprite.setAlpha(blink ? 0.3 : 1);
        const stunned = p.effects.some(e => e.id === 'stunned');
        if (stunned) this.sprite.setTint(Math.floor(tick / 3) % 2 ? 0xffffff : 0xffd040).setAngle(Math.sin(tick * 0.5) * 12);
        else if (p.effects.some(e => e.id === 'slowed' || e.id === 'slip')) this.sprite.setTint(0x6080ff);
        else if (p.effects.length) this.sprite.setTint(Math.floor(tick / 5) % 2 ? 0xffffff : 0xfff0a0);
        else this.sprite.clearTint();

        const visible = p.alive;
        this.sprite.setVisible(visible);
        // Name, with the held item to its left (centred together) and the race place above.
        const nameY = Math.round(y - 6 - lift);
        const iconW = p.item ? this.item.displayWidth + 4 : 0;
        const nameX = feetX + iconW / 2;
        this.tag.setPosition(nameX, nameY).setVisible(visible);
        if (p.item) this.item.setTexture(powerUpTexture(p.item));
        this.item.setPosition(Math.round(nameX - this.tag.width / 2 - 4), nameY).setVisible(visible && !!p.item);
        this.place.setVisible(visible && place !== null);
        if (place !== null) {
            this.place.setText(PLACE_NAMES[place] ?? `${place + 1}TH`).setColor(PLACE_COLORS[place] ?? '#bcbcbc')
                .setPosition(feetX, nameY - this.tag.height + 2);
        }
    }

    /** A fading copy of the current frame (speed trail). */
    ghost() {
        const s = this.sprite;
        const g = this.scene.add.image(s.x, s.y, s.texture.key, s.frame.name).setOrigin(0.5, 1)
            .setScale(s.scaleX, s.scaleY).setFlipX(s.flipX).setTint(this.color).setAlpha(0.45).setDepth(s.depth - 1);
        this.scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
    }

    destroy() { this.sprite.destroy(); this.tag.destroy(); this.place.destroy(); this.item.destroy(); }
}
