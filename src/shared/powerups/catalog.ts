import { TICK_RATE } from '../constants';
import type { PowerUpDef } from './types';

/**
 * All power-ups. To add one: add an entry here (and, on the client, an icon in
 * src/game/assets/powerupArt.ts). Nothing else needs to change.
 */
export const POWERUPS: PowerUpDef[] = [
    {
        id: 'speed', name: 'Speed Up', weight: 3,
        description: 'Run and sprint 40% faster for 5 seconds.',
        durationTicks: 5 * TICK_RATE,
        modifyStats: s => { s.runSpeed *= 1.4; s.sprintSpeed *= 1.4; },
    },
    {
        id: 'jump', name: 'Jump Boost', weight: 3,
        description: 'Jump higher for 6 seconds.',
        durationTicks: 6 * TICK_RATE,
        modifyStats: s => { s.jumpVelocity *= 1.22; s.doubleJumpVelocity *= 1.2; s.wallJumpVY *= 1.15; },
    },
    {
        id: 'airjump', name: 'Triple Jump', weight: 2,
        description: 'One extra jump in the air for 8 seconds.',
        durationTicks: 8 * TICK_RATE,
        modifyStats: s => { s.airJumps += 1; },
    },
    {
        id: 'shield', name: 'Spike Shield', weight: 1,
        description: 'Spikes can\'t hurt you for 5 seconds.',
        durationTicks: 5 * TICK_RATE,
        modifyStats: s => { s.spikeImmune = true; },
    },
    {
        id: 'swap', name: 'Swap', weight: 2,
        description: 'Trade places with the runner just ahead of you.',
        activate: ({ state, player }) => {
            const me = state.players[player];
            let target = -1;
            state.players.forEach((p, i) => {
                if (i === player || !p.alive || p.finished || p.progress <= me.progress) return;
                if (target < 0 || p.progress < state.players[target].progress) target = i;
            });
            if (target < 0) return false; // nobody ahead: keep the item
            const other = state.players[target];
            const keys = ['x', 'y', 'vx', 'vy', 'onGround', 'wallDir', 'progress', 'coyote', 'lockTicks'] as const;
            for (const k of keys) {
                const tmp = me[k];
                (me as any)[k] = other[k];
                (other as any)[k] = tmp;
            }
            state.events.push({ type: 'swap', player, other: target });
            return true;
        },
    },
];

const BY_ID = new Map(POWERUPS.map(p => [p.id, p]));

export function powerUp(id: string): PowerUpDef | undefined {
    return BY_ID.get(id);
}

/** Deterministic weighted pick from a uint32 roll. */
export function rollPowerUp(roll: number): string {
    const pool = POWERUPS.filter(p => p.weight > 0);
    const total = pool.reduce((a, p) => a + p.weight, 0);
    let r = (roll / 4294967296) * total;
    for (const p of pool) if ((r -= p.weight) < 0) return p.id;
    return pool[pool.length - 1].id;
}
