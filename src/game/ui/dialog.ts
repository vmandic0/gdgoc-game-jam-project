import { Scene } from 'phaser';
import { label } from './backdrop';
import { MenuItem, MenuList } from './MenuList';

export interface Dialog { close(): void; }

/** A modal box over the current scene: dimmed background, a title and a menu. */
export function dialog(scene: Scene, title: string, items: MenuItem[], onBack: () => void, backKey?: string): Dialog {
    const w = scene.scale.width, h = scene.scale.height;
    const shade = scene.add.rectangle(0, 0, w, h, 0x000000, 0.7).setOrigin(0).setDepth(2000).setInteractive();
    const text = label(scene, w / 2, h / 2 - 110, title, 22).setDepth(2001);
    const menu = new MenuList(scene, items, { x: w / 2, y: h / 2 - 20, spacing: 56, size: 24, onBack, backKey, modal: true, depth: 2001 });
    return { close: () => { menu.destroy(); shade.destroy(); text.destroy(); } };
}

/** "Are you sure?" YES / NO. NO (and ESC) is selected by default. */
export function confirmDialog(scene: Scene, question: string, onYes: () => void, onNo: () => void = () => {}): Dialog {
    let box: Dialog;
    const answer = (fn: () => void) => () => { box.close(); fn(); };
    box = dialog(scene, `${question}\n\nARE YOU SURE?`, [
        { kind: 'button', label: 'NO', action: answer(onNo) },
        { kind: 'button', label: 'YES', action: answer(onYes) },
    ], answer(onNo));
    return box;
}
