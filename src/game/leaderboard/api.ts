/**
 * Online leaderboard for the fixed (hand-made) courses, talking to Firebase's REST APIs
 * straight from the browser. A name is reserved by making it a Firebase Auth account whose
 * password is the player's PIN, so names are unique and can be taken back on another computer.
 * Times live in Firestore at leaderboards/{levelId}/scores/{uid}; firestore.rules lets players
 * write only their own, and only improvements.
 *
 * Off (nothing changes in the game) unless the build has VITE_FIREBASE_API_KEY and
 * VITE_FIREBASE_PROJECT_ID. Times come from the browser, so they can be faked.
 */
import { load, save } from '../storage/storage';

const env = import.meta.env;
const KEY: string = env.VITE_FIREBASE_API_KEY ?? '';
const PROJECT: string = env.VITE_FIREBASE_PROJECT_ID ?? '';
/** host running the Firebase emulators (testing only) */
const EMULATOR: string = env.VITE_FIREBASE_EMULATOR ?? '';

export const leaderboardEnabled = !!(KEY && PROJECT);
export const PIN_LENGTH = 6; // Firebase's shortest allowed password
export const TOP = 10;

const api = (host: string, port: number) => (EMULATOR ? `http://${EMULATOR}:${port}/${host}` : `https://${host}`);
const AUTH = `${api('identitytoolkit.googleapis.com', 9099)}/v1/accounts`;
const TOKEN = `${api('securetoken.googleapis.com', 9099)}/v1/token`;
const STORE = `${EMULATOR ? `http://${EMULATOR}:8080` : 'https://firestore.googleapis.com'}/v1/projects/${PROJECT}/databases/(default)/documents`;
/** names are accounts; this domain never receives mail (must match firestore.rules) */
const DOMAIN = 'players.voiddash.example';

/** The name this browser has reserved. The PIN itself is never stored. */
export interface Account { name: string; uid: string; refreshToken: string; }
export interface Row { rank: number; name: string; ticks: number; mine: boolean; }
export interface Board { top: Row[]; /** your row, when you're not in the top */ me: Row | null; }

export const account = () => load<Account | null>('account', null);
export const forgetAccount = () => save('account', null);

class ApiError extends Error {
    constructor(readonly status: number, message: string) { super(message); }
}

async function call(url: string, init: RequestInit = {}) {
    const res = await fetch(url, { ...init, signal: AbortSignal.timeout(8000) });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(res.status, body?.error?.message ?? res.statusText);
    return body;
}

const post = (url: string, data: unknown, token?: string, method = 'POST') => call(url, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) },
    body: JSON.stringify(data),
});

/** Reserves `name`, or signs back into it with its PIN. Returns an error message, or null. */
export async function claimName(name: string, pin: string): Promise<string | null> {
    const login = { email: `${name.toLowerCase()}@${DOMAIN}`, password: pin, returnSecureToken: true };
    const enter = async (action: 'signUp' | 'signInWithPassword') => {
        const r = await post(`${AUTH}:${action}?key=${KEY}`, login);
        save<Account>('account', { name, uid: r.localId, refreshToken: r.refreshToken });
    };
    try {
        try { await enter('signUp'); }
        catch (e) {
            if (!(e instanceof ApiError && e.message.startsWith('EMAIL_EXISTS'))) throw e;
            await enter('signInWithPassword');
        }
        return null;
    } catch (e) {
        const m = e instanceof ApiError ? e.message : '';
        if (/INVALID_LOGIN_CREDENTIALS|INVALID_PASSWORD/.test(m)) return 'NAME TAKEN (OR WRONG PIN)';
        if (m.startsWith('TOO_MANY_ATTEMPTS')) return 'TOO MANY TRIES, WAIT A BIT';
        console.warn('leaderboard:', e);
        return "CAN'T REACH THE LEADERBOARD";
    }
}

export async function idToken(a: Account): Promise<string> {
    const r = await call(`${TOKEN}?key=${KEY}`, {
        method: 'POST', body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: a.refreshToken }),
    });
    return r.id_token;
}

interface ScoreDoc { name: string; fields: { name: { stringValue: string }; ticks: { integerValue: string } }; }

const scores = (levelId: string) => `${STORE}/leaderboards/${encodeURIComponent(levelId)}`;

async function bestOf(levelId: string, uid: string): Promise<number | null> {
    try {
        const doc: ScoreDoc = await call(`${scores(levelId)}/scores/${uid}`);
        return Number(doc.fields.ticks.integerValue);
    } catch (e) {
        if (e instanceof ApiError && e.status === 404) return null;
        throw e;
    }
}

/** Saves `ticks` if it's your best on this course (and you have a name). */
export async function submitScore(levelId: string, ticks: number) {
    const a = account();
    if (!a) return;
    const best = await bestOf(levelId, a.uid);
    if (best !== null && best <= ticks) return;
    const fields = { name: { stringValue: a.name }, ticks: { integerValue: String(ticks) } };
    await post(`${scores(levelId)}/scores/${a.uid}`, { fields }, await idToken(a), 'PATCH');
}

export async function fetchBoard(levelId: string): Promise<Board> {
    const uid = account()?.uid;
    const from = [{ collectionId: 'scores' }];
    const result: { document?: ScoreDoc }[] = await post(`${scores(levelId)}:runQuery`, {
        structuredQuery: { from, orderBy: [{ field: { fieldPath: 'ticks' }, direction: 'ASCENDING' }], limit: TOP },
    });
    const top = result.flatMap(r => (r.document ? [r.document] : [])).map((d, i): Row => ({
        rank: i + 1, name: d.fields.name.stringValue, ticks: Number(d.fields.ticks.integerValue),
        mine: d.name.endsWith(`/${uid}`),
    }));
    if (!uid || top.some(r => r.mine)) return { top, me: null };

    const ticks = await bestOf(levelId, uid);
    if (ticks === null) return { top, me: null };
    const [count] = await post(`${scores(levelId)}:runAggregationQuery`, {
        structuredAggregationQuery: {
            structuredQuery: { from, where: { fieldFilter: { field: { fieldPath: 'ticks' }, op: 'LESS_THAN', value: { integerValue: String(ticks) } } } },
            aggregations: [{ alias: 'faster', count: {} }],
        },
    });
    const rank = Number(count.result.aggregateFields.faster.integerValue) + 1;
    return { top, me: { rank, name: account()!.name, ticks, mine: true } };
}
