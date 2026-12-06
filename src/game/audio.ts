import { Scene } from 'phaser';
import { getVolume, setVolume, VOLUME_STEPS } from './storage/settings';

/** key -> file in public/assets/audio */
const FILES: Record<string, string> = {
    jump: 'jump.ogg',
    step: 'step.ogg',
    pre_jump: 'pre_jump.ogg',
    box_hit: 'box_hit.ogg',
    powerup: 'powerup.ogg',
    start: 'start.ogg',
    death: 'death.ogg',
    slide: 'slide.ogg',
    payment: 'payment.ogg',
    banana: 'banana.mp3',
    whip: 'whip.wav',
    win: 'win.mp3',
    select: 'select.ogg',
    menu_open: 'menu_open.ogg',
    maximize: 'maximize.ogg',
    minimize: 'minimize.ogg',
    color_change: 'color_change.ogg',
    music_loop: 'music_loop.wav',
};

/** How loud each sound is (0 to 1). Change the numbers here to mix. */
const VOLUMES: Record<string, number> = {
    jump: 0.5,
    step: 0.25,
    pre_jump: 0.4,
    box_hit: 0.8,
    powerup: 0.8,
    start: 0.9,
    death: 0.8,
    slide: 0.35,
    payment: 0.8,
    banana: 0.9,
    whip: 0.9,
    win: 1,
    select: 0.7,
    menu_open: 0.7,
    maximize: 0.7,
    minimize: 0.7,
    color_change: 0.7,
};
const DEFAULT_VOLUME = 0.7;

const MUSIC_MENU = 0.35;
let music: Phaser.Sound.BaseSound | undefined;

export function preloadAudio(scene: Scene) {
    const prev = scene.load.path;
    scene.load.setPath('');
    for (const [key, file] of Object.entries(FILES)) scene.load.audio(key, `assets/audio/${file}`);
    scene.load.setPath(prev);
}

/**
 * Applies the saved master volume (Options -> SOUND) to every sound in the game. Curved, because
 * ears hear loudness on a log scale: 1 is quiet (~3%), 5 is ~35%, 7 ~59%, 10 is full.
 */
export function applyMasterVolume(scene: Scene) {
    scene.sound.volume = (getVolume() / VOLUME_STEPS) ** 1.5;
}

/** Changes the master volume by `step` (clamped to 0..10), saves it and applies it right away. */
export function changeMasterVolume(scene: Scene, step: number) {
    setVolume(getVolume() + step);
    applyMasterVolume(scene);
}

/** Starts the music loop once; it keeps playing across scenes. */
export function startMusic(scene: Scene) {
    if (music || !scene.cache.audio.exists('music_loop')) return;
    const m = scene.sound.add('music_loop', { loop: true, volume: MUSIC_MENU });
    music = m;
    // Browsers block sound until the first click or key press: wait for it, then start.
    if (scene.sound.locked) scene.sound.once('unlocked', () => m.play());
    else m.play();
}

export function setMusicVolume(v: number) {
    if (music) (music as unknown as { volume: number }).volume = v;
}

/** Plays a one-shot sound. Does nothing if the file failed to load, so a missing sound never crashes the game. */
export function sfx(scene: Scene, key: string, volume: number = VOLUMES[key] ?? DEFAULT_VOLUME) {
    if (!scene.cache.audio.exists(key)) return;
    scene.sound.play(key, { volume });
}