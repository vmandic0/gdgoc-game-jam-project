import { Scene } from 'phaser';
import { buildAssets, preloadAssets } from '../assets/loader';
import { preloadAudio, startMusic } from '../audio';

export class Preloader extends Scene {
    constructor() { super('Preloader'); }

    preload() {
        preloadAssets(this);
        preloadAudio(this);
    }

    create() {
        buildAssets(this);
        startMusic(this);
        this.scene.start('MainMenu');
    }
}