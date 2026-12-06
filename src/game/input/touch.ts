/**
 * On-screen buttons for phones and tablets. They press the same keys the keyboard does
 * (single player / online layout: arrows + E, and P for pause), by sending key events to the
 * window, so the game itself doesn't know the difference.
 *
 * Left thumb: LEFT / RIGHT. Right thumb: JUMP above DROP, with ITEM to their left.
 * A thumb can slide from one button to the next without lifting.
 */

export const isTouchDevice = () =>
    typeof window !== 'undefined' && (window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window);

interface Button { code: string; label: string; cls: string; }
const BUTTONS: Button[] = [
    { code: 'ArrowLeft', label: '◀', cls: 'tc-left' },
    { code: 'ArrowRight', label: '▶', cls: 'tc-right' },
    { code: 'ArrowUp', label: '▲', cls: 'tc-up' },
    { code: 'ArrowDown', label: '▼', cls: 'tc-down' },
    { code: 'KeyE', label: 'ITEM', cls: 'tc-item' },
    { code: 'KeyP', label: 'II', cls: 'tc-pause' },
];

let root: HTMLDivElement | null = null;
const held = new Set<string>();

function send(type: 'keydown' | 'keyup', code: string) {
    window.dispatchEvent(new KeyboardEvent(type, { code, bubbles: true }));
}

/** Work out which buttons are under a finger now, and press / release the difference. */
function sync(e: TouchEvent) {
    e.preventDefault();
    const now = new Set<string>();
    for (const t of Array.from(e.touches)) {
        const el = document.elementFromPoint(t.clientX, t.clientY) as HTMLElement | null;
        const code = el?.closest<HTMLElement>('[data-code]')?.dataset.code;
        if (code) now.add(code);
    }
    for (const code of held) if (!now.has(code)) { held.delete(code); send('keyup', code); }
    for (const code of now) if (!held.has(code)) { held.add(code); send('keydown', code); }
    root?.querySelectorAll<HTMLElement>('[data-code]').forEach(b => b.classList.toggle('tc-on', held.has(b.dataset.code!)));
}

function create() {
    root = document.createElement('div');
    root.id = 'touch-controls';
    for (const b of BUTTONS) {
        const el = document.createElement('div');
        el.className = `tc-btn ${b.cls}`;
        el.dataset.code = b.code;
        el.textContent = b.label;
        root.appendChild(el);
    }
    for (const type of ['touchstart', 'touchmove', 'touchend', 'touchcancel'] as const) {
        root.addEventListener(type, sync, { passive: false });
    }
    document.getElementById('app')?.appendChild(root);
}

/** Show the buttons (on touch devices only) while a race is on screen. */
export function showTouchControls(visible: boolean) {
    if (!isTouchDevice()) return;
    if (!root) create();
    root!.style.display = visible ? 'block' : 'none';
    if (!visible) {
        for (const code of held) send('keyup', code);
        held.clear();
        root!.querySelectorAll('.tc-on').forEach(b => b.classList.remove('tc-on'));
    }
}
