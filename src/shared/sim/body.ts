import {
    AIR_ACCEL, AIR_FRICTION, COYOTE_TICKS, DT, FAST_FALL_SPEED, GRAVITY, GROUND_ACCEL, GROUND_FRICTION, JUMP_BUFFER_TICKS,
    JUMP_CUT, MAX_FALL_SPEED, MAX_SPEED, OVERSPEED_DECAY, PLAYER_H, PLAYER_W, SLOPE_FRICTION, SLOPE_GRAVITY,
    SLIDE_AIR_GRACE_TICKS, SLIDE_FLAT_DECAY, SLIDE_GRAVITY, SLIDE_LAND_CARRY, SLOPE_JUMP_CARRY, SLOPE_LAND_CARRY, STEP_UP, TILE, WALL_COYOTE_TICKS, WALL_JUMP_LOCK_TICKS,
    WALL_RUN_MIN_SPEED, WALL_SLIDE_ACCEL, WALL_UP_GRAVITY,
} from '../constants';
import { Level, tileAt } from '../level/level';
import { isSolidTile, slopeRise, TILE_ITEM, TILE_SPIKE } from '../level/tiles';
import type { MoveStats } from '../powerups/types';
import type { Input } from './input';

export type JumpKind = 'ground' | 'double' | 'wall';

/** The physics part of a runner: everything stepBody() needs. */
export interface Body {
    x: number; y: number;      // top-left of hitbox
    vx: number; vy: number;
    onGround: boolean;
    /** slope under the feet while on the ground: +1 rising to the right, -1 rising to the left, 0 flat */
    slope: -1 | 0 | 1;
    wallDir: -1 | 0 | 1;       // stuck to a wall on this side (sliding)
    /** ticks spent hanging on the current wall before sliding */
    wallStick: number;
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
    prevDown: boolean;
    /**
     * One use per wall: the wall last grabbed / run up / jumped off (+col+1 right side, -(col+1) left
     * side, 0 none). Touching it again before landing or touching another wall gives nothing:
     * no air jumps back, no grab, no wall jump, no wall run. So climbing needs two walls.
     */
    usedWall: number;
    /** the wall touched right now (same encoding), 0 when not on a wall */
    wallId: number;
    /** the current wall is a new one: it refills air jumps and can be grabbed, run up and jumped off */
    wallFresh: boolean;
    /** ticks left in which a DOWN still held from a slide doesn't fast-fall */
    slideAir: number;
}

export interface StepResult {
    jump: JumpKind | null; landed: boolean; wallRun: boolean;
    /** touching spikes, even while immune to them */
    onSpikes: boolean;
    /** hurt by spikes: touching them without immunity */
    spiked: boolean;
    /** the power-up block the head hit this tick, if any */
    hitBlock: { tx: number; ty: number } | null;
}

export function newBody(x: number, y: number, airJumps: number): Body {
    return {
        x, y, vx: 0, vy: 0, onGround: true, slope: 0, wallDir: 0, wallStick: 0, facing: 1, airJumps,
        coyote: 0, wallCoyote: 0, lastWallDir: 1, jumpBuffer: 0, jumpHeld: false, prevJump: false,
        lockTicks: 0, lockDir: 1, prevDown: false, slideAir: 0, usedWall: 0, wallId: 0, wallFresh: false,
    };
}

const EPS = 1e-6;
const approach = (v: number, target: number, step: number) =>
    v < target ? Math.min(v + step, target) : Math.max(v - step, target);
const solid = (level: Level, tx: number, ty: number) => isSolidTile(tileAt(level, tx, ty));
/** Heads bump into solid ground and into slopes (their underside is solid). */
const blocksHead = (level: Level, tx: number, ty: number) => {
    const t = tileAt(level, tx, ty);
    return isSolidTile(t) || slopeRise(t) !== 0;
};

/** Solid ground whose top is covered by a slope: never a floor, and never a wall for someone walking up that slope. */
const coveredBySlope = (level: Level, tx: number, ty: number) => slopeRise(tileAt(level, tx, ty - 1)) !== 0;
/** A wall tile that a slope in the next column leads up onto (moving in direction `dir`). */
const slopeLeadsOnto = (level: Level, tx: number, ty: number, dir: number) =>
    slopeRise(tileAt(level, tx - dir, ty)) === dir;

