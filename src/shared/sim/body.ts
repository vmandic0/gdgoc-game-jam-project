import {
    AIR_ACCEL, AIR_FRICTION, COYOTE_TICKS, DT, GRAVITY, GROUND_ACCEL, GROUND_FRICTION, JUMP_BUFFER_TICKS,
    JUMP_CUT, MAX_FALL_SPEED, PLAYER_H, PLAYER_W, TILE, WALL_COYOTE_TICKS, WALL_JUMP_LOCK_TICKS, WALL_SLIDE_SPEED,
} from '../constants';
import { Level, tileAt } from '../level/level';
import { TILE_SOLID, TILE_SPIKE } from '../level/tiles';
import type { MoveStats } from '../powerups/types';
import type { Input } from './input';

export type JumpKind = 'ground' | 'double' | 'wall';

/** The physics part of a runner: everything stepBody() needs. */
export interface Body {
    x: number; y: number;      // top-left of hitbox
    vx: number; vy: number;
    onGround: boolean;
    wallDir: -1 | 0 | 1;       // stuck to a wall on this side (sliding)
    facing: -1 | 1;
    airJumps: number;
    coyote: number;
    wallCoyote: number;
    lastWallDir: -1 | 1;
    jumpBuffer: number;
    jumpHeld: boolean;
    prevJump: boolean;
    lockTicks: number;         // after a wall jump, input is forced away from the wall
    lockDir: -1 | 1;
}

export interface StepResult { jump: JumpKind | null; landed: boolean; spiked: boolean; }

export function newBody(x: number, y: number, airJumps: number): Body {
    return {
        x, y, vx: 0, vy: 0, onGround: true, wallDir: 0, facing: 1, airJumps,
        coyote: 0, wallCoyote: 0, lastWallDir: 1, jumpBuffer: 0, jumpHeld: false, prevJump: false,
        lockTicks: 0, lockDir: 1,
    };
}

const EPS = 1e-6;
const approach = (v: number, target: number, step: number) =>
    v < target ? Math.min(v + step, target) : Math.max(v - step, target);
const solid = (level: Level, tx: number, ty: number) => tileAt(level, tx, ty) === TILE_SOLID;

/**
 * One tick of runner physics against the tile grid: run / sprint, jump, double jump,
 * wall slide and wall jump. Deterministic; used by the match, client prediction and tests.
 */
