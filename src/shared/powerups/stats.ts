import {
    AIR_JUMPS, DOUBLE_JUMP_VELOCITY, JUMP_VELOCITY, RUN_SPEED, SPRINT_SPEED, WALL_JUMP_VX, WALL_JUMP_VY,
    WALL_RUN_FACTOR, WALL_SLIDE_MAX, WALL_STICK_TICKS,
} from '../constants';
import { powerUp } from './catalog';
import type { MoveStats } from './types';

export interface ActiveEffect { id: string; ticks: number; }

export function baseStats(): MoveStats {
    return {
        runSpeed: RUN_SPEED, sprintSpeed: SPRINT_SPEED,
        jumpVelocity: JUMP_VELOCITY, doubleJumpVelocity: DOUBLE_JUMP_VELOCITY,
        airJumps: AIR_JUMPS, wallJumpVX: WALL_JUMP_VX, wallJumpVY: WALL_JUMP_VY,
        gravityScale: 1, wallStickTicks: WALL_STICK_TICKS, wallSlideMax: WALL_SLIDE_MAX, wallRunFactor: WALL_RUN_FACTOR,
        spikeImmune: false,
    };
}

/** Base stats with every active effect applied. */
export function statsFor(effects: readonly ActiveEffect[]): MoveStats {
    const s = baseStats();
    for (const e of effects) powerUp(e.id)?.modifyStats?.(s);
    return s;
}
