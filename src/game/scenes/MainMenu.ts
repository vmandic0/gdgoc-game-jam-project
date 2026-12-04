import { Scene } from 'phaser';
import { VIEW_H, VIEW_W } from '../../shared/constants';
import { FONT, SKY } from '../textures';
import { enterFullscreen } from '../fullscreen';

export class MainMenu extends Scene
{
    constructor ()
    {
        super('MainMenu');
    }

    create ()
    {
        const cx = VIEW_W / 2;
        this.cameras.main.setBackgroundColor(SKY);
        this.add.tileSprite(0, 0, VIEW_W, VIEW_H, 'clouds').setOrigin(0);
        this.add.tileSprite(0, VIEW_H - 260, VIEW_W, 260, 'hills').setOrigin(0);

        this.add.text(cx, 110, 'VOID DASH', {
            fontFamily: FONT, fontSize: 80, color: '#fcfcfc',
            stroke: '#000000', strokeThickness: 14,
        }).setOrigin(0.5);

        this.add.image(cx - 70, 240, 'p0_run0').setScale(3);
        this.add.image(cx + 70, 240, 'p1_run1').setScale(3).setFlipX(true);

        const body = [
            'Race through the tunnels. Run, sprint, double',
            'jump, slide down walls and kick off them.',
            'Get a screen ahead and your rival is out.',
            'Spikes kill. First to the finish wins.',
            'Press F for fullscreen.',
            '',
            '         MOVE  JUMP   SPRINT    ITEM',
            'RED      A D   W/SPC  L-SHIFT   S',
            'GREEN    < >   UP     R-SHIFT   DOWN',
        ];
        this.add.text(cx, 470, body.join('\n'), {
            fontFamily: FONT, fontSize: 16, color: '#fcfcfc', align: 'left',
            stroke: '#000000', strokeThickness: 5, lineSpacing: 10,
        }).setOrigin(0.5);

        const start = this.add.text(cx, 670, 'PRESS SPACE', {
            fontFamily: FONT, fontSize: 28, color: '#ffd060',
            stroke: '#000000', strokeThickness: 8,
        }).setOrigin(0.5);
        this.tweens.add({ targets: start, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });

        const go = () => {
            // Starting a race is a user gesture, so we're allowed to go fullscreen here.
            enterFullscreen();
            this.scene.start('Game', { seed: (Math.random() * 2 ** 31) >>> 0 });
        };
        this.input.keyboard!.once('keydown-SPACE', go);
        this.input.keyboard!.once('keydown-ENTER', go);
        this.input.once('pointerdown', go);
    }
}