/** y (px) of a slope tile's surface at world x. */
function slopeSurface(rise: -1 | 1, tx: number, ty: number, x: number) {
    const lx = Math.min(TILE, Math.max(0, x - tx * TILE));
    return ty * TILE + (rise > 0 ? TILE - lx : lx);
}

/**
 * The highest ground under a hitbox at `x` whose surface lies between the given heights.
 * Solid tiles count under the whole hitbox, slopes only under its centre (so feet sit on
 * the slope surface). Slopes get their own, larger search start: moving sideways along a
 * 45 degree slope raises the surface by as much as the runner moved.
 */
function findGround(level: Level, x: number, fromSolid: number, fromSlope: number, to: number):
    { y: number; rise: -1 | 0 | 1 } | null {
    let best: { y: number; rise: -1 | 0 | 1 } | null = null;
    const x0 = Math.floor(x / TILE), x1 = Math.floor((x + PLAYER_W - EPS) / TILE);
    for (let ty = Math.floor(fromSolid / TILE); ty <= Math.floor(to / TILE); ty++) {
        const top = ty * TILE;
        if (top < fromSolid || top > to || (best && top >= best.y)) continue;
        for (let tx = x0; tx <= x1; tx++) {
            if (solid(level, tx, ty) && !coveredBySlope(level, tx, ty)) { best = { y: top, rise: 0 }; break; }
        }
    }
    const cx = x + PLAYER_W / 2, tc = Math.floor(cx / TILE);
    for (let ty = Math.floor(fromSlope / TILE) - 1; ty <= Math.floor(to / TILE); ty++) {
        const rise = slopeRise(tileAt(level, tc, ty));
        if (!rise) continue;
        const s = slopeSurface(rise, tc, ty, cx);
        if (s >= fromSlope && s <= to && (!best || s < best.y)) best = { y: s, rise };
    }
    return best;
}

/**
 * One tick of runner physics against the tile grid: run, jump, double jump,
 * wall grab / slide / jump / run, and 45 degree slopes with momentum. Deterministic;
 * used by the match, client prediction and the level checker.
 *
 * Momentum: speed above your normal top speed (from running downhill, dashes...) only bleeds
 * off slowly while you keep holding that direction. Slopes pull you down them; jumping off an
 * uphill slope adds height; running into a wall fast turns the speed into running up it.
 * Sliding (hold down): downhill slopes pull much harder and no speed is lost; fast-falling onto a
 * slope turns most of the drop into downhill speed; on flat ground a slide keeps speed longer.
 */
