// Shared gameplay constants. Used by both the client renderer and (later) the server.
// Everything in src/shared must stay free of Phaser / DOM so it can run in Node.

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
export const STEP_MS = 1000 / TICK_RATE;

/** Visible world area (= canvas size, no zoom). */
export const VIEW_W = 1280;
export const VIEW_H = 800;

export const TILE = 32;

export const PLAYER_W = 22;
export const PLAYER_H = 36;

// --- Horizontal movement (all scaled by the race speed multiplier) ---
export const RUN_SPEED = 250;          // px/s
export const SPRINT_SPEED = 400;       // px/s while holding sprint
export const GROUND_ACCEL = 2600;      // px/s^2
export const AIR_ACCEL = 1700;
export const GROUND_FRICTION = 3000;   // slowdown with no input
export const AIR_FRICTION = 500;

// --- Vertical movement (NOT scaled, so every level stays reachable) ---
export const GRAVITY = 2000;
export const JUMP_VELOCITY = 760;      // ~4.5 tiles high
export const DOUBLE_JUMP_VELOCITY = 650;
export const AIR_JUMPS = 1;            // double jump count, refilled on ground / wall
export const JUMP_CUT = 0.45;          // release jump early = shorter hop
export const MAX_FALL_SPEED = 1000;
export const COYOTE_TICKS = 6;
export const JUMP_BUFFER_TICKS = 7;

// --- Walls ---
export const WALL_SLIDE_SPEED = 110;   // max fall speed while stuck to a wall
export const WALL_JUMP_VX = 330;       // push away from the wall
export const WALL_JUMP_VY = 720;
export const WALL_JUMP_LOCK_TICKS = 8; // briefly forces you away from the wall
export const WALL_COYOTE_TICKS = 5;

// --- Race speed ramp: 1.0x at GO, 2.0x after 30 s, capped at 2.2x ---
export const SPEED_RAMP_SECONDS = 30;
export const MAX_SPEED_MULT = 2.2;

// --- Camera ---
export const CAMERA_LERP = 0.12;
export const CAMERA_LOOKAHEAD_NODES = 14;  // camera peeks ahead along the path
export const CAMERA_LOOKAHEAD_WEIGHT = 0.3;
export const OFFSCREEN_MARGIN = 24;        // how far past the screen edge before you die

export const COUNTDOWN_TICKS = 3 * TICK_RATE;
export const BOX_SIZE = 32;

export const PLAYER_NAMES = ['Red', 'Green'] as const;
