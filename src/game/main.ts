import { AUTO, Game, Scale } from 'phaser';
import { MENU_H, MENU_W } from '../shared/constants';
import { fullscreenOnTap, toggleFullscreen } from './fullscreen';
import { Boot } from './scenes/Boot';
import { Credits } from './scenes/Credits';
import { CourseSelect } from './scenes/CourseSelect';
import { Game as GameScene } from './scenes/Game';
import { Lobby } from './scenes/Lobby';
import { MainMenu } from './scenes/MainMenu';
import { OnlineMenu } from './scenes/OnlineMenu';
import { Overlay } from './scenes/Overlay';
import { Options } from './scenes/Options';
import { Preloader } from './scenes/Preloader';
import { Results } from './scenes/Results';
import { Shop } from './scenes/Shop';

const config: Phaser.Types.Core.GameConfig = {
    type: AUTO,
    width: MENU_W,
    height: MENU_H,
    parent: 'game-container',
    backgroundColor: '#000000',
    pixelArt: true,
    scale: { mode: Scale.FIT, autoCenter: Scale.CENTER_BOTH },
    scene: [Boot, Preloader, MainMenu, CourseSelect, Options, OnlineMenu, Lobby, GameScene, Overlay, Results, Shop, Credits],
};

const StartGame = (parent: string) => {
    const game = new Game({ ...config, parent });
    fullscreenOnTap();
    // F toggles fullscreen from anywhere (except while typing a name / room code)
    window.addEventListener('keydown', e => {
        const typing = game.scene.isActive('Options') || game.scene.isActive('OnlineMenu');
        if (e.code === 'KeyF' && !typing) toggleFullscreen();
    });
    return game;
};

export default StartGame;
