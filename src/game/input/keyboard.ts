import type { Input } from '../../shared/sim';
import { ALL_GAME_KEYS, KeyMap } from './keymaps';

/** Where a player's per-tick input comes from (keyboard today; a gamepad or touch later). */
export interface InputSource { read(): Input; destroy(): void; }

export class KeyboardInput implements InputSource {
    private down = new Set<string>();
    private onDown = (e: KeyboardEvent) => {
        this.down.add(e.code);
        if (ALL_GAME_KEYS.has(e.code)) e.preventDefault(); // no page scrolling on arrows / space
    };
    private onUp = (e: KeyboardEvent) => this.down.delete(e.code);
    private onBlur = () => this.down.clear();

    constructor(private keys: KeyMap) {
        window.addEventListener('keydown', this.onDown);
        window.addEventListener('keyup', this.onUp);
        window.addEventListener('blur', this.onBlur);
    }

    private any(codes: string[]) { return codes.some(c => this.down.has(c)); }

    read(): Input {
        const k = this.keys;
        return {
            left: this.any(k.left), right: this.any(k.right), jump: this.any(k.jump),
            sprint: this.any(k.sprint), item: this.any(k.item), down: this.any(k.down),
        };
    }

    destroy() {
        window.removeEventListener('keydown', this.onDown);
        window.removeEventListener('keyup', this.onUp);
        window.removeEventListener('blur', this.onBlur);
    }
}
