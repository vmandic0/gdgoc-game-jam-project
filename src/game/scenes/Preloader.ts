import { Scene } from 'phaser';
import { buildAssets, preloadAssets } from '../assets/loader';

export class Preloader extends Scene {
    constructor() { super('Preloader'); }

    preload() { preloadAssets(this); }

    create() {
        buildAssets(this);
        this.scene.start('MainMenu');
    }
}
