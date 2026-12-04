import { Scene } from 'phaser';
import { VIEW_W } from '../../shared/constants';
import { FONT } from '../textures';

export class MainMenu extends Scene
{
    constructor ()
    {
        super('MainMenu');
    }

    create ()
    {
        const cx = VIEW_W / 2;
        this.add.tileSprite(0, 768 - 220, VIEW_W, 220, 'hills').setOrigin(0);
        this.add.tileSprite(0, 30, VIEW_W, 150, 'clouds').setOrigin(0);

        this.add.text(cx, 160, 'VOID DASH', {
            fontFamily: FONT, fontSize: 72, color: '#fcd000',
            stroke: '#000000', strokeThickness: 12,
        }).setOrigin(0.5);

        this.add.image(cx - 60, 290, 'p0_run0').setScale(2.5);
        this.add.image(cx + 60, 290, 'p1_run1').setScale(2.5);

        const body = [
            'You never stop running - and you keep',
            'getting FASTER. Jump gaps, hop walls.',
            'Fall in the void or off the screen: you lose.',
            'Reach the finish first: you win.',
            '',
            'RED    JUMP: SPACE/W   ITEM: S',
            'GREEN  JUMP: UP        ITEM: DOWN',
            '',
            'Grab a box for SWAP: trade places!',
        ];
        this.add.text(cx, 470, body.join('\n'), {
            fontFamily: FONT, fontSize: 16, color: '#ffffff', align: 'center',
            stroke: '#000000', strokeThickness: 5, lineSpacing: 10,
        }).setOrigin(0.5);

        const start = this.add.text(cx, 690, 'PRESS SPACE', {
            fontFamily: FONT, fontSize: 28, color: '#ffffff',
            stroke: '#000000', strokeThickness: 8,
        }).setOrigin(0.5);
        this.tweens.add({ targets: start, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });

        const go = () => this.scene.start('Game', { seed: (Math.random() * 2 ** 31) >>> 0 });
        this.input.keyboard!.once('keydown-SPACE', go);
        this.input.once('pointerdown', go);
    }
}
