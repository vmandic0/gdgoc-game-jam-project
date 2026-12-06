import { Scene } from 'phaser';
import { FONT } from '../assets/generated';
import { buildAssets, preloadAssets } from '../assets/loader';
import { applyMasterVolume, preloadAudio, startMusic } from '../audio';
import { isTouchDevice } from '../input/touch';
import { takePaymentResult } from '../shop/api';

export class Preloader extends Scene {
    constructor() { super('Preloader'); }

    preload() {
        preloadAssets(this);
        preloadAudio(this);
    }

    create() {
        buildAssets(this);
        applyMasterVolume(this);
        startMusic(this);

        // The browser only allows sound after a click or key press,
        // so wait for one here. The music starts the moment it happens.
        const { width, height } = this.scale;
        const prompt = this.add.text(width / 2, height / 2, isTouchDevice() ? 'TAP TO START' : 'CLICK OR PRESS ANY KEY', {
            fontFamily: FONT, fontSize: 28, color: '#fce060', stroke: '#000000', strokeThickness: 6,
        }).setOrigin(0.5);
        this.tweens.add({ targets: prompt, alpha: 0.3, duration: 600, yoyo: true, repeat: -1 });

        // Back from Payten's payment page? Go straight to the shop with the outcome.
        const paid = takePaymentResult();
        const go = () => (paid ? this.scene.start('Shop', { result: paid }) : this.scene.start('MainMenu'));
        this.input.once('pointerdown', go);
        this.input.keyboard?.once('keydown', go);
    }
}