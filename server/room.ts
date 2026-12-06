import type { WebSocket } from 'ws';
import { characterById, CHARACTERS } from '../src/shared/characters';
import { MAX_INPUT_QUEUE, MAX_PLAYERS, SNAPSHOT_EVERY_TICKS } from '../src/shared/constants';
import { buildLevel, Level, levelEntry, withStartPlatforms } from '../src/shared/level';
import type { ClientMsg, LobbyPlayer, ServerMsg } from '../src/shared/net';
import { skinFor } from '../src/shared/skins';
import { createMatch, decodeInput, GameEvent, Input, MatchState, NO_INPUT, retire, rulesFor, stepMatch } from '../src/shared/sim';

/** One connected player in a room. */
interface Member {
    socket: WebSocket | null;
    name: string;
    character: string;
    /** skins they own and want to wear */
    skins: string[];
    /** inputs received but not yet simulated */
    queue: [number, Input][];
    lastInput: Input;
    ack: number;
}

/**
 * A game room: a lobby of up to 4 players and, once the host starts it, an authoritative
 * match. The room owns its members' inputs and runs the shared simulation.
 */
export class Room {
    readonly members: Member[] = [];
    host = 0;
    levelId = 'random';
    /** the elimination zone (host's choice in the lobby) */
    zone = true;
    private match: { state: MatchState; level: Level; events: GameEvent[] } | null = null;
    /** open character-trade questions (by member, so they survive index shifts) */
    private swaps: { from: Member; to: Member }[] = [];

    constructor(readonly code: string, private readonly onEmpty: (room: Room) => void) {}

    get inMatch() { return this.match !== null; }
    get size() { return this.members.filter(m => m.socket).length; }

    /** Returns the new member's index, or an error message. */
    join(socket: WebSocket, name: string, character: string): number | string {
        if (this.match) return 'That race has already started.';
        if (this.members.length >= MAX_PLAYERS) return 'That room is full.';
        const taken = new Set(this.members.map(m => m.character));
        if (taken.has(character) || !CHARACTERS.some(c => c.id === character)) {
            character = CHARACTERS.find(c => !taken.has(c.id))!.id;
        }
        const clean = name.replace(/[^\w \-]/g, '').trim().slice(0, 12) || characterById(character).name;
        this.members.push({ socket, name: clean, character, skins: [], queue: [], lastInput: NO_INPUT, ack: 0 });
        this.broadcastLobby();
        return this.members.length - 1;
    }

    wear(socket: WebSocket, skins: string[]) {
        const me = this.members.find(m => m.socket === socket);
        if (!me) return;
        me.skins = skins;
        if (!this.match) this.broadcastLobby();
    }

    /** What others see of a member: the skin follows whichever character they have now. */
    private info(m: Member) {
        return { name: m.name, character: m.character, skin: skinFor(m.character, m.skins) };
    }

    leave(socket: WebSocket) {
        const i = this.members.findIndex(m => m.socket === socket);
        if (i < 0) return;
        this.cancelSwaps(this.members[i], `${this.members[i].name} left.`);
        if (this.match) {
            retire(this.match.state, i);
            // Keep the slot so player indices stay stable; the runner just stops moving.
            this.members[i].socket = null;
            this.members[i].queue = [];
            this.members[i].lastInput = NO_INPUT;
        } else {
            this.members.splice(i, 1);
        }
        if (this.size === 0) { this.onEmpty(this); return; }
        if (i === this.host || !this.members[this.host]?.socket) this.host = this.members.findIndex(m => m.socket);
        else if (!this.match && i < this.host) this.host--;
        this.broadcastLobby();
    }

    handle(socket: WebSocket, msg: ClientMsg) {
        const i = this.members.findIndex(m => m.socket === socket);
        if (i < 0) return;
        const me = this.members[i];
        switch (msg.t) {
            case 'input':
                for (const [seq, bits] of msg.inputs) {
                    if (seq > me.ack && !me.queue.some(q => q[0] === seq)) me.queue.push([seq, decodeInput(bits)]);
                }
                if (me.queue.length > MAX_INPUT_QUEUE) me.queue.splice(0, me.queue.length - MAX_INPUT_QUEUE);
                break;
            case 'setLevel':
                if (i === this.host && !this.match) { this.levelId = levelEntry(msg.levelId).id; this.broadcastLobby(); }
                break;
            case 'setZone':
                if (i === this.host && !this.match) { this.zone = !!msg.on; this.broadcastLobby(); }
                break;
            case 'start':
                if (i === this.host && !this.match) this.start(socket);
                break;
            case 'restart':
                this.send(socket, { t: 'error', message: 'Online restart is disabled.' });
                break;
            case 'swapRequest':
                if (!this.match) this.requestSwap(me, this.members[msg.target]);
                break;
            case 'swapReply':
                if (!this.match) this.replySwap(me, !!msg.accept);
                break;
            case 'backToLobby':
                if (i === this.host && this.match?.state.phase === 'over') this.endMatch();
                break;
        }
    }

