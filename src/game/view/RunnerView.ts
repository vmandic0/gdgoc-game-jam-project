import { GameObjects, Scene } from 'phaser';
import { characterById } from '../../shared/characters';
import { PLAYER_H, PLAYER_W } from '../../shared/constants';
import type { PlayerState } from '../../shared/sim';
import { FONT } from '../assets/generated';
import { CHARACTER_ART, CharacterArt, characterAnim, characterTexture, Pose } from '../assets/characterArt';

export const hex = (c: number) => '#' + c.toString(16).padStart(6, '0');

/** One runner on screen: animated sprite, name tag, power-up glow. */
export class RunnerView {
    readonly sprite: GameObjects.Sprite;
    private tag: GameObjects.Text;
    private art: CharacterArt;
    private pose: Pose | null = null;
    readonly color: number;

    private readonly look: string;

    constructor(private scene: Scene, character: string, name: string, depth: number, skin?: string) {
        this.look = skin ?? character;
        this.art = CHARACTER_ART[character] ?? Object.values(CHARACTER_ART)[0];
        this.color = characterById(character).color;
        this.sprite = scene.add.sprite(0, 0, characterTexture(this.look), 0)
            .setOrigin(0.5, 1).setScale(this.art.scale).setDepth(depth);
        this.tag = scene.add.text(0, 0, name.toUpperCase(), {
            fontFamily: FONT, fontSize: 13, color: hex(this.color), stroke: '#000000', strokeThickness: 5,
        }).setOrigin(0.5, 1).setDepth(depth + 10);
    }

    update(p: PlayerState, x: number, y: number, tick: number) {
        const speed = Math.abs(p.vx);
        const pose: Pose = p.wallDir !== 0 ? 'wall'
            : !p.onGround ? (p.vy < 0 ? 'jump' : 'fall')
            : speed < 20 ? 'idle' : 'run';
        if (pose !== this.pose) { this.sprite.play(characterAnim(this.look, pose)); this.pose = pose; }
        this.sprite.anims.timeScale = pose === 'run' ? Math.max(0.6, speed / 300) : 1;

        // Art faces right; on a wall, the pose presses against it (or away, per config).
        const faceRight = p.wallDir !== 0 ? (this.art.wallFacing === 'wall' ? p.wallDir > 0 : p.wallDir < 0) : p.facing > 0;
        this.sprite.setFlipX(!faceRight);
        const feetX = Math.round(x + PLAYER_W / 2), feetY = Math.round(y + PLAYER_H + this.art.footInset * this.art.scale);
        this.sprite.setPosition(feetX, feetY);
        // Lean into slopes; jitter while sliding down a wall.
        this.sprite.setAngle(p.onGround && p.slope ? -p.slope * 22
            : p.wallDir !== 0 && p.vy > 60 ? Math.sin(tick * 0.9) * 2 * p.wallDir : 0);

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
        this.tag.setPosition(feetX, Math.round(y - 6)).setVisible(visible);
    }

    /** A fading copy of the current frame (speed trail). */
    ghost() {
        const s = this.sprite;
        const g = this.scene.add.image(s.x, s.y, s.texture.key, s.frame.name).setOrigin(0.5, 1)
            .setScale(s.scaleX, s.scaleY).setFlipX(s.flipX).setTint(this.color).setAlpha(0.45).setDepth(s.depth - 1);
        this.scene.tweens.add({ targets: g, alpha: 0, duration: 220, onComplete: () => g.destroy() });
    }

    destroy() { this.sprite.destroy(); this.tag.destroy(); }
}
