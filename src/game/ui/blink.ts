import { GameObjects, Scene } from 'phaser';

/** Makes a text blink between two colours (and dims it in between), forever. For records and the like. */
export function blink(scene: Scene, text: GameObjects.Text, colors: [string, string] = ['#fce060', '#ff5050'], periodMs = 260) {
    let on = true;
    scene.time.addEvent({
        delay: periodMs, loop: true,
        callback: () => { on = !on; text.setColor(on ? colors[0] : colors[1]).setAlpha(on ? 1 : 0.35); },
    });
    return text;
}