    private requestSwap(from: Member, to: Member | undefined) {
        if (!to || to === from || !to.socket) return;
        const fail = (message: string) => this.send(from.socket, { t: 'swapResult', ok: false, message });
        if (this.swaps.some(s => s.from === from)) return fail('You already asked for a swap.');
        if (this.swaps.some(s => s.to === to || s.from === to || s.to === from)) return fail('Another swap is pending.');
        this.swaps.push({ from, to });
        this.send(to.socket, { t: 'swapAsk', name: from.name, character: from.character });
    }

    private replySwap(to: Member, accept: boolean) {
        const k = this.swaps.findIndex(s => s.to === to);
        if (k < 0) return;
        const [{ from }] = this.swaps.splice(k, 1);
        if (accept) [from.character, to.character] = [to.character, from.character];
        this.send(from.socket, { t: 'swapResult', ok: accept, message: `${to.name} ${accept ? 'accepted' : 'declined'} the swap.` });
        if (accept) this.broadcastLobby();
    }

    /** Drop open swaps involving `member` (or all of them), counting them as declined. */
    private cancelSwaps(member: Member | null, message: string) {
        this.swaps = this.swaps.filter(({ from, to }) => {
            if (member && from !== member && to !== member) return true;
            if (from !== member) this.send(from.socket, { t: 'swapResult', ok: false, message });
            if (to !== member) this.send(to.socket, { t: 'swapCancel' });
            return false;
        });
    }

    private start(hostSocket: WebSocket) {
        if (this.size < 2) { this.send(hostSocket, { t: 'error', message: 'Need at least 2 players.' }); return; }
        // Drop slots of people who left while in the lobby
        for (let k = this.members.length - 1; k >= 0; k--) if (!this.members[k].socket) this.members.splice(k, 1);
        this.host = Math.max(0, this.members.findIndex(m => m.socket === hostSocket));
        this.cancelSwaps(null, 'Race started: swap declined.');
        const seed = (Math.random() * 2 ** 31) >>> 0;
        const players = this.members.map(m => this.info(m));
        const level = withStartPlatforms(buildLevel(this.levelId, seed), players.length);
        const state = createMatch(level, players, rulesFor('online', players.length, { zone: this.zone }), seed);
        this.match = { state, level, events: [] };
        this.members.forEach((m, you) => {
            m.queue = []; m.ack = 0; m.lastInput = NO_INPUT;
            this.send(m.socket, { t: 'start', levelId: this.levelId, seed, you, players, zone: this.zone });
        });
    }

    private endMatch() {
        this.match = null;
        for (let k = this.members.length - 1; k >= 0; k--) if (!this.members[k].socket) this.members.splice(k, 1);
        this.host = Math.max(0, this.host >= this.members.length ? 0 : this.host);
        this.broadcastLobby();
    }

    /** Called by the server's 60 Hz loop. */
    tick() {
        const m = this.match;
        if (!m) return;
        const inputs = this.members.map(mem => {
            const next = mem.queue.shift();
            if (next) { mem.ack = next[0]; mem.lastInput = next[1]; }
            return mem.lastInput; // nothing arrived in time: assume they're still holding the same keys
        });
        stepMatch(m.state, m.level, inputs);
        m.events.push(...m.state.events);
        if (m.state.tick % SNAPSHOT_EVERY_TICKS === 0 || m.state.phase === 'over') this.sendSnapshot();
    }

    private sendSnapshot() {
        const m = this.match!;
        const { events: _e, ...state } = m.state;
        const events = m.events;
        m.events = [];
        this.members.forEach(mem => this.send(mem.socket, { t: 'snap', ack: mem.ack, state, events }));
    }

    private broadcastLobby() {
        const players: LobbyPlayer[] = this.members.map(m => ({ ...this.info(m), connected: !!m.socket }));
        this.members.forEach((m, you) => this.send(m.socket, {
            t: 'lobby', code: this.code, you, host: this.host, players, levelId: this.levelId, zone: this.zone, inMatch: this.inMatch,
        }));
    }

    send(socket: WebSocket | null, msg: ServerMsg) {
        if (socket && socket.readyState === socket.OPEN) socket.send(JSON.stringify(msg));
    }
}
