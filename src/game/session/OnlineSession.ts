import { INTERP_DELAY_MS, STEP_MS } from '../../shared/constants';
import { buildLevel, Level, withStartPlatforms } from '../../shared/level';
import type { MatchSnapshot } from '../../shared/net';
import { statsFor } from '../../shared/powerups';
import {
    Body, createMatch, encodeInput, GameEvent, Input, MatchState, PlayerInfo, rulesFor, stepBody, updateProgress,
} from '../../shared/sim';
import { InputSource, KeyboardInput } from '../input/keyboard';
import { SOLO_KEYMAP } from '../input/keymaps';
import type { NetClient } from '../net/NetClient';
import { lerp, smooth } from './LocalSession';
import type { MatchSession, Vec } from './MatchSession';

interface Buffered { at: number; state: MatchSnapshot; events: GameEvent[]; shown: boolean; }

/** Body fields the client predicts for its own runner. */
const BODY_KEYS = [
    'x', 'y', 'vx', 'vy', 'onGround', 'slope', 'wallDir', 'wallStick', 'facing', 'airJumps', 'coyote', 'wallCoyote', 'lastWallDir',
    'jumpBuffer', 'jumpHeld', 'prevJump', 'lockTicks', 'lockDir', 'prevDown', 'slideAir', 'usedWall', 'wallId', 'wallFresh', 'progress',
] as const;
type Predicted = Body & { progress: number };
const pickBody = (p: Predicted): Predicted => Object.fromEntries(BODY_KEYS.map(k => [k, p[k]])) as unknown as Predicted;

/**
 * A match running on the server.
 *  - Sends this player's input every tick (numbered).
 *  - Own runner: predicted locally with the same physics, so controls respond instantly;
 *    on each snapshot, reset to the server's version and replay the inputs it hasn't seen yet.
 *  - Other runners and the camera: drawn INTERP_DELAY_MS in the past, smoothly interpolated
 *    between snapshots.
 */
export class OnlineSession implements MatchSession {
    readonly mode = 'online' as const;
    readonly level: Level;
    readonly local: { player: number; keys: string }[];
    state: MatchState;

    private input: InputSource = new KeyboardInput(SOLO_KEYMAP);
    private seq = 0;
    private pending: [number, Input][] = [];
    private me: Predicted;
    private prevMe: Vec;
    private correction: Vec = { x: 0, y: 0 };
    private buffer: Buffered[] = [];
    private acc = 0;
    private localEvents: GameEvent[] = [];
    private unsub: (() => void)[] = [];

    /** Create right when the server's 'start' message arrives, so no snapshot is missed. */
    constructor(private net: NetClient, readonly levelId: string, readonly seed: number, readonly you: number, players: PlayerInfo[]) {
        this.level = withStartPlatforms(buildLevel(levelId, seed), players.length);
        this.local = [{ player: you, keys: SOLO_KEYMAP.label }];
        // Same deterministic start the server builds, so there's something to draw immediately.
        this.state = createMatch(this.level, players, rulesFor('online', players.length), seed);
        this.me = pickBody(this.state.players[you]);
        this.prevMe = { x: this.me.x, y: this.me.y };
        this.unsub.push(net.on('snap', m => this.onSnapshot(m.state, m.events, m.ack)));
    }

