# Ultra Mario

A 1-4 player platformer race with momentum. Run, double jump, grab and kick off walls,
build speed down slopes and carry it up the next one or straight up a wall, through caves and
open-air stretches. Get a whole screen ahead of a rival and they're out.

## Presentation
[Ultra Mario pitch deck (Canva)](https://canva.link/4yutc3hw5qkpbc7)

## Movement

- **Momentum:** speed above your normal top speed (from slopes, dashes) only bleeds off slowly
  while you keep holding the direction. Let go and you stop.
- **Slopes (45 degrees):** they pull you down them. Let go on a slope and you slide. Jumping
  while running uphill adds height; landing on a downhill slope turns your fall into speed.
  Run off the top of a ramp and you get launched.
- **Sliding (hold DOWN / S):** just running down a slope only speeds you up a little. Hold DOWN
  on a downhill slope to slide: it pulls you much harder and you keep all your speed. Fast-fall
  (DOWN in the air) onto a downhill slope and most of the fall becomes speed (a normal landing
  gives only a little). On flat ground, holding DOWN while faster than running keeps a slide going longer.
- **Walls:** jump into a wall while still rising and you keep going up for a bit. Hit a wall fast
  while holding toward it and you run up it (the faster, the higher). Once you stop rising you
  hang on for 0.2 s, then slide down, slowly at first and faster after. Jump to kick off.
  Each wall works once: touch it again before landing or touching another wall and it gives
  nothing back (no air jump refill, no grab, no wall jump, no wall run): you slide down. To
  climb high, kick back and forth between two walls.

All of it is tuned in `src/shared/constants.ts` (the "Slopes", sliding and "Walls" blocks).

Phaser 4 + TypeScript + Vite in the browser, and a small Node WebSocket server for online play.

## Modes

| Mode | Players | How it works |
|---|---|---|
| Singleplayer | 1 | Time trial. Dying puts you back on the last safe ground. Best times are saved per course. |
| Local multiplayer | 2, one keyboard | Split screen. The elimination zone follows the leader; fall out of it or hit spikes and you're out. |
| Online | 2-4, different computers | Same rules. One player creates a room and shares the 4-letter code; others join. The host picks the course and starts. |

In multiplayer everyone starts at the same spot, stacked on small platforms. Online, once you're
out or finished, LEFT / RIGHT picks which runner you watch.

After someone finishes, the zone moves to the next runner and the others race on for 2nd, 3rd
and 4th (at most 60 s). **P** opens the pause menu (offline it freezes the race). In an online
lobby, click the icon above another runner to ask to swap characters.

Name, character and sound volume (0-10) are set in Options. Controls are taught in the Training Grounds course:
single player / online use arrows or WASD (jump: Up / W, drop / fast-fall: Down / S,
item: E). Local multiplayer layouts are in `src/game/input/keymaps.ts`. P = pause, F = fullscreen (ESC leaves it).

## Shop (Payten test payments)

SHOP in the main menu sells one colour skin per character. Test mode only: no real money.

1. The game server asks Payten for a session token and sends the player to Payten's hosted
   payment page; card numbers never touch the game.
2. Payten posts the result to `/pay/return`. The server checks the `sdSha512` signature, then
   confirms with `QUERYTRANSACTION` (approved, right amount) before handing out the skin, once.
   Orders whose redirect got lost are checked again the next time the shop opens.
3. "Save my card" keeps the card at Payten; the server stores only its token, and the next
   skin can be bought with one click after a confirmation (cardholder-initiated).

Buying needs a name and PIN (Options), so it needs the Firebase setup below. Put the Payten
test parameters in `.env` (see `.env.example`); never in a `VITE_` variable. Purchases are kept
in Firestore if `FIREBASE_SERVICE_ACCOUNT` is set, otherwise in `.data/shop.json`.

The gateway is the hackathon test environment (API user and test card are in Payten's CIT/MIT
guide). `PAYTEN_SECRET_KEY` is optional: without it results aren't signature-checked and only the
server-to-server `QUERYTRANSACTION` confirmation counts.

Run it with `npm run lan` and open http://localhost:8787 (the shop lives on the game server).
Code: `server/shop/`, `src/shared/skins.ts` (catalog and prices), `src/game/scenes/Shop.ts`.

## Running it

```bash
npm install
npm run dev        # game at http://localhost:8080
npm run server     # online server at ws://localhost:8787 (needed for Online only)
npm run playtest   # checks every level and prefab, and solves 50 random courses
npm run typecheck
```

## Code layout

```
src/shared/          no Phaser, no DOM: runs in the browser AND on the server
  constants.ts       physics, camera and network tuning
  characters.ts      which characters exist (ids, names, colours)
  level/             everything about maps (see "Levels" below)
  powerups/          power-up definitions and how they change movement
  sim/               the deterministic 60 Hz simulation
    body.ts          runner physics (run, jump, slopes, momentum, wall grab / slide / jump / run)
    match.ts         a race: players, items, camera, elimination, winner
    rules.ts         per-mode rules (elimination, respawn, ...)
  net/protocol.ts    client <-> server messages
src/game/            the browser client
  assets/            art: generated world tiles, character + power-up art config
  input/             keyboard -> Input, key layouts
  session/           MatchSession: LocalSession (this computer) / OnlineSession (server)
  view/              drawing: WorldView, RunnerView, Hud, Effects
  scenes/            menus, lobby, Game (draws any session), Results
  net/               WebSocket client, server URL
  storage/           best times, player profile (localStorage)
server/              Node server: rooms, authoritative simulation, static file hosting
scripts/playtest.ts  level checker / course solver
```

The Game scene only draws. Where the match is simulated is the session's job, so all modes
share the same renderer, HUD and effects.

## Levels

Everything is in `src/shared/level/`. You never touch the game code to add levels.

- **Hand-made full level**: copy `designed/trainingGrounds.ts`, draw the map in ASCII, list it
  in `designed/index.ts`. It shows up in the course list. Legend: `#` ground, `.` air, `^` spikes,
  `/` and `\` 45 degree slopes (put `#` under them), `=` brick, `Q` power-up block, `P` pipe, `S` spawn (up to 4),
  `F` finish area. The racing line (used for who's leading,
  the progress bar and the camera) is computed automatically from S to F.
- **Reusable piece (prefab)**: copy a file in `prefabs/`, draw it with entrance `A` and exit `B`,
  list it in `prefabs/index.ts`. The random generator mixes prefabs into random courses
  (`prefabChance` in `random.ts`, each prefab at most twice per course). You can set
  `minDifficulty`, `weight` and `open` (may have open sky above it) per prefab.
- **Random sections**: `sections.ts` has the procedural building blocks: corridors (each with
  one theme: dips, bumps, pits, low ceilings, or floating platforms outdoors), rolling
  hills, valleys, ramps up / down, ramp jumps over a gap, climbs, drops and stairs. Add a new
  kind by adding an entry to `SECTION_TYPES`. The generator avoids repeating a type, keeps
  spikes out of the two pieces after spikes (low walls or flat ground there instead), and opens pieces to the sky in stretches
  (`OPEN_CHANCE`): above an open piece there is nothing but sky.
  Every hole has spikes on the bottom.
- **Course list**: `catalog.ts` lists what the menus offer. Single player: Training Grounds,
  LEVEL 1, 2, 3, then Random. Multiplayer: Random first (`coursesFor`). LEVEL 1 and 2 are outdoor
  flow courses (`openSky: true`).

Run `npm run playtest` after editing: it validates prefabs and checks that every designed level
and 50 random courses can be finished with the real physics.

## Power-ups

`src/shared/powerups/catalog.ts`: each power-up is one object. Timed ones change movement stats
for a while (`modifyStats`, e.g. speed, jump height, extra air jump, spike immunity); instant
ones do something to the match (`activate`, e.g. hook the nearest runner). `weight` sets how
often power-up blocks give it; `multiplayerOnly` keeps it out of time trials. Its icon goes in
`src/game/assets/powerupArt.ts` (pixel glyph or PNG).

| Power-up | Effect |
|---|---|
| Speed Up | run 40% faster, 5 s |
| Jump Boost | jump higher, 6 s |
| Triple Jump | one extra air jump, 8 s |
| Spike Shield | spikes can't hurt you, 5 s (also blocks Shockwave, Boulder, Seeker and Zap) |
| Rocket Dash | instant burst to top speed; hold the direction to keep the momentum |
| Feather | low gravity, 6 s |
| Shockwave | everyone ahead of you is slowed for 2.5 s (versus only) |
| Banana | thrown the way you hold (or face); others slip and slow down (versus only) |
| Hook | latches onto the runner right in front of you, if you can see them; you both end up half way between (versus only) |
| Boulder | thrown the way you hold (or face); rolls along the ground, bounces off 2 walls, stuns whoever it hits (versus only) |
| Seeker | chases the runner right ahead of you along the track and stuns them (versus only) |
| Zap | stuns whoever is in first place (if that's you, second place) (versus only) |

Stunned: you can't move or jump for 1.2 s and skid to a stop. In multiplayer, item blocks give
attack items about 70% of the time (`versusWeight`); movement boosts come up less.
Thrown items are in `src/shared/sim/projectiles.ts`.

Power-ups come from `?` blocks: hit one from below with your head (it refills after 4 s).
Random courses get platforms of 2-5 blocks, 1/5 to 3/5 of them power-up blocks, plus 2x2 pipes
to jump over (`src/shared/level/decorate.ts`).

## Character art

Each character has its own sprite sheet in `public/assets/characters/` (`red.png`, `green.png`,
`blue.png`, `yellow.png`: Mario, Luigi, Peach, Daisy; see [Credits](#credits)). The format is in
the README in that folder. How a sheet is used (which frames make idle / run / jump / fall /
wall, scale, empty pixels below the feet) is set in `src/game/assets/characterArt.ts`. The
hitbox stays 28x60 regardless of the art. If a sheet is missing, a built-in pixel runner in the
character's colour is drawn instead. Shop skins are recolored from these sheets at load time
(`src/game/assets/skinArt.ts`).

Peach and Daisy (`blue`, `yellow`) have their own knock-out and finish-celebration frames:
`blue_death.png`, `blue_cheer.png` and the `yellow_` pair (48x62 frames, 5 for death, 10 for
cheer). Mario and Luigi use the Mario knock-out sheet (`death.png`) and the flip celebration.
Worn shop skins keep the flip celebration, since the cheer frames aren't recolored.

## Online: how it works

- The server is authoritative: it runs the same `src/shared/sim` code at 60 ticks/s for each room.
- Clients send only their key states, numbered, every tick. The server sends snapshots 20 times a second.
- Your own runner is predicted locally (same physics), so controls feel instant. When a
  snapshot arrives, the client rewinds to the server's version and replays the inputs the
  server hasn't seen yet. Small differences are eased out.
- Other runners and the camera are drawn ~110 ms in the past, interpolated between snapshots, so they move smoothly.
- If someone disconnects mid-race, their runner stops and is soon left behind.

## Playing online without hosting

**Same Wi-Fi:** on one computer run `npm run lan`. It builds the game, starts the server and
prints addresses like `http://192.168.x.x:8787`. Everyone opens that address in a browser.
The first time, Windows asks whether to allow Node.js on the network: allow it on private networks.

**Different networks:** run `npm run lan`, then in a second terminal
`cloudflared tunnel --url http://localhost:8787` (free, no account needed; install with
`winget install Cloudflare.cloudflared`). It prints a `https://....trycloudflare.com` link to share.
The link stops working when you close that terminal.

## Hosting (free)

**Recommended: one Render web service** (client + server together, `render.yaml` included):
1. Push the repo to GitHub.
2. On render.com: New -> Blueprint -> select the repo. It builds the client and server and runs `npm start`.
3. Open `https://<name>.onrender.com`. Online play uses the same address, nothing else to set up.

Free tier notes: the service sleeps after ~15 minutes without visitors, and the first visit
after that takes ~30-60 s to wake it. After that, latency is normal: about 20-50 ms ping
from Serbia to the Frankfurt region. 750 free instance hours per month is enough for one
always-on service.

**Optional: online leaderboard (Firebase, free Spark plan)** for single player on the
hand-made courses (top 10 plus your place). Without these steps the game works as before.
1. On console.firebase.google.com: Add project (Analytics not needed).
2. Build -> Authentication -> Get started -> enable **Email/Password**. Names are stored as
   accounts (`name@players.umario.example`, the 6 digit PIN is the password).
3. Build -> Firestore Database -> Create database (production mode, e.g. `europe-west3`).
4. Firestore -> Rules: paste the contents of `firestore.rules` and Publish.
5. Project settings -> General: copy the **Project ID** and **Web API Key**.
6. Local: `cp .env.example .env` and fill in `VITE_FIREBASE_API_KEY` and
   `VITE_FIREBASE_PROJECT_ID` (`.env` is not committed). Restart `npm run dev`.
   On Render: set the same two under Environment and redeploy (they're baked in at build time).

Players then save a name with a PIN in Options. Times come from the browser, so someone who
knows how can fake them. Each course's times are stored under its level id: if you change a
map so old times no longer compare, give it a new id (or delete its scores in the console).
A forgotten PIN can't be reset; delete the user under Authentication to free the name.

**Optional: client on Firebase Hosting** (Google), server still on Render:
1. Create `.env.production` with `VITE_SERVER_URL=wss://<name>.onrender.com`.
2. `npm run build-nolog`, then `npx firebase-tools login`, `npx firebase-tools init hosting`
   (use `dist`, single-page app: yes), and `npx firebase-tools deploy`. `firebase.json` is included.

Firebase on its own (free Spark plan) can't run a game server: Cloud Functions need the paid
plan and can't hold WebSockets. That's why the server goes on Render.

## itch.io

The itch upload is only the client; the online rooms and the shop run on the Render service.
1. Deploy to Render first (above) and set `PUBLIC_URL=https://<name>.onrender.com` there.
2. `npm run build:itch -- wss://<name>.onrender.com` makes `ultra-mario-itch.zip`
   (it reads `VITE_FIREBASE_*` from `.env`).
3. itch.io -> upload the zip as an HTML5 game, "play in browser".

Payten can't open inside itch's frame, so the shop opens the payment in a new tab. Payten
brings the player back to the Render copy of the game; the itch tab notices the new skin by itself.

## Credits

The same list is in the game: main menu -> CREDITS.

### Artwork

| Character (file in `public/assets/characters/`) | Made by | Source |
|---|---|---|
| Mario (`red.png`) | MarioTheGre | deviantart.com |
| Luigi (`green.png`) | MarioTheGre's Mario model, recolored by our team | deviantart.com |
| Princess Peach (`blue.png`) | Hans460 and itsame | mfgg.net |
| Princess Daisy (`yellow.png`) | the same Peach model, recolored by our team | mfgg.net |

The shop skins (Shadow, Frost, Violet, Emerald) are these same models, recolored in code
(`src/game/assets/skinArt.ts`) by Claude, an AI assistant.

### Audio

Music and sound effects (`public/assets/audio/`): Kenny, from freesound.org, license CC0
(public domain, no attribution required).

Mario, Luigi, Peach and Daisy belong to Nintendo. This is a hackathon fan project, not
affiliated with or endorsed by Nintendo.

