/**
 * Keyboard layouts (KeyboardEvent.code values, so each physical key can belong to a
 * different player). Change controls here; the HUD and menus read the labels from here too.
 */
export interface KeyMap {
    label: string;
    left: string[]; right: string[]; jump: string[]; down: string[]; item: string[];
}

/** Local versus: one layout per player, so its length is the number of players. */
export const LOCAL_KEYMAPS: KeyMap[] = [
    { label: 'A D move  W jump  S drop  E item', left: ['KeyA'], right: ['KeyD'], jump: ['KeyW'], down: ['KeyS'], item: ['KeyE'] },
    { label: 'ARROWS move/jump/drop  SPACE / ENTER item', left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp'], down: ['ArrowDown'], item: ['Space', 'Enter'] },
];

/** One player alone (single player, online): both layouts' movement keys work, E uses the item. */
export const SOLO_KEYMAP: KeyMap = {
    label: 'ARROWS / WASD move  UP / W jump  DOWN / S drop  E item',
    left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], jump: ['KeyW', 'ArrowUp'],
    down: ['KeyS', 'ArrowDown'], item: ['KeyE'],
};

export const ALL_GAME_KEYS = new Set(
    [...LOCAL_KEYMAPS, SOLO_KEYMAP].flatMap(k => [...k.left, ...k.right, ...k.jump, ...k.down, ...k.item]),
);
