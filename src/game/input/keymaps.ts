/**
 * Keyboard layouts (KeyboardEvent.code values, so Left and Right Shift can belong to
 * different players). Change controls here; the HUD and menus read the labels from here too.
 */
export interface KeyMap {
    label: string;
    left: string[]; right: string[]; jump: string[]; down: string[]; sprint: string[]; item: string[];
}

export const LOCAL_KEYMAPS: KeyMap[] = [
    { label: 'A D move  W jump  S drop  L-SHIFT sprint  E item', left: ['KeyA'], right: ['KeyD'], jump: ['KeyW'], down: ['KeyS'], sprint: ['ShiftLeft'], item: ['KeyE', 'KeyQ'] },
    { label: 'ARROWS move/jump/drop  R-SHIFT sprint  ENTER item', left: ['ArrowLeft'], right: ['ArrowRight'], jump: ['ArrowUp'], down: ['ArrowDown'], sprint: ['ShiftRight', 'Slash'], item: ['Enter', 'Period'] },
    { label: 'J L move  I jump  K drop  U sprint  O item', left: ['KeyJ'], right: ['KeyL'], jump: ['KeyI'], down: ['KeyK'], sprint: ['KeyU'], item: ['KeyO'] },
    { label: 'NUM 4 6 move  8 jump  5 drop  0 sprint  9 item', left: ['Numpad4'], right: ['Numpad6'], jump: ['Numpad8'], down: ['Numpad5', 'Numpad2'], sprint: ['Numpad0'], item: ['Numpad9', 'NumpadEnter'] },
];

/** One player alone (single player, online): both layouts work, plus Space to jump. */
export const SOLO_KEYMAP: KeyMap = {
    label: 'ARROWS / WASD move  UP / W / SPACE jump  DOWN / S drop  SHIFT sprint  E / ENTER item',
    left: ['KeyA', 'ArrowLeft'], right: ['KeyD', 'ArrowRight'], jump: ['KeyW', 'ArrowUp', 'Space'],
    down: ['KeyS', 'ArrowDown'], sprint: ['ShiftLeft', 'ShiftRight'], item: ['KeyE', 'KeyQ', 'Enter'],
};

export const ALL_GAME_KEYS = new Set(
    [...LOCAL_KEYMAPS, SOLO_KEYMAP].flatMap(k => [...k.left, ...k.right, ...k.jump, ...k.down, ...k.sprint, ...k.item]),
);
