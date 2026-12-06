import { load, save } from './storage';

/** Master sound volume, 0 (off) to 10 (full). Covers music and effects. */
export const VOLUME_STEPS = 10;

export function getVolume(): number {
    const v = load<number>('volume', 7);
    return Number.isFinite(v) ? Math.max(0, Math.min(VOLUME_STEPS, Math.round(v))) : 7;
}

export function setVolume(v: number) {
    save('volume', Math.max(0, Math.min(VOLUME_STEPS, Math.round(v))));
}
