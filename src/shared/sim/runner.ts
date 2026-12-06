import type { Level } from '../level/level';
import { ActiveEffect, statsFor } from '../powerups/stats';
import { stepBody, type Body, type StepResult } from './body';
import type { Input } from './input';

const NO_INPUT: Input = { left: false, right: false, jump: false, item: false, down: false };

/**
 * One tick of a runner with their power-up effects: stats from the effects, and while stunned
 * the keys do nothing and the runner skids to a stop. Used by the match AND by online prediction,
 * so both always agree.
 */
export function stepRunner(level: Level, p: Body, input: Input, effects: readonly ActiveEffect[]): StepResult {
    const stunned = effects.some(e => e.id === 'stunned');
    if (stunned) p.vx *= 0.9;
    return stepBody(level, p, stunned ? NO_INPUT : input, statsFor(effects));
}
