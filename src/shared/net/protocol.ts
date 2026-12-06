import type { GameEvent } from '../sim/events';
import type { MatchState, PlayerInfo } from '../sim/match';

/**
 * Messages between the browser and the game server (JSON over a WebSocket).
 *
 * The server is authoritative: it runs the same simulation as single player (src/shared/sim)
 * at 60 ticks/s. Clients only send their inputs; the server sends back snapshots of the
 * whole match. Clients predict their own runner locally so controls feel instant.
 */

export const PROTOCOL_VERSION = 9; // bump whenever the simulation changes: old clients would mispredict
export const ROOM_CODE_LENGTH = 4;
export const ROOM_CODE_CHARS = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; // no I/O/0/1 to avoid mix-ups

export interface LobbyPlayer extends PlayerInfo { connected: boolean; }

// ------------------------------------------------------------------ client -> server
export type ClientMsg =
    | { t: 'create'; v: number; name: string; character: string }
    | { t: 'join'; v: number; code: string; name: string; character: string }
    | { t: 'setLevel'; levelId: string }
    /** host only: turn the elimination zone on / off */
    | { t: 'setZone'; on: boolean }
    | { t: 'start' }
    /** lobby: skins you want to wear; `token` proves you own them */
    | { t: 'wear'; token: string; skins: string[] }
    | { t: 'backToLobby' }
    /** host only: start the current race over */
    | { t: 'restart' }
    /** lobby: ask the player in slot `target` to trade characters */
    | { t: 'swapRequest'; target: number }
    | { t: 'swapReply'; accept: boolean }
    /** one entry per client tick: [sequence number, input bits] */
    | { t: 'input'; inputs: [number, number][] }
    | { t: 'ping'; at: number };

// ------------------------------------------------------------------ server -> client
/** Snapshot of a match. Same shape as MatchState minus the parts the client doesn't need. */
export type MatchSnapshot = Omit<MatchState, 'events'>;

export type ServerMsg =
    | { t: 'error'; message: string }
    /** `zone`: whether falling too far behind knocks you out */
    | { t: 'lobby'; code: string; you: number; host: number; players: LobbyPlayer[]; levelId: string; zone: boolean; inMatch: boolean }
    | { t: 'start'; levelId: string; seed: number; you: number; players: PlayerInfo[]; zone: boolean }
    /** `ack` = last input sequence number of yours the server has applied */
    | { t: 'snap'; ack: number; state: MatchSnapshot; events: GameEvent[] }
    | { t: 'pong'; at: number }
    /** someone wants to trade characters with you */
    | { t: 'swapAsk'; name: string; character: string }
    /** the pending question to you is void (they left, or the race started) */
    | { t: 'swapCancel' }
    /** answer to your own request */
    | { t: 'swapResult'; ok: boolean; message: string };

export function isValidRoomCode(code: string) {
    return code.length === ROOM_CODE_LENGTH && [...code].every(c => ROOM_CODE_CHARS.includes(c));
}
