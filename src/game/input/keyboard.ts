import type { Input } from '../shared/sim';

/**
 * Where a player's per-tick input comes from. Today both players share one keyboard;
 * for online play, the remote player becomes a NetworkInput fed by the server.
 */
export interface InputSource { read(): Input; destroy?(): void; }

export interface KeyMap { left: string[]; right: string[]; jump: string[]; sprint: string[]; item: string[]; }

// KeyboardEvent.code values, so Left Shift and Right Shift can be different players' keys.
export const P1_KEYS: KeyMap = { left: ['KeyA'], right: ['KeyD'], jump: ['KeyW', 'Space'], sprint: ['ShiftLeft'], item: ['KeyS'] };
export const P2_KEYS: KeyMap = { left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp'], sprint: ['ShiftRight', 'Slash', 'Numpad0'], item: ['ArrowDown'] };

const GAME_KEYS = new Set([...Object.values(P1_KEYS), ...Object.values(P2_KEYS)].flat());

export class KeyboardInput implements InputSource {
    private down = new Set<string>();
    private onDown = (e: KeyboardEvent) => {
        this.down.add(e.code);
        if (GAME_KEYS.has(e.code)) e.preventDefault(); // no page scrolling on arrows / space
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
            sprint: this.any(k.sprint), item: this.any(k.item),
        };
    }

    destroy() {
        window.removeEventListener('keydown', this.onDown);
        window.removeEventListener('keyup', this.onUp);
        window.removeEventListener('blur', this.onBlur);
    }
}
