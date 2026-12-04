# Void Dash

A 2-player platformer race built with Phaser 4 + Vite + TypeScript, with an original retro
8-bit look. Movement-focused: the world is solid ground with one winding pathway carved through it,
going left, right, up and down. Runs fullscreen in the browser (press F, or it goes fullscreen when
a race starts).

- **Full control:** run left/right, sprint, jump, double jump, wall slide (stick to a wall and slide
  down slowly, with its own pose plus sparks) and wall jump (kick off a wall).
- **The camera follows the leader** (whoever is furthest along the route). Get a screen ahead and
  your rival is out. The screen edge glows red when you're about to fall off it.
- **Spike pits** in corridors. Touch the spikes and you lose.
- First to the finish gate wins. **Swap** boxes let you trade places with your rival.

| Player | Move | Jump | Sprint | Item |
|--------|------|------|--------|------|
| Red    | A / D | W or Space | Left Shift | S |
| Green  | Left / Right | Up | Right Shift (or / or Numpad 0) | Down |

## Run

```
npm install
npm run dev-nolog     # http://localhost:8080
npm run playtest      # solver proves 50 generated courses can be finished (pass a number for more)
```

## Code layout

| Path | What |
|------|------|
| `src/shared/` | **Pure game logic, no Phaser/DOM.** Seeded course carver (`level.ts`), fixed 60 Hz deterministic simulation with all movement physics (`sim.ts`), tuning constants (`constants.ts`). |
| `scripts/playtest.ts` | Search-based solver that plays the real physics to prove courses are finishable. |
| `src/game/scenes/Game.ts` | Renderer: steps the sim at a fixed rate, interpolates, draws terrain/HUD/effects. |
| `src/game/input.ts` | `InputSource` interface; `KeyboardInput` (uses key codes, so Left/Right Shift differ). |
| `src/game/textures.ts` | Generated original retro art: autotiled blocks, bricks, spikes, runners (incl. wall-slide pose), hills, clouds. |
| `src/game/fullscreen.ts` | Fullscreen helpers (F key / on race start). |

## How courses are made

`generateLevel(seed)` starts from a grid of solid dirt and carves a path section by section:
corridors (with spike pits and bumps), climbing shafts (wall-jump up), drops, and staircases.
Sections may double back but are never allowed to touch earlier ones; if the path boxes itself in,
the generator backs up a few sections and tries something else. The result is cropped and padded
with dirt. Tuning (section sizes, pit frequency) is in `level.ts`; movement tuning is in
`constants.ts`. After changing either, run `npm run playtest`.

## Multiplayer plan

The sim is built to be server-authoritative:

1. Both clients get the same `seed`, so they generate the same course locally.
2. Clients send only their input each tick (`{ left, right, jump, sprint, item }` booleans).
3. A Node server (WebSocket) imports `src/shared`, runs `stepMatch()` at 60 Hz, and broadcasts `MatchState`.
4. Clients render the received state. For the remote player, add a `NetworkInput` that implements `InputSource`.
