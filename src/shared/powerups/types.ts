import type { Level } from '../level/level';
import type { Input } from '../sim/input';
import type { MatchState } from '../sim/match';

/** The movement numbers stepBody() uses. Power-up effects modify a copy of these. */
export interface MoveStats {
    runSpeed: number;
    jumpVelocity: number;
    doubleJumpVelocity: number;
    airJumps: number;
    wallJumpVX: number;
    wallJumpVY: number;
    /** multiplies gravity (lower = floatier) */
    gravityScale: number;
    /** ticks a runner hangs still after grabbing a wall */
    wallStickTicks: number;
    /** top wall-slide speed (px/s) */
    wallSlideMax: number;
    /** share of horizontal speed turned into running up a wall on impact */
    wallRunFactor: number;
    /** spikes don't kill */
    spikeImmune: boolean;
}

export interface ActivationContext {
    state: MatchState;
    level: Level;
    /** the user's keys at the moment of use (for aiming) */
    input: Input;
    /** index of the player using the item */
    player: number;
}

/**
 * A power-up definition. Either timed (durationTicks + modifyStats, e.g. speed boost)
 * or instant (activate, e.g. dash), or both.
 */
export interface PowerUpDef {
    id: string;
    name: string;
    description: string;
    /** relative chance of coming out of an item box (0 = never, e.g. effects other items apply) */
    weight: number;
    /** chance in multiplayer, if different (attack items come up more, movement boosts less) */
    versusWeight?: number;
    /** only useful against other runners: never rolled in time trial */
    multiplayerOnly?: boolean;
    /** how long the effect lasts once used; omit for instant power-ups */
    durationTicks?: number;
    /** while active: change movement stats (mutate `stats`) */
    modifyStats?(stats: MoveStats): void;
    /** on use: do something to the match; return false to keep the item (e.g. no valid target) */
    activate?(ctx: ActivationContext): boolean;
}
