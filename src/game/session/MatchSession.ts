import type { Level } from '../../shared/level';
import type { GameEvent, GameMode, MatchState } from '../../shared/sim';

export interface Vec { x: number; y: number; }

/**
 * Everything the Game scene needs from "a match that is being played", regardless of where
 * it runs: on this machine (LocalSession) or on the server (OnlineSession). The scene only
 * draws; sessions own the simulation, inputs and networking.
 */
export interface MatchSession {
    readonly mode: GameMode;
    readonly levelId: string;
    readonly seed: number;
    readonly level: Level;
    /** players controlled on this machine and how (for HUD hints) */
    readonly local: { player: number; keys: string }[];
    /** the newest known state of the match (HUD, poses, phase) */
    readonly state: MatchState;
    /** advance by real time; returns events to show now */
    update(deltaMs: number): GameEvent[];
    /** smoothed positions to draw this frame (top-left of hitboxes, camera centre) */
    positions(): { players: Vec[]; cam: Vec };
    destroy(): void;
}
