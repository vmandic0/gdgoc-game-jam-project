// Shared gameplay constants. Used by both the client renderer and (later) the server.
// Everything in src/shared must stay free of Phaser / DOM so it can run in Node.

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
export const STEP_MS = 1000 / TICK_RATE;

export const VIEW_W = 1024;
export const VIEW_H = 768;

export const TILE = 32;
export const ROWS = VIEW_H / TILE;   // 24

export const PLAYER_W = 26;
export const PLAYER_H = 40;

// Run speed ramps from MIN to MAX over the course (based on camera progress,
// so both players always share the same speed).
export const MIN_SPEED = 270;        // px/s
export const MAX_SPEED = 470;        // px/s
export const GRAVITY = 2200;         // px/s^2
export const JUMP_VELOCITY = 880;    // px/s  -> max jump height ~176px (5.5 tiles)
export const JUMP_CUT = 0.45;        // releasing jump early multiplies upward speed by this
export const MAX_FALL_SPEED = 1100;
export const COYOTE_TICKS = 6;       // can still jump this many ticks after leaving a ledge
export const JUMP_BUFFER_TICKS = 7;  // a press this many ticks before landing still counts

export const CAMERA_LEAD_X = 560;    // screen x the leading player is kept at
export const CAMERA_LERP = 0.12;
export const FALL_DEATH_Y = VIEW_H + 80;

export const COUNTDOWN_TICKS = 3 * TICK_RATE;
export const START_X = 120;

export const BOX_SIZE = 32;

export const PLAYER_NAMES = ['Red', 'Green'] as const;
