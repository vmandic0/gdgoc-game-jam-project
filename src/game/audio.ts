import { Scene } from 'phaser';

/** key -> file in public/assets/audio */
const FILES: Record<string, string> = {
    jump: 'jump.ogg',
    win: 'win.wav',
    step: 'step.ogg',
    box_hit: 'box_hit.ogg',
    powerup: 'powerup.ogg',
    start: 'start.ogg',
    death: 'death.ogg',
    slide: 'slide.ogg',
    payment: 'payment.ogg',
    banana: 'banana.mp3',
    whip: 'whip.wav',
    music_loop: 'music_loop.wav',
};

const MUSIC_MENU = 0.35;
let music: Phaser.Sound.BaseSound | undefined;

export function preloadAudio(scene: Scene) {
    const prev = scene.load.path;
    scene.load.setPath('');
    for (const [key, file] of Object.entries(FILES)) scene.load.audio(key, `assets/audio/${file}`);
    scene.load.setPath(prev);
}

/** Starts the music loop once; it keeps playing across scenes. */
export function startMusic(scene: Scene) {
    if (music || !scene.cache.audio.exists('music_loop')) return;
    music = scene.sound.add('music_loop', { loop: true, volume: MUSIC_MENU });
    music.play();
}

export function setMusicVolume(v: number) {
    if (music) (music as unknown as { volume: number }).volume = v;
}

/** Plays a one-shot sound. Does nothing if the file failed to load, so a missing sound never crashes the game. */
export function sfx(scene: Scene, key: string, volume = 0.5) {
    if (!scene.cache.audio.exists(key)) return;
    scene.sound.play(key, { volume });
}