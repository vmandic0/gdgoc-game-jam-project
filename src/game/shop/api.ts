/** Talks to the shop on the game server. Prices and ownership are decided there. */
import type { ShopState } from '../../shared/skins';
import { account, idToken } from '../leaderboard/api';
import { serverUrl } from '../net/serverUrl';
import { setOwned } from './wardrobe';

async function call<T>(path: string, body?: object): Promise<T> {
    const a = account();
    if (!a) throw new Error('SAVE A NAME AND PIN IN OPTIONS FIRST');
    let res: Response;
    try {
        res = await fetch(serverUrl().replace(/^ws/, 'http') + path, {
            method: body ? 'POST' : 'GET',
            headers: { Authorization: `Bearer ${await idToken(a)}`, ...(body && { 'Content-Type': 'application/json' }) },
            body: body && JSON.stringify(body),
            signal: AbortSignal.timeout(30000),
        });
    } catch { throw new Error("CAN'T REACH THE SHOP"); }
    const data = await res.json().catch(() => null);
    if (!res.ok || !data) throw new Error(data?.error ?? "CAN'T REACH THE SHOP");
    return data as T;
}

/** The first request after the free server slept can fail while it wakes up: try again. */
async function withRetry<T>(work: () => Promise<T>, tries = 3): Promise<T> {
    for (let i = 1; ; i++) {
        try { return await work(); }
        catch (e) {
            if (i >= tries || (e as Error).message !== "CAN'T REACH THE SHOP") throw e;
            await new Promise(r => setTimeout(r, 2500));
        }
    }
}

export async function shopState() {
    const state = await withRetry(() => call<ShopState>('/api/shop'));
    setOwned(state.owned);
    return state;
}

/** True when the game runs inside another page (itch.io): Payten can't take over that frame. */
export const embedded = () => window.self !== window.top;

/** A blank tab for the payment page. Must be opened straight from the click, before any await. */
export const openPaymentTab = () => (embedded() ? window.open('', '_blank') : null);

/**
 * Sends the player to Payten's payment page; it brings them back with ?paid=... to the game
 * server's own copy of the game. Returns true when the payment page is in another tab and
 * this page stays open (itch.io), false when this page is leaving.
 */
export async function buy(skin: string, saveCard: boolean, tab: Window | null = null) {
    let redirect: string;
    try { ({ redirect } = await call<{ redirect: string }>('/api/shop/buy', { skin, saveCard })); }
    catch (e) { tab?.close(); throw e; }
    if (tab && !tab.closed) { tab.location.href = redirect; return true; }
    window.location.assign(redirect);
    return false;
}

export const buyWithSavedCard = (skin: string) => call<{ ok: boolean }>('/api/shop/buy-saved', { skin });
export const forgetCard = () => call<{ ok: boolean }>('/api/shop/forget-card', {});

/** The result Payten's redirect left in the address, read once. */
export function takePaymentResult(): string | null {
    const url = new URL(window.location.href);
    const result = url.searchParams.get('paid');
    if (result === null) return null;
    url.searchParams.delete('paid');
    window.history.replaceState(null, '', url);
    return result;
}
