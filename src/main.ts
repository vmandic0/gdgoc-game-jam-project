import '@fontsource/press-start-2p';
import StartGame from './game/main';

document.addEventListener('DOMContentLoaded', async () => {

    // Make sure the pixel font is ready before Phaser renders any text with it.
    await document.fonts.load('16px "Press Start 2P"').catch(() => undefined);
    const game = StartGame('game-container');
    // Handy for debugging from the browser console in dev builds only.
    if (import.meta.env.DEV) (window as any).game = game;

});