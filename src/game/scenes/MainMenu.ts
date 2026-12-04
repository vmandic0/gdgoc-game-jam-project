import { Scene } from 'phaser';
import { VIEW_H, VIEW_W } from '../../shared/constants';
import { FONT, PALETTE } from '../textures';

export class MainMenu extends Scene
{
    constructor ()
    {
        super('MainMenu');
    }

    create ()
    {
        const cx = VIEW_W / 2;
        this.add.graphics()
            .fillGradientStyle(PALETTE.skyTop, PALETTE.skyTop, PALETTE.skyBottom, PALETTE.skyBottom, 1)
            .fillRect(0, 0, VIEW_W, VIEW_H);
        this.add.tileSprite(0, 0, VIEW_W, VIEW_H, 'trees').setOrigin(0);
        this.add.tileSprite(0, 0, VIEW_W, VIEW_H, 'canopy').setOrigin(0);

        this.add.text(cx, 130, 'VOID DASH', {
            fontFamily: FONT, fontSize: 80, color: '#f8f0e0',
            stroke: '#1a1420', strokeThickness: 14,
        }).setOrigin(0.5);

        this.add.image(cx - 70, 270, 'p0_run0').setScale(3);
        this.add.image(cx + 70, 270, 'p1_run1').setScale(3).setFlipX(true);

        const body = [
            'Race through the tunnels. Run, sprint, double',
            'jump, slide down walls and kick off them.',
            'Get a screen ahead and your rival is out.',
            'Spikes kill. First to the finish wins.',
            'Everyone gets faster as the race goes on!',
            '',
            '         MOVE  JUMP   SPRINT    ITEM',
            'RED      A D   W/SPC  L-SHIFT   S',
            'GREEN    < >   UP     R-SHIFT   DOWN',
        ];
        this.add.text(cx, 510, body.join('\n'), {
            fontFamily: FONT, fontSize: 16, color: '#f8f0e0', align: 'left',
            stroke: '#1a1420', strokeThickness: 5, lineSpacing: 10,
        }).setOrigin(0.5);

        const start = this.add.text(cx, 730, 'PRESS SPACE', {
            fontFamily: FONT, fontSize: 28, color: '#ffd060',
            stroke: '#1a1420', strokeThickness: 8,
        }).setOrigin(0.5);
        this.tweens.add({ targets: start, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });

        const go = () => this.scene.start('Game', { seed: (Math.random() * 2 ** 31) >>> 0 });
        this.input.keyboard!.once('keydown-SPACE', go);
        this.input.keyboard!.once('keydown-ENTER', go);
        this.input.once('pointerdown', go);
    }
}
