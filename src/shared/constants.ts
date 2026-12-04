// Shared gameplay constants. Used by both the client renderer and (later) the server.
// Everything in src/shared must stay free of Phaser / DOM so it can run in Node.

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
export const STEP_MS = 1000 / TICK_RATE;

/** Visible world area. 16:9 so it fills most screens when scaled up to fullscreen. */
export const VIEW_W = 1280;
export const VIEW_H = 720;

export const TILE = 32;

export const PLAYER_W = 22;
export const PLAYER_H = 36;

// --- Horizontal movement ---
export const RUN_SPEED = 300;          // px/s
export const SPRINT_SPEED = 470;       // px/s while holding sprint
export const GROUND_ACCEL = 2600;      // px/s^2
export const AIR_ACCEL = 1700;
export const GROUND_FRICTION = 3000;   // slowdown with no input
export const AIR_FRICTION = 500;

// --- Vertical movement ---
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

// --- Camera ---
export const CAMERA_LERP = 0.12;
export const CAMERA_LOOKAHEAD_NODES = 14;  // camera peeks ahead along the path
export const CAMERA_LOOKAHEAD_WEIGHT = 0.3;
export const OFFSCREEN_MARGIN = 24;        // how far past the screen edge before you die

export const COUNTDOWN_TICKS = 3 * TICK_RATE;
export const BOX_SIZE = 32;

export const PLAYER_NAMES = ['Red', 'Green'] as const;
