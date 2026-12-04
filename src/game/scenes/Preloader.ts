import { Scene } from 'phaser';
import { generateTextures } from '../textures';

export class Preloader extends Scene
{
    constructor ()
    {
        super('Preloader');
    }

    create ()
    {
        generateTextures(this);
        this.scene.start('MainMenu');
    }
}
