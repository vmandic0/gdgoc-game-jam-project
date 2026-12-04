import { Scene } from 'phaser';
import type { Input } from '../shared/sim';

/**
 * Where a player's per-tick input comes from. Today both players are on one keyboard;
 * for online play, the remote player becomes a NetworkInput fed by the server.
 */
export interface InputSource { read(): Input; }

export class KeyboardInput implements InputSource {
    private jumpKeys: Phaser.Input.Keyboard.Key[];
    private itemKeys: Phaser.Input.Keyboard.Key[];

    constructor(scene: Scene, jump: string[], item: string[]) {
        const kb = scene.input.keyboard!;
        this.jumpKeys = jump.map(k => kb.addKey(k));
        this.itemKeys = item.map(k => kb.addKey(k));
    }

    read(): Input {
        return {
            jump: this.jumpKeys.some(k => k.isDown),
            item: this.itemKeys.some(k => k.isDown),
        };
    }
}
