/**
 * The shop: HTTP API for the browser, and Payten's return address. Skins are handed out only
 * here, only after Payten itself confirms the sale, and only once per order.
 */
import type { IncomingMessage, ServerResponse } from 'node:http';
import { ShopState, Skin, skinById } from '../../src/shared/skins';
import { paytenConfigured } from './config';
import { identify, Player } from './identity';
import { cardInfo, isPaid, newOrderId, payWithSavedCard, signatureOk, startPayment, traceIdOf } from './payten';
import { openStore, OrderRecord, UserRecord } from './store';

const DAY = 24 * 60 * 60 * 1000;
const cardBrand = (bin: string | null) => (bin?.startsWith('4') ? 'VISA' : /^[25]/.test(bin ?? '') ? 'MASTERCARD' : 'CARD');

export function createShop(publicUrl: string) {
    const store = openStore();
    const returnUrl = `${publicUrl}/pay/return`;

    /** Changes to one player's records happen one at a time. */
    const queues = new Map<string, Promise<unknown>>();
    function locked<T>(uid: string, work: () => Promise<T>): Promise<T> {
        const next = (queues.get(uid) ?? Promise.resolve()).catch(() => undefined).then(work);
        queues.set(uid, next);
        return next;
    }

    const user = async (uid: string): Promise<UserRecord> =>
        (await store.get<UserRecord>('shopUsers', uid)) ?? { owned: [], card: null, pending: [] };

    /** Closes an order; a paid one adds its skin (adding twice changes nothing). */
    async function close(order: OrderRecord, status: 'paid' | 'failed') {
        const u = await user(order.uid);
        if (status === 'paid' && !u.owned.includes(order.skin)) u.owned.push(order.skin);
        u.pending = u.pending.filter(id => id !== order.id);
        await store.set('shopUsers', order.uid, u);
        await store.set('shopOrders', order.id, { ...order, status });
    }

    /** Catches payments whose redirect never got back to us (closed tab, lost connection). */
    async function settlePending(uid: string) {
        for (const id of (await user(uid)).pending) {
            const order = await store.get<OrderRecord>('shopOrders', id);
            if (!order) continue;
            if (await isPaid(id, order.amount)) await close(order, 'paid');
            else if (Date.now() - order.created > DAY) await close(order, 'failed');
        }
    }

    async function state(uid: string): Promise<ShopState> {
        if (paytenConfigured()) await settlePending(uid).catch(e => console.warn('shop: pending check:', e.message));
        const u = await user(uid);
        return { configured: paytenConfigured(), owned: u.owned, card: u.card && { brand: u.card.brand, last4: u.card.last4 } };
    }

    async function newOrder(player: Player, skin: Skin, returnTo: string, sessionToken = '') {
        const order: OrderRecord = {
            id: newOrderId(), uid: player.uid, skin: skin.id, amount: skin.price,
            status: 'pending', sessionToken, returnTo, created: Date.now(),
        };
        return { order, payment: { id: order.id, amount: order.amount, customer: player.uid, name: player.name } };
    }

    async function remember(order: OrderRecord) {
        await store.set('shopOrders', order.id, order);
        const u = await user(order.uid);
        u.pending = [...u.pending.slice(-9), order.id];
        await store.set('shopUsers', order.uid, u);
    }

    /** Buy on Payten's page. */
    async function buy(player: Player, skin: Skin, saveCard: boolean, returnTo: string) {
        const { order, payment } = await newOrder(player, skin, returnTo);
        const session = await startPayment(payment, returnUrl, saveCard);
        order.sessionToken = session.sessionToken;
        await remember(order);
        return { redirect: session.page };
    }

    /** Buy with the saved card. */
    async function buySaved(player: Player, skin: Skin) {
        const { card } = await user(player.uid);
        if (!card) return { ok: false };
        const { order, payment } = await newOrder(player, skin, '');
        await remember(order);
        const ok = await payWithSavedCard(payment, card.token) && await isPaid(order.id, order.amount);
        await close(order, ok ? 'paid' : 'failed');
        return { ok };
    }

    /** Payten sends the player's browser here with the result. */
    async function paymentReturn(post: URLSearchParams): Promise<{ returnTo: string; result: 'ok' | 'failed' | 'pending' }> {
        const order = await store.get<OrderRecord>('shopOrders', post.get('merchantPaymentId') ?? '');
        if (!order) return { returnTo: publicUrl, result: 'failed' };
        const back = (result: 'ok' | 'failed' | 'pending') => ({ returnTo: order.returnTo || publicUrl, result });
        return locked(order.uid, async () => {
            const current = (await store.get<OrderRecord>('shopOrders', order.id))!;
            if (current.status === 'paid') return back('ok'); // a refresh or a second delivery

            const signed = signatureOk(post);
            if (signed === false || post.get('sessionToken') !== order.sessionToken || post.get('customerId') !== order.uid) {
                console.warn(`shop: order ${order.id}: signature or session doesn't match, ignored (check PAYTEN_SECRET_KEY)`);
                return back('pending');
            }
            if (post.get('responseCode') !== '00') {
                console.warn(`shop: order ${order.id}: ${post.get('responseCode')} ${post.get('responseMsg')} ${post.get('errorCode') ?? ''}`);
                // Unsigned, so only believed for the message; the pending check settles the order.
                if (signed) await close(current, 'failed');
                return back('failed');
            }
            // What counts: Payten itself, asked server to server, has the sale.
            if (!await isPaid(order.id, order.amount)) return back('pending');
            await close(current, 'paid');

            const token = post.get('cardToken');
            if (token) {
                const last4 = post.get('panLast4');
                const info = last4 ? { brand: cardBrand(post.get('cardBin')), last4 }
                    : await cardInfo(order.uid, token).catch(() => ({ brand: 'CARD', last4: '????' }));
                await store.set('shopUsers', order.uid, { ...await user(order.uid), card: { token, traceId: traceIdOf(post), ...info } });
            }
            return back('ok');
        });
    }

    // ---------------------------------------------------------------- HTTP

    const readBody = (req: IncomingMessage) => new Promise<string>((resolve, reject) => {
        let body = '';
        req.on('data', chunk => { body += chunk; if (body.length > 32 * 1024) { reject(new Error('too large')); req.destroy(); } });
        req.on('end', () => resolve(body));
        req.on('error', reject);
    });

    const json = (res: ServerResponse, status: number, value: unknown) =>
        res.writeHead(status, { 'content-type': 'application/json', 'cache-control': 'no-store' }).end(JSON.stringify(value));

    /** Only send players back to our own pages (or a dev server on this computer). */
    function safeReturnTo(origin: string | undefined) {
        const ok = origin && (origin === new URL(publicUrl).origin || /^http:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
            || origin === process.env.SHOP_CLIENT_URL);
        return ok ? origin : publicUrl;
    }

    /** Returns false if the request isn't for the shop. */
    function handle(req: IncomingMessage, res: ServerResponse, path: string): boolean {
        if (path !== '/pay/return' && !path.startsWith('/api/shop')) return false;
        // The client may be served from elsewhere (dev server); callers prove who they are with a token.
        res.setHeader('Access-Control-Allow-Origin', '*');
        res.setHeader('Access-Control-Allow-Headers', 'Authorization, Content-Type');
        if (req.method === 'OPTIONS') { res.writeHead(204).end(); return true; }

        void (async () => {
            if (path === '/pay/return') {
                const post = new URLSearchParams(req.method === 'POST' ? await readBody(req) : '');
                const { returnTo, result } = await paymentReturn(post);
                res.writeHead(303, { location: `${returnTo.replace(/\/$/, '')}/?paid=${result}` }).end();
                return;
            }
            const player = await identify((req.headers.authorization ?? '').replace(/^Bearer /, ''));
            if (!player) return json(res, 401, { error: 'SAVE A NAME AND PIN IN OPTIONS FIRST' });
            if (path === '/api/shop' && req.method === 'GET') return json(res, 200, await locked(player.uid, () => state(player.uid)));
            if (req.method !== 'POST') return json(res, 404, { error: 'NOT FOUND' });

            if (path === '/api/shop/forget-card') {
                await locked(player.uid, async () => store.set('shopUsers', player.uid, { ...await user(player.uid), card: null }));
                return json(res, 200, { ok: true });
            }
            const body = JSON.parse(await readBody(req) || '{}') as { skin?: string; saveCard?: boolean };
            const skin = skinById(String(body.skin));
            if (!skin) return json(res, 400, { error: 'NO SUCH SKIN' });
            if (!paytenConfigured()) return json(res, 503, { error: 'PAYMENTS ARE NOT SET UP' });

            await locked(player.uid, async () => {
                if ((await user(player.uid)).owned.includes(skin.id)) return json(res, 409, { error: 'YOU ALREADY OWN IT' });
                if (path === '/api/shop/buy') return json(res, 200, await buy(player, skin, !!body.saveCard, safeReturnTo(req.headers.origin)));
                if (path === '/api/shop/buy-saved') return json(res, 200, await buySaved(player, skin));
                return json(res, 404, { error: 'NOT FOUND' });
            });
        })().catch(e => {
            console.warn('shop:', e.message);
            if (!res.headersSent) json(res, 502, { error: 'PAYMENT SERVICE ERROR' });
        });
        return true;
    }

    /** Skins this player owns, for the online lobby. */
    async function ownedBy(idToken: string): Promise<string[]> {
        const player = await identify(idToken);
        return player ? (await user(player.uid)).owned : [];
    }

    console.log(`Shop: Payten ${paytenConfigured() ? 'configured' : 'NOT configured (see .env.example)'}, purchases in ${store.kind}, return URL ${returnUrl}`);
    return { handle, ownedBy };
}

export type Shop = ReturnType<typeof createShop>;
