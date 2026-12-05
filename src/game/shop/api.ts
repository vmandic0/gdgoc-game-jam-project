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

export async function shopState() {
    const state = await call<ShopState>('/api/shop');
    setOwned(state.owned);
    return state;
}

/** Leaves the game for Payten's payment page; it brings the player back with ?paid=... */
export async function buy(skin: string, saveCard: boolean) {
    const { redirect } = await call<{ redirect: string }>('/api/shop/buy', { skin, saveCard });
    window.location.assign(redirect);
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
