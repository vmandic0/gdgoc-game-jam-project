import { MAX_SPEED, TICK_RATE } from '../constants';
import { newBanana } from '../sim/match';
import { fireHook } from './hook';
import type { PowerUpDef } from './types';

const SLOWED_TICKS = Math.round(2.5 * TICK_RATE);

/**
 * All power-ups. To add one: add an entry here (and, on the client, an icon in
 * src/game/assets/powerupArt.ts). Nothing else needs to change.
 */
export const POWERUPS: PowerUpDef[] = [
    {
        id: 'speed', name: 'Speed Up', weight: 3,
        description: 'Run 40% faster for 5 seconds.',
        durationTicks: 5 * TICK_RATE,
        modifyStats: s => { s.runSpeed *= 1.4; },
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
        id: 'swap', name: 'Swap', weight: 2, multiplayerOnly: true,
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
            const keys = ['x', 'y', 'vx', 'vy', 'onGround', 'slope', 'wallDir', 'wallStick', 'progress', 'coyote', 'lockTicks'] as const;
            for (const k of keys) {
                const tmp = me[k];
                (me as any)[k] = other[k];
                (other as any)[k] = tmp;
            }
            state.events.push({ type: 'swap', player, other: target });
            return true;
        },
    },
    {
        id: 'dash', name: 'Rocket Dash', weight: 3,
        description: 'Blast forward at top speed. Keep holding the direction to keep the momentum.',
        activate: ({ state, player }) => {
            const me = state.players[player];
            me.vx = me.facing * MAX_SPEED;
            me.vy = Math.min(me.vy, -180);
            me.onGround = false; me.slope = 0; me.wallDir = 0; me.lockTicks = 0;
            return true;
        },
    },
    {
        id: 'feather', name: 'Feather', weight: 2,
        description: 'Low gravity for 6 seconds: float over gaps, jump way higher.',
        durationTicks: 6 * TICK_RATE,
        modifyStats: s => { s.gravityScale *= 0.55; },
    },
    {
        id: 'shock', name: 'Shockwave', weight: 2, multiplayerOnly: true,
        description: 'Everyone ahead of you is slowed for 2.5 seconds (spike shields block it).',
        activate: ({ state, player }) => {
            const me = state.players[player];
            const hit = state.players.filter((p, i) =>
                i !== player && p.alive && !p.finished && p.progress > me.progress && !p.effects.some(e => e.id === 'shield'));
            if (!hit.length) return false; // nobody to hit: keep the item
            for (const p of hit) {
                p.effects = p.effects.filter(e => e.id !== 'slowed');
                p.effects.push({ id: 'slowed', ticks: SLOWED_TICKS });
            }
            return true;
        },
    },
    {
        id: 'banana', name: 'Banana', weight: 3, multiplayerOnly: true,
        description: 'Throw a peel the way you hold (or face). Others slip on it and slow down.',
        activate: ({ state, player, input }) => {
            const me = state.players[player];
            const dir = input.left === input.right ? me.facing : input.left ? -1 : 1;
            state.bananas.push(newBanana(me, dir, player));
            return true;
        },
    },
    {
        id: 'hook', name: 'Hook', weight: 2, multiplayerOnly: true,
        description: 'Hook the nearest runner in sight: you both end up half way between.',
        activate: fireHook,
    },
    {
        // Not in boxes: what a banana peel does.
        id: 'slip', name: 'Slipped', weight: 0,
        description: 'Slipped on a banana.',
        durationTicks: Math.round(1.8 * TICK_RATE),
        modifyStats: s => { s.runSpeed *= 0.6; },
    },
    {
        // Not in boxes: what Shockwave does to the runners it hits.
        id: 'slowed', name: 'Slowed', weight: 0,
        description: 'Hit by a Shockwave.',
        durationTicks: SLOWED_TICKS,
        modifyStats: s => { s.runSpeed *= 0.55; s.jumpVelocity *= 0.85; },
    },
];

const BY_ID = new Map(POWERUPS.map(p => [p.id, p]));

export function powerUp(id: string): PowerUpDef | undefined {
    return BY_ID.get(id);
}

/** Deterministic weighted pick from a uint32 roll. Solo runs skip items that target other runners. */
export function rollPowerUp(roll: number, multiplayer = true): string {
    const pool = POWERUPS.filter(p => p.weight > 0 && (multiplayer || !p.multiplayerOnly));
    const total = pool.reduce((a, p) => a + p.weight, 0);
    let r = (roll / 4294967296) * total;
    for (const p of pool) if ((r -= p.weight) < 0) return p.id;
    return pool[pool.length - 1].id;
}
