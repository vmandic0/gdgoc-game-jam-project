// Shared gameplay constants, used by the browser client AND the Node server.
// Everything in src/shared must stay free of Phaser / DOM so it can run in Node.

export const TICK_RATE = 60;
export const DT = 1 / TICK_RATE;
export const STEP_MS = 1000 / TICK_RATE;

/** Menu layout size. 16:9 so it fills most screens when scaled up to fullscreen. */
export const MENU_W = 1280;
export const MENU_H = 720;
/** Visible world area during a race: zoomed out 1.25x compared to the menus. */
export const VIEW_W = 1600;
export const VIEW_H = 900;

export const TILE = 32;
export const PLAYER_W = 28;
/** Almost two tiles tall. */
export const PLAYER_H = 60;
export const MAX_PLAYERS = 4;

// --- Horizontal movement (base values; power-ups modify them via MoveStats) ---
export const RUN_SPEED = 300;
export const GROUND_ACCEL = 2600;
export const AIR_ACCEL = 1700;
export const GROUND_FRICTION = 3000;
export const AIR_FRICTION = 500;
/** Momentum: speed above your normal top speed only bleeds off this slowly (per second). */
export const OVERSPEED_DECAY = 320;
/** Hard cap on horizontal speed (downhill slopes, dashes and wall runs can push past run speed). */
export const MAX_SPEED = 920;

// --- Vertical movement ---
export const GRAVITY = 2000;
export const JUMP_VELOCITY = 760;          // ~4.5 tiles high
export const DOUBLE_JUMP_VELOCITY = 650;
export const AIR_JUMPS = 1;                // refilled on ground / wall
export const JUMP_CUT = 0.45;              // release jump early = shorter hop
export const MAX_FALL_SPEED = 1000;
/** Hold down in the air: drop straight at this speed (land on a slope with it for a burst of speed). */
export const FAST_FALL_SPEED = 1400;
export const COYOTE_TICKS = 6;
export const JUMP_BUFFER_TICKS = 7;

// --- Slopes (45 degrees) ---
export const SLOPE_GRAVITY = GRAVITY * 0.3;  // horizontal pull down a slope (just running / standing on it)
export const SLOPE_FRICTION = 260;         // low: let go on a slope and you slide down it
export const SLOPE_JUMP_CARRY = 0.5;       // share of uphill speed added to a jump off a slope
export const SLOPE_LAND_CARRY = 0.25;      // share of fall speed turned into downhill speed on a normal landing
// Sliding: hold DOWN. On a downhill slope you're pulled much harder and keep all your speed;
// land on a slope holding DOWN (fast-fall) and most of the fall turns into speed;
// on flat ground a slide above run speed only bleeds off slowly.
export const SLIDE_GRAVITY = GRAVITY * 0.8;  // pull down a slope while sliding
export const SLIDE_LAND_CARRY = 0.75;      // share of fall speed turned into downhill speed when landing holding DOWN
export const SLIDE_FLAT_DECAY = 140;       // per second, sliding on flat ground above run speed (running: OVERSPEED_DECAY)
/** Leaving the ground mid-slide (off a ramp or an edge): DOWN still held doesn't fast-fall for this long. Press DOWN again to drop anyway. */
export const SLIDE_AIR_GRACE_TICKS = TICK_RATE;
export const STEP_UP = 12;                 // px a grounded runner may step up (slope -> flat ground)

// --- Walls ---
export const WALL_STICK_TICKS = 12;        // grab: hang still for 0.2 s before sliding
export const WALL_SLIDE_ACCEL = 650;       // slide starts slow and speeds up...
export const WALL_SLIDE_MAX = 430;         // ...to this
export const WALL_UP_GRAVITY = 0.6;        // gravity factor while still moving up along a wall
export const WALL_RUN_MIN_SPEED = 260;     // hit a wall at least this fast (holding toward it)...
export const WALL_RUN_FACTOR = 0.95;       // ...and that much of the speed turns into running up it
export const WALL_JUMP_VX = 330;
export const WALL_JUMP_VY = 720;
export const WALL_JUMP_LOCK_TICKS = 8;
export const WALL_COYOTE_TICKS = 5;

// --- Camera / elimination ---
export const CAMERA_LERP = 0.12;
/** Each player's own camera is zoomed in this much. The elimination zone stays VIEW_W x VIEW_H. */
export const VIEW_ZOOM = 1.15;
/** When the leader finishes, nobody is eliminated while the zone travels to the next runner. */
export const ZONE_GRACE_TICKS = 90;
/** After the first finisher, the others have this long to finish. */
export const FINISH_TIMEOUT_TICKS = 60 * TICK_RATE;
export const CAMERA_LOOKAHEAD_NODES = 14;
export const CAMERA_LOOKAHEAD_WEIGHT = 0.3;   // horizontal only
/** Tiles visible below the followed runner's feet: keeps the view on the map, not the rock underneath. */
export const CAMERA_ROWS_BELOW = 5;
/** Once the runner has fallen this far below where they last stood, look further down... */
export const CAMERA_FALL_MIN_DROP = 2 * TILE;
export const CAMERA_FALL_LOOK_ROWS = 11;       // ...by this many extra tiles, to see the landing
/** Versus: the camera moves down to keep lower runners this far above the bottom edge. */
export const CAMERA_KEEP_MARGIN = 2 * TILE;
export const OFFSCREEN_MARGIN = 72;

// --- Match ---
export const COUNTDOWN_TICKS = 3 * TICK_RATE;
/** A used power-up block is ready again after this long. */
export const BOX_RESPAWN_TICKS = 4 * TICK_RATE;
// --- Banana and hook ---
export const BANANA_SIZE = 20;
export const BANANA_LIFE_TICKS = 20 * TICK_RATE;
export const RESPAWN_INVULN_TICKS = TICK_RATE;

// --- Networking ---
export const SNAPSHOT_EVERY_TICKS = 3;     // 20 snapshots / s
export const INTERP_DELAY_MS = 110;        // remote players are drawn this far in the past
export const MAX_INPUT_QUEUE = 8;          // server drops older inputs beyond this
