import { Scene } from 'phaser';
import { CHARACTERS } from '../../shared/characters';
import { VIEW_W } from '../../shared/constants';
import { characterAnim, characterTexture } from '../assets/characterArt';
import { enterFullscreen } from '../fullscreen';
import { backdrop, label } from '../ui/backdrop';
import { MenuList } from '../ui/MenuList';

export class MainMenu extends Scene {
    constructor() { super('MainMenu'); }

    create(data: { message?: string }) {
        const cx = VIEW_W / 2;
        backdrop(this, 'VOID DASH', 80);
        CHARACTERS.forEach((c, i) => {
            const x = cx + (i - (CHARACTERS.length - 1) / 2) * 90;
            this.add.sprite(x, 250, characterTexture(c.id)).setScale(2.5).setOrigin(0.5, 1).play(characterAnim(c.id, 'run')).setFlipX(i >= 2);
        });

        const go = (scene: string, d: object = {}) => { enterFullscreen(); this.scene.start(scene, d); };
        new MenuList(this, [
            { kind: 'button', label: 'SINGLE PLAYER', action: () => go('CourseSelect', { mode: 'single' }) },
            { kind: 'button', label: 'LOCAL VERSUS', action: () => go('CourseSelect', { mode: 'local' }) },
            { kind: 'button', label: 'ONLINE', action: () => go('OnlineMenu') },
            { kind: 'button', label: 'OPTIONS', action: () => this.scene.start('Options') },
        ], { x: cx, y: 330, spacing: 56, size: 26 });

        label(this, cx, 590, [
            'SINGLE: race the clock   LOCAL: 2-4 players, one keyboard',
            'ONLINE: 2-4 players, different computers',
            'F = fullscreen',
        ].join('\n'), 12);
        if (data?.message) label(this, cx, 680, data.message, 12, '#ff8080');
    }
}
