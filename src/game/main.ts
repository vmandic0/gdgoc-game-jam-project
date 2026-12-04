import { Boot } from './scenes/Boot';
import { GameOver } from './scenes/GameOver';
import { Game as MainGame } from './scenes/Game';
import { MainMenu } from './scenes/MainMenu';
import { AUTO, Game, Scale } from 'phaser';
import { Preloader } from './scenes/Preloader';
import { toggleFullscreen } from './fullscreen';
import { VIEW_H, VIEW_W } from '../shared/constants';

const config: Phaser.Types.Core.GameConfig = {
    type: AUTO,
    width: VIEW_W,
    height: VIEW_H,
    parent: 'game-container',
    backgroundColor: '#000000',
    pixelArt: true,
    scale: { mode: Scale.FIT, autoCenter: Scale.CENTER_BOTH },
    scene: [Boot, Preloader, MainMenu, MainGame, GameOver],
};

const StartGame = (parent: string) => {
    const game = new Game({ ...config, parent });
    // F toggles fullscreen from anywhere
    window.addEventListener('keydown', e => {
        if (e.code === 'KeyF') toggleFullscreen();
    });
    return game;
}

export default StartGame;
