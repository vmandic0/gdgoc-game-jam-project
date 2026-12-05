import { Scene } from 'phaser';

/** Runs on top of Game, unzoomed: the HUD and the pause menu live here. */
export class Overlay extends Scene {
    constructor() { super('Overlay'); }

    create(data: { ready: (scene: Scene) => void }) { data.ready(this); }
}
