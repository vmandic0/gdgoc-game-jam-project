import { characterById } from '../../shared/characters';
import { STEP_MS } from '../../shared/constants';
import { buildLevel, Level, withStartPlatforms } from '../../shared/level';
import { createMatch, GameEvent, GameMode, MatchState, rulesFor, stepMatch } from '../../shared/sim';
import { InputSource, KeyboardInput } from '../input/keyboard';
import { KeyMap } from '../input/keymaps';
import type { MatchSession, Vec } from './MatchSession';

export interface LocalPlayerSetup { name: string; character: string; skin?: string; keys: KeyMap; }

/** A match simulated on this machine: single player and same-keyboard versus. */
export class LocalSession implements MatchSession {
    readonly level: Level;
    readonly state: MatchState;
    readonly local: { player: number; keys: string }[];
    private inputs: InputSource[];
    private acc = 0;
    private prev: Vec[] = [];
    private prevCam: Vec = { x: 0, y: 0 };

    constructor(readonly mode: GameMode, readonly levelId: string, readonly seed: number, players: LocalPlayerSetup[]) {
        this.level = withStartPlatforms(buildLevel(levelId, seed), players.length);
        const infos = players.map(p => ({ name: p.name || characterById(p.character).name, character: p.character, skin: p.skin }));
        this.state = createMatch(this.level, infos, rulesFor(mode, players.length), seed);
        this.inputs = players.map(p => new KeyboardInput(p.keys));
        this.local = players.map((p, i) => ({ player: i, keys: p.keys.label }));
        this.remember();
    }

    update(deltaMs: number): GameEvent[] {
        const events: GameEvent[] = [];
        this.acc += Math.min(deltaMs, 250);
        while (this.acc >= STEP_MS) {
            this.acc -= STEP_MS;
            this.remember();
            stepMatch(this.state, this.level, this.inputs.map(i => i.read()));
            events.push(...this.state.events);
        }
        return events;
    }

    positions() {
        const a = this.acc / STEP_MS;
        const s = this.state;
        return {
            players: s.players.map((p, i) => smooth(this.prev[i], p, a)),
            cam: { x: lerp(this.prevCam.x, s.camX, a), y: lerp(this.prevCam.y, s.camY, a) },
        };
    }

    destroy() { this.inputs.forEach(i => i.destroy()); }

    private remember() {
        this.prev = this.state.players.map(p => ({ x: p.x, y: p.y }));
        this.prevCam = { x: this.state.camX, y: this.state.camY };
    }
}

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

/** Interpolate between two positions, but snap on teleports (swap, respawn). */
export function smooth(from: Vec, to: Vec, t: number): Vec {
    if (Math.abs(from.x - to.x) > 60 || Math.abs(from.y - to.y) > 60) return { x: to.x, y: to.y };
    return { x: lerp(from.x, to.x, t), y: lerp(from.y, to.y, t) };
}
