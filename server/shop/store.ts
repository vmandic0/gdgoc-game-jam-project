/**
 * Who owns what, and every order. With a Firebase service account it's kept in Firestore (the
 * rules give browsers no access to these collections); without one, in a local file, which is
 * fine for trying things out but is wiped when a free Render instance restarts.
 */
import { createSign } from 'node:crypto';
import { existsSync, mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { firebase } from './config';

export interface UserRecord {
    owned: string[];
    card: { token: string; brand: string; last4: string; traceId?: string } | null;
    /** orders sent to Payten whose result we haven't seen yet */
    pending: string[];
}

export interface OrderRecord {
    id: string; uid: string; skin: string; amount: number;
    status: 'pending' | 'paid' | 'failed';
    sessionToken: string;
    /** where to send the player's browser afterwards */
    returnTo: string;
    created: number;
}

export interface Store {
    readonly kind: string;
    get<T>(collection: 'shopUsers' | 'shopOrders', id: string): Promise<T | null>;
    set(collection: 'shopUsers' | 'shopOrders', id: string, value: unknown): Promise<void>;
}

class FileStore implements Store {
    readonly kind = 'local file .data/shop.json';
    private data: Record<string, unknown> = existsSync('.data/shop.json') ? JSON.parse(readFileSync('.data/shop.json', 'utf8')) : {};
    async get<T>(collection: string, id: string) { return (structuredClone(this.data[`${collection}/${id}`]) as T) ?? null; }
    async set(collection: string, id: string, value: unknown) {
        this.data[`${collection}/${id}`] = structuredClone(value);
        mkdirSync('.data', { recursive: true });
        writeFileSync('.data/shop.json', JSON.stringify(this.data, null, 2));
    }
}

interface ServiceAccount { client_email: string; private_key: string; project_id: string; }

class FirestoreStore implements Store {
    readonly kind = 'Firestore';
    private token = { value: '', expires: 0 };
    constructor(private account: ServiceAccount) {}

    /** Google OAuth with the service account's key (JWT bearer grant). */
    private async accessToken() {
        if (firebase.emulator) return 'owner';
        if (Date.now() < this.token.expires) return this.token.value;
        const now = Math.floor(Date.now() / 1000);
        const part = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
        const unsigned = `${part({ alg: 'RS256', typ: 'JWT' })}.${part({
            iss: this.account.client_email, scope: 'https://www.googleapis.com/auth/datastore',
            aud: 'https://oauth2.googleapis.com/token', iat: now, exp: now + 3600,
        })}`;
        const assertion = `${unsigned}.${createSign('RSA-SHA256').update(unsigned).sign(this.account.private_key, 'base64url')}`;
        const res = await fetch('https://oauth2.googleapis.com/token', {
            method: 'POST', body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion }),
        });
        const body = await res.json() as { access_token?: string; expires_in?: number };
        if (!body.access_token) throw new Error(`service account sign-in failed (HTTP ${res.status})`);
        this.token = { value: body.access_token, expires: Date.now() + ((body.expires_in ?? 3600) - 60) * 1000 };
        return body.access_token;
    }

    private async request(path: string, init: RequestInit = {}) {
        const host = firebase.emulator ? `http://${firebase.emulator}:8080` : 'https://firestore.googleapis.com';
        return fetch(`${host}/v1/projects/${this.account.project_id}/databases/(default)/documents/${path}`, {
            ...init, headers: { Authorization: `Bearer ${await this.accessToken()}`, 'Content-Type': 'application/json' },
            signal: AbortSignal.timeout(10000),
        });
    }

    async get<T>(collection: string, id: string) {
        const res = await this.request(`${collection}/${encodeURIComponent(id)}`);
        if (res.status === 404) return null;
        if (!res.ok) throw new Error(`Firestore read: HTTP ${res.status}`);
        const doc = await res.json() as { fields: { json: { stringValue: string } } };
        return JSON.parse(doc.fields.json.stringValue) as T;
    }

    async set(collection: string, id: string, value: unknown) {
        const res = await this.request(`${collection}/${encodeURIComponent(id)}`, {
            method: 'PATCH', body: JSON.stringify({ fields: { json: { stringValue: JSON.stringify(value) } } }),
        });
        if (!res.ok) throw new Error(`Firestore write: HTTP ${res.status}`);
    }
}

export function openStore(): Store {
    const raw = firebase.serviceAccount.trim();
    if (!raw) return new FileStore();
    try {
        // The JSON itself (a paste that lost its outer braces still works), or the path of the file.
        const json = raw.startsWith('{') ? raw : raw.startsWith('"') ? `{${raw.replace(/^\{|\}$/g, '')}}` : readFileSync(raw, 'utf8');
        return new FirestoreStore(JSON.parse(json) as ServiceAccount);
    } catch (e) {
        console.warn(`FIREBASE_SERVICE_ACCOUNT can't be read, keeping purchases in a local file: ${(e as Error).message}`);
        return new FileStore();
    }
}
