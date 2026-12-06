import { Scene } from 'phaser';
import { MENU_W } from '../../shared/constants';
import { characterAnim, characterTexture } from '../assets/characterArt';
import { backdrop, label } from '../ui/backdrop';
import { MenuList } from '../ui/MenuList';

/** Who made the art and sound. Keep in step with the Credits section of README.md. */
const ARTWORK = [
    { look: 'red', who: 'MARIO', from: 'by MarioTheGre (deviantart.com)' },
    { look: 'green', who: 'LUIGI', from: "recolor of MarioTheGre's Mario by our team" },
    { look: 'blue', who: 'PRINCESS PEACH', from: 'by Hans460 and itsame (mfgg.net)' },
    { look: 'yellow', who: 'PRINCESS DAISY', from: 'recolor of that Peach model by our team' },
];
const AUDIO = ['Music and sound effects by Kenny', 'freesound.org (CC0, free to use)'];

export class Credits extends Scene {
    constructor() { super('Credits'); }

    create() {
        const cx = MENU_W / 2;
        backdrop(this, 'CREDITS');
        const back = () => this.scene.start('MainMenu');
        const heading = (y: number, text: string) => label(this, cx, y, text, 18, '#fce060');

        heading(180, 'ARTWORK');
        ARTWORK.forEach((a, i) => {
            const y = 245 + i * 62;
            this.add.sprite(330, y + 28, characterTexture(a.look)).setOrigin(0.5, 1).play(characterAnim(a.look, 'idle'));
            label(this, cx, y - 12, a.who, 14);
            label(this, cx, y + 12, a.from, 12);
        });
        label(this, cx, 480, 'Shop skins are these same models, recolored in code by Claude (AI).', 12);
        label(this, cx, 502, 'Cloud artwork (cloud.png): drawn by our team.', 12);

        heading(535, 'AUDIO');
        AUDIO.forEach((line, i) => label(this, cx, 568 + i * 22, line, 12));

        label(this, cx, 625, 'Mario characters belong to Nintendo. Fan project, not affiliated.', 10);
        new MenuList(this, [{ kind: 'button', label: 'BACK', action: back }], { x: cx, y: 675, size: 22, onBack: back });
    }
}