export function stepBody(level: Level, p: Body, input: Input, stats: MoveStats): StepResult {
    let jump: JumpKind | null = null;

    // --- Horizontal intent ---
    let move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (p.lockTicks > 0) { p.lockTicks--; move = p.lockDir; }
    if (move) p.facing = move as -1 | 1;

    const maxV = input.sprint ? stats.sprintSpeed : stats.runSpeed;
    if (move) {
        const overspeed = Math.sign(p.vx) === move && Math.abs(p.vx) > maxV; // e.g. just let go of sprint
        const accel = overspeed ? AIR_FRICTION : (p.onGround ? GROUND_ACCEL : AIR_ACCEL);
        p.vx = approach(p.vx, move * maxV, accel * DT);
    } else {
        p.vx = approach(p.vx, 0, (p.onGround ? GROUND_FRICTION : AIR_FRICTION) * DT);
    }

    // --- Jumps: ground (with coyote time), wall, then air jumps ---
    const pressed = input.jump && !p.prevJump;
    p.prevJump = input.jump;
    if (pressed) p.jumpBuffer = JUMP_BUFFER_TICKS;
    else if (p.jumpBuffer > 0) p.jumpBuffer--;

    if (p.onGround) p.coyote = COYOTE_TICKS;
    else if (p.coyote > 0) p.coyote--;
    if (p.wallDir !== 0) { p.wallCoyote = WALL_COYOTE_TICKS; p.lastWallDir = p.wallDir; }
    else if (p.wallCoyote > 0) p.wallCoyote--;

    if (p.jumpBuffer > 0) {
        if (p.coyote > 0) {
            p.vy = -stats.jumpVelocity;
            jump = 'ground';
        } else if (p.wallCoyote > 0) {
            const away = -p.lastWallDir as -1 | 1;
            p.vy = -stats.wallJumpVY;
            p.vx = away * stats.wallJumpVX;
            p.lockTicks = WALL_JUMP_LOCK_TICKS;
            p.lockDir = away;
            p.facing = away;
            p.airJumps = stats.airJumps;
            jump = 'wall';
        } else if (pressed && p.airJumps > 0) {
            p.vy = -stats.doubleJumpVelocity;
            p.airJumps--;
            jump = 'double';
        }
        if (jump) {
            p.jumpBuffer = 0; p.coyote = 0; p.wallCoyote = 0;
            p.jumpHeld = true; p.onGround = false; p.wallDir = 0;
        }
    }
    if (p.jumpHeld && !input.jump) {
        if (p.vy < 0) p.vy *= JUMP_CUT;
        p.jumpHeld = false;
    }
    if (p.vy >= 0) p.jumpHeld = false;

    // --- Gravity, wall slide ---
    p.vy = Math.min(p.vy + GRAVITY * DT, MAX_FALL_SPEED);
    if (p.wallDir !== 0 && p.vy > WALL_SLIDE_SPEED) p.vy = WALL_SLIDE_SPEED;

    // --- Move X ---
    p.x += p.vx * DT;
    {
        const y0 = Math.floor(p.y / TILE), y1 = Math.floor((p.y + PLAYER_H - EPS) / TILE);
        if (p.vx > 0) {
            const tx = Math.floor((p.x + PLAYER_W - EPS) / TILE);
            for (let ty = y0; ty <= y1; ty++) if (solid(level, tx, ty)) { p.x = tx * TILE - PLAYER_W; p.vx = 0; break; }
        } else if (p.vx < 0) {
            const tx = Math.floor(p.x / TILE);
            for (let ty = y0; ty <= y1; ty++) if (solid(level, tx, ty)) { p.x = (tx + 1) * TILE; p.vx = 0; break; }
        }
    }

    // --- Move Y ---
    const wasGround = p.onGround;
    p.y += p.vy * DT;
    p.onGround = false;
    {
        const x0 = Math.floor(p.x / TILE), x1 = Math.floor((p.x + PLAYER_W - EPS) / TILE);
        if (p.vy > 0) {
            const ty = Math.floor((p.y + PLAYER_H - EPS) / TILE);
            for (let tx = x0; tx <= x1; tx++) if (solid(level, tx, ty)) { p.y = ty * TILE - PLAYER_H; p.vy = 0; p.onGround = true; break; }
        } else if (p.vy < 0) {
            const ty = Math.floor(p.y / TILE);
            for (let tx = x0; tx <= x1; tx++) if (solid(level, tx, ty)) { p.y = (ty + 1) * TILE; p.vy = 0; break; }
        }
    }
    const landed = p.onGround && !wasGround;

    // --- Wall contact: stick when touching a wall in the air (unless pushing away) ---
    const wy0 = Math.floor((p.y + 4) / TILE), wy1 = Math.floor((p.y + PLAYER_H - 4) / TILE);
    let touchL = false, touchR = false;
    const lx = Math.floor((p.x - 0.5) / TILE), rx = Math.floor((p.x + PLAYER_W + 0.5) / TILE);
    for (let ty = wy0; ty <= wy1; ty++) {
        if (solid(level, lx, ty)) touchL = true;
        if (solid(level, rx, ty)) touchR = true;
    }
    const pushingAway = (touchL && move > 0) || (touchR && move < 0);
    p.wallDir = !p.onGround && (touchL || touchR) && !pushingAway ? (touchR ? 1 : -1) : 0;
    if (p.onGround || p.wallDir !== 0) p.airJumps = stats.airJumps;

    // --- Spikes ---
    let spiked = false;
    if (!stats.spikeImmune) {
        const x0 = Math.floor((p.x + 3) / TILE), x1 = Math.floor((p.x + PLAYER_W - 3) / TILE);
        const sy0 = Math.floor((p.y + 3) / TILE), sy1 = Math.floor((p.y + PLAYER_H - 1) / TILE);
        for (let ty = sy0; ty <= sy1 && !spiked; ty++) {
            for (let tx = x0; tx <= x1; tx++) if (tileAt(level, tx, ty) === TILE_SPIKE) { spiked = true; break; }
        }
    }
    return { jump, landed, spiked };
}
