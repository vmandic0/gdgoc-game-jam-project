/**
 * Keyboard layouts (KeyboardEvent.code values, so each physical key can belong to a
 * different player). Change controls here; the HUD and menus read the labels from here too.
 */
export interface KeyMap {
    label: string;
    left: string[]; right: string[]; jump: string[]; item: string[];
}

/** Local versus: one layout per player, so its length is the number of players. */
export const LOCAL_KEYMAPS: KeyMap[] = [
    { label: 'A D move  W jump  S item', left: ['KeyA'], right: ['KeyD'], jump: ['KeyW'], item: ['KeyS'] },
    { label: 'ARROWS move/jump  DOWN item', left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp'], item: ['ArrowDown'] },
];

/** One player alone (single player, online): both layouts work, plus Space to jump. */
export const SOLO_KEYMAP: KeyMap = {
    label: 'ARROWS / WASD move  UP / W / SPACE jump  DOWN / S item',
    left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], jump: ['KeyW', 'ArrowUp', 'Space'],
    item: ['KeyS', 'ArrowDown'],
};

export const ALL_GAME_KEYS = new Set(
    [...LOCAL_KEYMAPS, SOLO_KEYMAP].flatMap(k => [...k.left, ...k.right, ...k.jump, ...k.item]),
);
