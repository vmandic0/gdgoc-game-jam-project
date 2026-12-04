# Void Dash

A 2-player auto-runner race built with Phaser 4 + Vite + TypeScript.

- Both runners always move forward, and **get faster** as the race goes on (1.0x to 1.7x).
- The course is stitched together from hand-designed chunks (pits, pipes, stairs, tunnels you can
  run through *or* over, split routes, sky islands...), with harder chunks unlocking as speed rises.
- Any block face stops you dead until you jump, which is where the lead changes hands.
- The camera follows the leader. Fall off the left edge of the screen and you lose.
- Cross the finish line first and you win.
- **Swap** boxes: grab one, then use it to trade places with your rival.

| Player | Jump | Use item |
|--------|------|----------|
| Red    | Space / W | S |
| Green  | Up arrow  | Down arrow |

## Run

```
npm install
npm run dev-nolog     # http://localhost:8080
npm run validate      # prove every level chunk + 40 generated courses are beatable
```

## Designing levels

Chunks are ASCII art in `src/shared/chunks.ts` (legend at the top of that file). Add or edit one,
then run `npm run validate`: a solver plays the real physics and tells you if a chunk is impossible
at any speed it can appear at.

## Code layout

| Path | What |
|------|------|
| `src/shared/` | **Pure game logic, no Phaser/DOM.** Chunk library (`chunks.ts`), seeded tile-grid level generator (`level.ts`), fixed 60 Hz deterministic simulation (`sim.ts`), constants. |
| `scripts/validate-levels.ts` | Search-based solver that checks levels are beatable. |
| `src/game/scenes/Game.ts` | Renderer: steps the sim at a fixed rate, interpolates, draws, handles HUD/FX. |
| `src/game/input.ts` | `InputSource` interface; `KeyboardInput` for local play. |
| `src/game/textures.ts` | Original retro pixel art generated at boot (tileset, runners, pipes, boxes, hills, clouds). Keep the texture keys / frame order to drop in real sprite sheets. |

## Multiplayer plan

The sim is built to be server-authoritative:

1. Both clients get the same `seed`, so they generate the same level locally.
2. Clients send only their input each tick (`{ jump, item }` booleans).
3. A Node server (WebSocket) imports `src/shared`, runs `stepMatch()` at 60 Hz, and broadcasts `MatchState`.
4. Clients render the received state. For the remote player, add a `NetworkInput` that implements `InputSource`.
