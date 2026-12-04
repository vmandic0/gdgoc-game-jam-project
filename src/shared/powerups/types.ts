import type { MatchState } from '../sim/match';

/** The movement numbers stepBody() uses. Power-up effects modify a copy of these. */
export interface MoveStats {
    runSpeed: number;
    sprintSpeed: number;
    jumpVelocity: number;
    doubleJumpVelocity: number;
    airJumps: number;
    wallJumpVX: number;
    wallJumpVY: number;
    /** spikes don't kill */
    spikeImmune: boolean;
}

export interface ActivationContext {
    state: MatchState;
    /** index of the player using the item */
    player: number;
}

/**
 * A power-up definition. Either timed (durationTicks + modifyStats, e.g. speed boost)
 * or instant (activate, e.g. swap), or both.
 */
export interface PowerUpDef {
    id: string;
    name: string;
    description: string;
    /** relative chance of coming out of an item box (0 = never) */
    weight: number;
    /** how long the effect lasts once used; omit for instant power-ups */
    durationTicks?: number;
    /** while active: change movement stats (mutate `stats`) */
    modifyStats?(stats: MoveStats): void;
    /** on use: do something to the match; return false to keep the item (e.g. no valid target) */
    activate?(ctx: ActivationContext): boolean;
}
