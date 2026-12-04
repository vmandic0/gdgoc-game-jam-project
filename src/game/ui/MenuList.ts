import { GameObjects, Scene } from 'phaser';
import { FONT } from '../assets/generated';

/**
 * Keyboard + mouse menu used by every menu screen.
 *  - UP/DOWN (or W/S) to move, ENTER/SPACE to press, LEFT/RIGHT (or A/D) to change a choice,
 *    ESC to go back. Typing goes into the selected text field.
 */
export type MenuItem =
    | { kind: 'button'; label: string | (() => string); action: () => void; enabled?: () => boolean }
    | { kind: 'choice'; label: string; value: () => string; change: (dir: -1 | 1) => void }
    | { kind: 'text'; label: string; value: () => string; set: (v: string) => void; maxLength: number; allowed: RegExp; upper?: boolean; onEnter?: () => void };

export interface MenuOptions { x: number; y: number; spacing?: number; size?: number; onBack?: () => void; }

const NORMAL = '#fcfcfc', SELECTED = '#fce060', DISABLED = '#7c7c7c';

export class MenuList {
    private texts: GameObjects.Text[] = [];
    private index = 0;
    private blink = 0;
    private onKey = (e: KeyboardEvent) => this.key(e);
    private timer: Phaser.Time.TimerEvent;

    constructor(private scene: Scene, private items: MenuItem[], private opts: MenuOptions) {
        const spacing = opts.spacing ?? 44;
        this.texts = items.map((item, i) => {
            const t = scene.add.text(opts.x, opts.y + i * spacing, '', {
                fontFamily: FONT, fontSize: opts.size ?? 20, color: NORMAL, stroke: '#000000', strokeThickness: 6,
            }).setOrigin(0.5).setInteractive({ useHandCursor: true });
            t.on('pointerover', () => { if (this.usable(i)) { this.index = i; this.refresh(); } });
            t.on('pointerdown', (p: Phaser.Input.Pointer) => {
                if (!this.usable(i)) return;
                this.index = i;
                if (item.kind === 'choice') item.change(p.x < t.x ? -1 : 1);
                else if (item.kind === 'button') item.action();
                this.refresh();
            });
            return t;
        });
        while (!this.usable(this.index) && this.index < items.length - 1) this.index++;
        window.addEventListener('keydown', this.onKey);
        scene.events.once('shutdown', () => this.destroy());
        this.timer = scene.time.addEvent({ delay: 400, loop: true, callback: () => { this.blink ^= 1; this.refresh(); } });
        this.refresh();
    }

    get selected() { return this.items[this.index]; }
    get selectedIndex() { return this.index; }

    select(i: number) { this.index = i; this.refresh(); }

    private usable(i: number) {
        const it = this.items[i];
        return it.kind !== 'button' || !it.enabled || it.enabled();
    }

    private move(dir: number) {
        for (let k = 0; k < this.items.length; k++) {
            this.index = (this.index + dir + this.items.length) % this.items.length;
            if (this.usable(this.index)) break;
        }
    }

    private key(e: KeyboardEvent) {
        if (!this.scene.scene.isActive()) return;
        const item = this.selected;
        const typing = item.kind === 'text';
        const code = e.code;
        if (code === 'ArrowUp' || (!typing && code === 'KeyW')) this.move(-1);
        else if (code === 'ArrowDown' || code === 'Tab' || (!typing && code === 'KeyS')) this.move(1);
        else if (code === 'Escape') { this.opts.onBack?.(); return; }
        else if (item.kind === 'choice' && (code === 'ArrowLeft' || code === 'KeyA')) item.change(-1);
        else if (item.kind === 'choice' && (code === 'ArrowRight' || code === 'KeyD' || code === 'Enter' || code === 'Space')) item.change(1);
        else if (item.kind === 'button' && (code === 'Enter' || code === 'Space')) { if (this.usable(this.index)) item.action(); }
        else if (item.kind === 'text') {
            if (code === 'Enter') { item.onEnter ? item.onEnter() : this.move(1); }
            else if (code === 'Backspace') item.set(item.value().slice(0, -1));
            else if (e.key.length === 1 && item.allowed.test(e.key) && item.value().length < item.maxLength) {
                item.set(item.value() + (item.upper ? e.key.toUpperCase() : e.key));
            } else return;
        } else return;
        e.preventDefault();
        if (this.scene.scene.isActive()) this.refresh();
    }

    refresh() {
        this.items.forEach((item, i) => {
            const sel = i === this.index;
            let label: string;
            if (item.kind === 'button') label = typeof item.label === 'function' ? item.label() : item.label;
            else if (item.kind === 'choice') label = `${item.label}  ${sel ? '<' : ' '} ${item.value()} ${sel ? '>' : ' '}`;
            else label = `${item.label}: ${item.value()}${sel && this.blink ? '_' : ' '}`;
            const t = this.texts[i];
            if (!t.active) return;
            t.setText(sel ? `> ${label} <` : label);
            t.setColor(!this.usable(i) ? DISABLED : sel ? SELECTED : NORMAL);
        });
    }

    destroy() {
        window.removeEventListener('keydown', this.onKey);
        this.timer?.remove();
        this.texts.forEach(t => t.destroy());
    }
}