export function stepBody(level: Level, p: Body, input: Input, stats: MoveStats): StepResult {
    let jump: JumpKind | null = null;
    let wallRun = false;
    const gravity = GRAVITY * stats.gravityScale;

    // --- Horizontal intent ---
    let move = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    if (p.lockTicks > 0) { p.lockTicks--; move = p.lockDir; }
    if (move) p.facing = move as -1 | 1;

    const onSlope = p.onGround && p.slope !== 0;
    const maxV = stats.runSpeed;
    // Sliding (hold DOWN on the ground): downhill, or on the flat while faster than running.
    // Going downhill means moving (or standing) the way the slope falls: -p.slope.
    const downhill = onSlope && p.vx * -p.slope >= 0;
    const slideSlope = input.down && downhill;
    const slideFlat = input.down && p.onGround && !onSlope && Math.abs(p.vx) > maxV;
    if (slideSlope) {
        // Keep every bit of speed; steering only adds speed below run speed.
        if (move && Math.sign(p.vx) !== -move && Math.abs(p.vx) < maxV) {
            p.vx = approach(p.vx, move * maxV, GROUND_ACCEL * DT);
        }
    } else if (slideFlat) {
        p.vx = approach(p.vx, Math.sign(p.vx) * maxV, SLIDE_FLAT_DECAY * DT);
    } else if (move) {
        const overspeed = Math.sign(p.vx) === move && Math.abs(p.vx) > maxV;
        p.vx = overspeed
            ? approach(p.vx, move * maxV, OVERSPEED_DECAY * DT)
            : approach(p.vx, move * maxV, (p.onGround ? GROUND_ACCEL : AIR_ACCEL) * DT);
    } else {
        const friction = onSlope ? SLOPE_FRICTION : p.onGround ? GROUND_FRICTION : AIR_FRICTION;
        p.vx = approach(p.vx, 0, friction * DT);
    }
    if (onSlope) p.vx -= p.slope * (slideSlope ? SLIDE_GRAVITY : SLOPE_GRAVITY) * stats.gravityScale * DT;
    p.vx = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, p.vx));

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
            // Running up a slope carries into the jump.
            const uphill = p.onGround ? Math.min(0, -p.slope * p.vx) : 0;
            p.vy = -stats.jumpVelocity + uphill * SLOPE_JUMP_CARRY;
            jump = 'ground';
        } else if (p.wallCoyote > 0 && p.wallFresh) {
            const away = -p.lastWallDir as -1 | 1;
            p.vy = -stats.wallJumpVY;
            p.vx = away * stats.wallJumpVX;
            p.lockTicks = WALL_JUMP_LOCK_TICKS;
            p.lockDir = away;
            p.facing = away;
            p.airJumps = stats.airJumps;
            jump = 'wall';
        } else if (pressed && p.airJumps > 0) {
            p.vy = Math.min(p.vy, 0) * 0.25 - stats.doubleJumpVelocity;
            p.airJumps--;
            jump = 'double';
        }
        if (jump) {
            p.jumpBuffer = 0; p.coyote = 0; p.wallCoyote = 0;
            p.jumpHeld = true; p.onGround = false; p.slope = 0; p.wallDir = 0; p.wallStick = 0;
        }
    }
    if (p.jumpHeld && !input.jump) {
        if (p.vy < 0) p.vy *= JUMP_CUT;
        p.jumpHeld = false;
    }
    if (p.vy >= 0) p.jumpHeld = false;

    // --- Gravity; on a wall: keep rising on momentum, grab, then slide ever faster ---
    // Holding down in the air drops you straight to the ground (on a wall: skip the grab).
    // Sliding off a ramp or an edge with DOWN held doesn't drop you right away: that DOWN is still
    // the slide. A fresh DOWN press (or holding it past the grace time) fast-falls as usual.
    const downPressed = input.down && !p.prevDown;
    p.prevDown = input.down;
    if (p.onGround && input.down) p.slideAir = SLIDE_AIR_GRACE_TICKS;
    else if (!input.down || downPressed) p.slideAir = 0;
    else if (p.slideAir > 0) p.slideAir--;
    const fastFall = input.down && !p.onGround && !jump && p.wallDir === 0 && p.slideAir === 0;
    if (p.wallDir !== 0) {
        // A used wall: no slowed rise, no grab, just slide down it.
        if (p.vy < 0) p.vy += gravity * (p.wallFresh ? WALL_UP_GRAVITY : 1) * DT;
        else if (p.wallFresh && p.wallStick < stats.wallStickTicks && !input.down) { p.vy = 0; p.wallStick++; }
        else p.vy = Math.min(p.vy + WALL_SLIDE_ACCEL * stats.gravityScale * DT, stats.wallSlideMax);
    } else if (fastFall) {
        p.vy = Math.max(p.vy, FAST_FALL_SPEED);
        p.jumpHeld = false;
    } else {
        p.vy = Math.min(p.vy + gravity * DT, MAX_FALL_SPEED);
    }

    // --- Move X (a grounded runner steps over the last few px, e.g. off a slope onto flat ground) ---
    const wasGround = p.onGround, prevSlope = p.slope;
    const dx = p.vx * DT;
    p.x += dx;
    {
        const y0 = Math.floor(p.y / TILE);
        const y1 = Math.floor((p.y + PLAYER_H - (wasGround ? STEP_UP : 0) - EPS) / TILE);
        const blocks = (tx: number, ty: number, dir: number) =>
            solid(level, tx, ty) && !(wasGround && slopeLeadsOnto(level, tx, ty, dir));
        let hit = false, hitId = 0;
        if (p.vx > 0) {
            const tx = Math.floor((p.x + PLAYER_W - EPS) / TILE);
            for (let ty = y0; ty <= y1; ty++) if (blocks(tx, ty, 1)) { p.x = tx * TILE - PLAYER_W; hit = true; hitId = tx + 1; break; }
        } else if (p.vx < 0) {
            const tx = Math.floor(p.x / TILE);
            for (let ty = y0; ty <= y1; ty++) if (blocks(tx, ty, -1)) { p.x = (tx + 1) * TILE; hit = true; hitId = -(tx + 1); break; }
        }
        if (hit) {
            const impact = Math.abs(p.vx), dir = Math.sign(p.vx);
            p.vx = 0;
            // Hit a wall fast while holding toward it: run up it.
            // Not on a wall already used in this climb (from the ground every wall is new).
            if (move === dir && impact >= WALL_RUN_MIN_SPEED && (wasGround || hitId !== p.usedWall)) {
                const up = impact * stats.wallRunFactor;
                if (-p.vy < up) {
                    p.vy = -up; wallRun = true;
                    p.usedWall = hitId; p.wallId = hitId; p.wallFresh = true;
                }
            }
        }
    }

    // Invisible start border: stops you without being a wall you could grab or run up. It only
    // spans the start area: later parts of the route may well pass further left.
    const border = level.border;
    if (border && p.x < border.x && p.x > border.x - 2 * TILE && p.y + PLAYER_H <= border.floor + EPS) {
        p.x = border.x;
        p.vx = 0;
    }

    // --- Move Y ---
    const footBefore = p.y + PLAYER_H;
    p.y += p.vy * DT;
    p.onGround = false;
    p.slope = 0;
    let hitBlock: StepResult['hitBlock'] = null;
    if (p.vy >= 0) {
        // Stay glued to the ground when walking down slopes / steps (unless we just jumped).
        const glue = wasGround && !jump && !wallRun ? Math.abs(dx) + STEP_UP : 0;
        const foot = p.y + PLAYER_H;
        const g = findGround(level, p.x,
            footBefore - (wasGround ? STEP_UP : 0),
            footBefore - Math.max(Math.abs(dx) + 1, wasGround ? STEP_UP : 0),
            Math.max(foot, footBefore + glue));
        if (g) {
            // Fall speed -> downhill speed: a little on a normal landing, most of it when landing holding DOWN.
            if (!wasGround && g.rise !== 0) {
                p.vx -= g.rise * p.vy * (input.down ? SLIDE_LAND_CARRY : SLOPE_LAND_CARRY);
                p.vx = Math.max(-MAX_SPEED, Math.min(MAX_SPEED, p.vx));
            }
            p.y = g.y - PLAYER_H;
            p.vy = 0;
            p.onGround = true;
            p.slope = g.rise;
        }
    } else {
        const ty = Math.floor(p.y / TILE);
        const x0 = Math.floor(p.x / TILE), x1 = Math.floor((p.x + PLAYER_W - EPS) / TILE);
        const centreCol = Math.floor((p.x + PLAYER_W / 2) / TILE);
        for (let tx = x0; tx <= x1; tx++) {
            if (!blocksHead(level, tx, ty)) continue;
            p.y = (ty + 1) * TILE; p.vy = 0;
            // Touching two blocks at once: the one over the middle of the head wins.
            if (tileAt(level, tx, ty) === TILE_ITEM && (!hitBlock || tx === centreCol)) hitBlock = { tx, ty };
        }
    }
    // Ran off the end of a slope: keep moving along it (an uphill ramp launches you).
    if (wasGround && !p.onGround && !jump && !wallRun && prevSlope !== 0) {
        p.vy = -prevSlope * p.vx;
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
    const wall = !p.onGround && (touchL || touchR) && !pushingAway ? (touchR ? 1 : -1) : 0;
    if (wall !== p.wallDir) p.wallStick = 0;
    p.wallDir = wall;
    // One use per wall (see Body.usedWall): a new wall is fresh; coming back to the used one is not.
    const id = wall > 0 ? rx + 1 : wall < 0 ? -(lx + 1) : 0;
    if (p.onGround) p.usedWall = 0;
    if (id !== 0 && id !== p.wallId) {
        p.wallFresh = id !== p.usedWall;
        p.usedWall = id;
    }
    p.wallId = id;
    if (p.onGround || (p.wallDir !== 0 && p.wallFresh)) p.airJumps = stats.airJumps;

    // --- Spikes ---
    let onSpikes = false;
    const x0 = Math.floor((p.x + 3) / TILE), x1 = Math.floor((p.x + PLAYER_W - 3) / TILE);
    const sy0 = Math.floor((p.y + 3) / TILE), sy1 = Math.floor((p.y + PLAYER_H - 1) / TILE);
    for (let ty = sy0; ty <= sy1 && !onSpikes; ty++) {
        for (let tx = x0; tx <= x1; tx++) if (tileAt(level, tx, ty) === TILE_SPIKE) { onSpikes = true; break; }
    }
    return { jump, landed, wallRun, onSpikes, spiked: onSpikes && !stats.spikeImmune, hitBlock };
}
