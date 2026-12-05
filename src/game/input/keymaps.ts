/**
 * Keyboard layouts (KeyboardEvent.code values, so Left and Right Shift can belong to
 * different players). Change controls here; the HUD and menus read the labels from here too.
 */
export interface KeyMap {
    label: string;
    left: string[]; right: string[]; jump: string[]; sprint: string[]; item: string[];
}

/** Local versus: one layout per player, so its length is the number of players. */
export const LOCAL_KEYMAPS: KeyMap[] = [
    { label: 'A D move  W jump  L-SHIFT sprint  S item', left: ['KeyA'], right: ['KeyD'], jump: ['KeyW'], sprint: ['ShiftLeft'], item: ['KeyS'] },
    { label: 'ARROWS move/jump  R-SHIFT sprint  DOWN item', left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp'], sprint: ['ShiftRight', 'Slash'], item: ['ArrowDown'] },
];

/** One player alone (single player, online): both layouts work, plus Space to jump. */
export const SOLO_KEYMAP: KeyMap = {
    label: 'ARROWS / WASD move  UP / W / SPACE jump  SHIFT sprint  DOWN / S item',
    left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], jump: ['KeyW', 'ArrowUp', 'Space'],
    sprint: ['ShiftLeft', 'ShiftRight'], item: ['KeyS', 'ArrowDown'],
};

export const ALL_GAME_KEYS = new Set(
    [...LOCAL_KEYMAPS, SOLO_KEYMAP].flatMap(k => [...k.left, ...k.right, ...k.jump, ...k.sprint, ...k.item]),
);
