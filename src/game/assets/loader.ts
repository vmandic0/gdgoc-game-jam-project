import { Scene } from 'phaser';
import { CHARACTER_ART, characterAnim, characterTexture, Pose } from './characterArt';
import { CLOUD_IMAGE, CLOUD_URL, generateWorldTextures } from './generated';
import { generatePixelRunner } from './pixelRunner';
import { generatePowerUpArt, preloadPowerUpArt } from './powerupArt';

/** Queue every asset file (call from a scene's preload). */
export function preloadAssets(scene: Scene) {
    for (const [id, art] of Object.entries(CHARACTER_ART)) {
        if (art.sheet) {
            scene.load.spritesheet(characterTexture(id), art.sheet.url, {
                frameWidth: art.sheet.frameWidth, frameHeight: art.sheet.frameHeight,
            });
        }
    }
    preloadPowerUpArt(scene);
    scene.load.image(CLOUD_IMAGE, CLOUD_URL);
}

/** Generate built-in textures and register animations (call from the same scene's create). */
export function buildAssets(scene: Scene) {
    generateWorldTextures(scene);
    generatePowerUpArt(scene);
    for (const [id, art] of Object.entries(CHARACTER_ART)) {
        const key = characterTexture(id);
        if (!scene.textures.exists(key)) generatePixelRunner(scene, key, art.pixelColor ?? 0x808080);
        for (const [pose, anim] of Object.entries(art.anims) as [Pose, { frames: number[]; fps?: number }][]) {
            scene.anims.create({
                key: characterAnim(id, pose),
                frames: scene.anims.generateFrameNumbers(key, { frames: anim.frames }),
                frameRate: anim.fps ?? 8,
                repeat: -1,
            });
        }
    }
}
