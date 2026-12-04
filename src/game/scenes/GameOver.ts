import { Scene } from 'phaser';
import { PLAYER_NAMES, VIEW_W } from '../../shared/constants';
import { FONT, PLAYER_COLORS } from '../textures';

export interface GameOverData { winner: number; reason: string; }

export class GameOver extends Scene
{
    constructor ()
    {
        super('GameOver');
    }

    create (data: GameOverData)
    {
        const cx = VIEW_W / 2;
        const color = data.winner >= 0
            ? '#' + PLAYER_COLORS[data.winner].main.toString(16).padStart(6, '0')
            : '#ffffff';
        const title = data.winner >= 0 ? `${PLAYER_NAMES[data.winner].toUpperCase()} WINS!` : 'DRAW!';

        this.cameras.main.setBackgroundColor(0x000000);
        if (data.winner >= 0) this.add.image(cx, 240, `p${data.winner}_jump`).setScale(4);

        this.add.text(cx, 400, title, {
            fontFamily: FONT, fontSize: 56, color,
        }).setOrigin(0.5);
        this.add.text(cx, 490, data.reason, {
            fontFamily: FONT, fontSize: 18, color: '#ffffff',
        }).setOrigin(0.5);
        this.add.text(cx, 660, 'SPACE: REMATCH    ESC: MENU', {
            fontFamily: FONT, fontSize: 16, color: '#bbbbbb',
        }).setOrigin(0.5);

        // Small delay so a held jump key doesn't instantly skip this screen.
        this.time.delayedCall(500, () => {
            this.input.keyboard!.once('keydown-SPACE', () =>
                this.scene.start('Game', { seed: (Math.random() * 2 ** 31) >>> 0 }));
            this.input.keyboard!.once('keydown-ESC', () => this.scene.start('MainMenu'));
        });
    }
}
