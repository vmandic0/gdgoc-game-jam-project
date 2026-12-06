import { Scene } from 'phaser';
import { SKINS } from '../../shared/skins';
import { CHARACTER_ART, CharacterArt, characterAnim, characterTexture, Pose } from './characterArt';
import { generateDeathArt, preloadDeathArt } from './deathArt';
import { CLOUD_IMAGE, CLOUD_URL, generateWorldTextures } from './generated';
import { generatePixelRunner } from './pixelRunner';
import { generatePowerUpArt, preloadPowerUpArt } from './powerupArt';
import { generateSkinArt } from './skinArt';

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
    preloadDeathArt(scene);
    scene.load.image(CLOUD_IMAGE, CLOUD_URL);
}

/** Generate built-in textures and register animations (call from the same scene's create). */
export function buildAssets(scene: Scene) {
    generateWorldTextures(scene);
    generatePowerUpArt(scene);
    generateDeathArt(scene);
    for (const [id, art] of Object.entries(CHARACTER_ART)) {
        const key = characterTexture(id);
        if (!scene.textures.exists(key)) generatePixelRunner(scene, key, art.pixelColor ?? 0x808080);
        addAnims(scene, id, art);
    }
    // Skins repaint their character's sheet, so they come after it exists.
    generateSkinArt(scene);
    for (const skin of SKINS) addAnims(scene, skin.id, CHARACTER_ART[skin.character]);
}

/** `look` is a character id or a skin id. */
function addAnims(scene: Scene, look: string, art: CharacterArt) {
    for (const [pose, anim] of Object.entries(art.anims) as [Pose, { frames: number[]; fps?: number }][]) {
        scene.anims.create({
            key: characterAnim(look, pose),
            frames: scene.anims.generateFrameNumbers(characterTexture(look), { frames: anim.frames }),
            frameRate: anim.fps ?? 8,
            repeat: -1,
        });
    }
}
