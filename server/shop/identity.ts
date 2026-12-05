/** Who is asking: checks the player's Firebase ID token (their reserved name and PIN). */
import { firebase } from './config';

export interface Player { uid: string; name: string; }

export async function identify(idToken: string): Promise<Player | null> {
    if (!idToken || !firebase.apiKey) return null;
    const base = firebase.emulator ? `http://${firebase.emulator}:9099/` : 'https://';
    const res = await fetch(`${base}identitytoolkit.googleapis.com/v1/accounts:lookup?key=${firebase.apiKey}`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(8000),
    });
    if (!res.ok) return null;
    const user = (await res.json() as { users?: { localId: string; email?: string }[] }).users?.[0];
    return user ? { uid: user.localId, name: (user.email ?? 'player').split('@')[0].toUpperCase() } : null;
}
