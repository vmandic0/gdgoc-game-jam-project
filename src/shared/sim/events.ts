import type { JumpKind } from './body';

export type DeathReason = 'spikes' | 'behind';

/** Things that happened during one tick. The client turns them into sounds / particles. */
export type GameEvent =
    | { type: 'go' }
    | { type: 'jump'; player: number; kind: JumpKind }
    | { type: 'land'; player: number }
    | { type: 'pickup'; player: number; box: number; item: string }
    | { type: 'use'; player: number; item: string }
    | { type: 'swap'; player: number; other: number }
    | { type: 'die'; player: number; reason: DeathReason }
    | { type: 'respawn'; player: number }
    | { type: 'finish'; player: number }
    | { type: 'slip'; player: number }
    /** both runners were pulled from `a` / `b` to the meeting point `m` (centres) */
    | { type: 'hook'; player: number; other: number; a: { x: number; y: number }; b: { x: number; y: number }; m: { x: number; y: number } };
