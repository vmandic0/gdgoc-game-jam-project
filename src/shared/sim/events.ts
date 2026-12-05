import type { JumpKind } from './body';

export type DeathReason = 'spikes' | 'void' | 'behind';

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
    | { type: 'finish'; player: number };
