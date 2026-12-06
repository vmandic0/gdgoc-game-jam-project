/**
 * Game modes and the rules each one uses. The simulation only looks at Rules, so adding a
 * mode means adding a case here (and a menu entry), not touching the sim.
 */
export type GameMode = 'single' | 'local' | 'online';

export interface Rules {
    /** falling off the shared camera eliminates you */
    offscreenElimination: boolean;
    /** dying puts you back on the route (time trial) instead of eliminating you */
    respawnOnDeath: boolean;
    /** the race ends when only one runner is left */
    endWhenOneLeft: boolean;
}

/** Room settings that change the rules (online lobby). */
export interface RuleOptions {
    /** versus: the elimination zone is on (default) */
    zone?: boolean;
}

export function rulesFor(mode: GameMode, playerCount: number, options: RuleOptions = {}): Rules {
    const versus = playerCount > 1;
    switch (mode) {
        case 'single':
            return { offscreenElimination: false, respawnOnDeath: true, endWhenOneLeft: false };
        case 'local':
        case 'online':
            return { offscreenElimination: versus && options.zone !== false, respawnOnDeath: !versus, endWhenOneLeft: versus };
    }
}

export const MODE_NAMES: Record<GameMode, string> = {
    single: 'Single Player',
    local: 'Local Multiplayer',
    online: 'Online',
};