    private onSnapshot(snap: MatchSnapshot, events: GameEvent[], ack: number) {
        const now = performance.now();
        // Own jumps/landings were already shown when predicted.
        const shown = events.filter(e => !((e.type === 'jump' || e.type === 'land') && e.player === this.you));
        this.buffer.push({ at: now, state: snap, events: shown, shown: false });
        while (this.buffer.length > 2 && this.buffer[1].at < now - INTERP_DELAY_MS - 1000) this.buffer.shift();

        // Reconcile: server's version of me + replay of inputs it hasn't processed yet.
        const before = { x: this.me.x, y: this.me.y };
        const server = snap.players[this.you];
        this.pending = this.pending.filter(([s]) => s > ack);
        this.me = pickBody(server);
        if (snap.phase === 'running' && server.alive && !server.finished) {
            const stats = statsFor(server.effects);
            for (const [, input] of this.pending) {
                stepBody(this.level, this.me, input, stats);
                updateProgress(this.level, this.me);
            }
        }
        // Hide small corrections by easing them out; snap on big ones (swap, respawn).
        const dx = before.x - this.me.x, dy = before.y - this.me.y;
        if (Math.abs(dx) < 64 && Math.abs(dy) < 64) { this.correction.x += dx; this.correction.y += dy; }
        else { this.correction = { x: 0, y: 0 }; this.prevMe = { x: this.me.x, y: this.me.y }; }

        this.state = this.compose(snap);
    }

    update(deltaMs: number): GameEvent[] {
        this.acc += Math.min(deltaMs, 250);
        const batch: [number, number][] = [];
        while (this.acc >= STEP_MS) {
            this.acc -= STEP_MS;
            const input = this.input.read();
            const seq = ++this.seq;
            this.pending.push([seq, input]);
            batch.push([seq, encodeInput(input)]);
            this.predict(input);
        }
        if (batch.length) this.net.send({ t: 'input', inputs: batch });
        const decay = Math.pow(0.85, deltaMs / STEP_MS);
        this.correction.x *= decay; this.correction.y *= decay;

        // Release server events once the interpolated view reaches them.
        const out = this.localEvents;
        this.localEvents = [];
        const renderAt = performance.now() - INTERP_DELAY_MS;
        for (const b of this.buffer) if (!b.shown && b.at <= renderAt) { b.shown = true; out.push(...b.events); }
        return out;
    }

    private predict(input: Input) {
        this.prevMe = { x: this.me.x, y: this.me.y };
        const server = this.state.players[this.you];
        if (this.state.phase === 'countdown') { this.me.prevJump = input.jump; return; }
        if (this.state.phase !== 'running' || !server.alive || server.finished) return;
        const r = stepBody(this.level, this.me, input, statsFor(server.effects));
        updateProgress(this.level, this.me);
        if (r.jump) this.localEvents.push({ type: 'jump', player: this.you, kind: r.jump });
        if (r.landed) this.localEvents.push({ type: 'land', player: this.you });
        this.state = this.compose(this.latest());
    }

    private latest(): MatchSnapshot { return this.buffer.length ? this.buffer[this.buffer.length - 1].state : this.state; }

    /** Latest server state with my runner replaced by the prediction. */
    private compose(snap: MatchSnapshot): MatchState {
        const players = snap.players.slice();
        players[this.you] = { ...players[this.you], ...this.me };
        return { ...snap, players, events: [] };
    }

    positions() {
        const renderAt = performance.now() - INTERP_DELAY_MS;
        const buf = this.buffer;
        let a: MatchSnapshot = this.state, b: MatchSnapshot = this.state, t = 1;
        if (buf.length) {
            let k = buf.length - 1;
            while (k > 0 && buf[k - 1].at > renderAt) k--;
            if (k === 0 || buf[k].at <= renderAt) { a = b = buf[k].state; }
            else {
                a = buf[k - 1].state; b = buf[k].state;
                t = Math.min(1, (renderAt - buf[k - 1].at) / Math.max(1, buf[k].at - buf[k - 1].at));
            }
        }
        const players = b.players.map((p, i) => smooth(a.players[i] ?? p, p, t));
        const meT = this.acc / STEP_MS;
        players[this.you] = {
            x: lerp(this.prevMe.x, this.me.x, meT) + this.correction.x,
            y: lerp(this.prevMe.y, this.me.y, meT) + this.correction.y,
        };
        return { players, cam: { x: lerp(a.camX, b.camX, t), y: lerp(a.camY, b.camY, t) } };
    }

    destroy() {
        this.input.destroy();
        this.unsub.forEach(u => u());
    }
}
