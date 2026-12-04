// Shared gameplay constants, used by the browser client AND the Node server.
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
export const MAX_PLAYERS = 4;

// --- Horizontal movement (base values; power-ups modify them via MoveStats) ---
export const RUN_SPEED = 300;
export const SPRINT_SPEED = 470;
export const GROUND_ACCEL = 2600;
export const AIR_ACCEL = 1700;
export const GROUND_FRICTION = 3000;
export const AIR_FRICTION = 500;

// --- Vertical movement ---
export const GRAVITY = 2000;
export const JUMP_VELOCITY = 760;          // ~4.5 tiles high
export const DOUBLE_JUMP_VELOCITY = 650;
export const AIR_JUMPS = 1;                // refilled on ground / wall
export const JUMP_CUT = 0.45;              // release jump early = shorter hop
export const MAX_FALL_SPEED = 1000;
export const COYOTE_TICKS = 6;
export const JUMP_BUFFER_TICKS = 7;

// --- Walls ---
export const WALL_SLIDE_SPEED = 110;
export const WALL_JUMP_VX = 330;
export const WALL_JUMP_VY = 720;
export const WALL_JUMP_LOCK_TICKS = 8;
export const WALL_COYOTE_TICKS = 5;

// --- Camera / elimination ---
export const CAMERA_LERP = 0.12;
export const CAMERA_LOOKAHEAD_NODES = 14;
export const CAMERA_LOOKAHEAD_WEIGHT = 0.3;
export const OFFSCREEN_MARGIN = 24;

// --- Match ---
export const COUNTDOWN_TICKS = 3 * TICK_RATE;
export const BOX_SIZE = 32;
export const BOX_RESPAWN_TICKS = 8 * TICK_RATE;
export const RESPAWN_INVULN_TICKS = TICK_RATE;

// --- Networking ---
export const SNAPSHOT_EVERY_TICKS = 3;     // 20 snapshots / s
export const INTERP_DELAY_MS = 110;        // remote players are drawn this far in the past
export const MAX_INPUT_QUEUE = 8;          // server drops older inputs beyond this
