import { Scene } from 'phaser';
import { CHARACTERS } from '../../shared/characters';
import { MENU_W } from '../../shared/constants';
import { characterAnim, characterTexture } from '../assets/characterArt';
import { enterFullscreen } from '../fullscreen';
import { myLook } from '../shop/wardrobe';
import { backdrop, label } from '../ui/backdrop';
import { MenuList } from '../ui/MenuList';

export class MainMenu extends Scene {
    constructor() { super('MainMenu'); }

    create(data: { message?: string }) {
        const cx = MENU_W / 2;
        backdrop(this, 'ULTRA MARIO', 80);
        CHARACTERS.forEach((c, i) => {
            const x = cx + (i - (CHARACTERS.length - 1) / 2) * 90;
            const look = myLook(c.id) ?? c.id;
            this.add.sprite(x, 250, characterTexture(look)).setScale(1.6).setOrigin(0.5, 1).play(characterAnim(look, 'run')).setFlipX(i >= 2);
        });

        const go = (scene: string, d: object = {}) => { enterFullscreen(); this.scene.start(scene, d); };
        new MenuList(this, [
            { kind: 'button', label: 'SINGLEPLAYER', action: () => go('CourseSelect', { mode: 'single' }) },
            { kind: 'button', label: 'LOCAL MULTIPLAYER', action: () => go('CourseSelect', { mode: 'local' }) },
            { kind: 'button', label: 'ONLINE', action: () => go('OnlineMenu') },
            { kind: 'button', label: 'SHOP', action: () => this.scene.start('Shop') },
            { kind: 'button', label: 'OPTIONS', action: () => this.scene.start('Options') },
            { kind: 'button', label: 'CREDITS', action: () => this.scene.start('Credits') },
        ], { x: cx, y: 330, spacing: 56, size: 26 });

        if (data?.message) label(this, cx, 680, data.message, 12, '#ff8080');
    }
}
