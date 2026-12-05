import { Scene } from 'phaser';
import { MENU_H, MENU_W } from '../../shared/constants';
import { FONT, SKY } from '../assets/generated';

/** Shared look for menu screens: sky, drifting clouds, hills and a title. */
export function backdrop(scene: Scene, title: string, titleSize = 40) {
    scene.cameras.main.setBackgroundColor(SKY);
    const clouds = scene.add.tileSprite(0, 0, MENU_W, MENU_H, 'clouds').setOrigin(0);
    scene.add.tileSprite(0, MENU_H - 260, MENU_W, 260, 'hills').setOrigin(0);
    scene.events.on('update', () => { clouds.tilePositionX += 0.2; });
    scene.add.text(MENU_W / 2, 110, title, {
        fontFamily: FONT, fontSize: titleSize, color: '#fcfcfc', stroke: '#000000', strokeThickness: 10,
    }).setOrigin(0.5);
}

export function label(scene: Scene, x: number, y: number, text: string, size = 12, color = '#fcfcfc') {
    return scene.add.text(x, y, text, {
        fontFamily: FONT, fontSize: size, color, stroke: '#000000', strokeThickness: Math.max(4, size / 3),
        align: 'center', lineSpacing: 8,
    }).setOrigin(0.5);
}
