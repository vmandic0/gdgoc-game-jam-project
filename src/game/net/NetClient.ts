import { ClientMsg, PROTOCOL_VERSION, ServerMsg } from '../../shared/net';
import { serverUrl } from './serverUrl';

type Handler<T extends ServerMsg['t']> = (msg: Extract<ServerMsg, { t: T }>) => void;

/**
 * The browser's connection to the game server. One instance lives for the whole online
 * session (menu -> lobby -> races -> lobby ...); scenes subscribe to the messages they need
 * and unsubscribe on shutdown.
 */
export class NetClient {
    private ws: WebSocket | null = null;
    private handlers = new Map<string, Set<(m: ServerMsg) => void>>();
    private closeHandlers = new Set<(reason: string) => void>();
    /** round-trip time in ms (smoothed) */
    rtt = 0;
    private pingTimer = 0;
    private lobby: Extract<ServerMsg, { t: 'lobby' }> | null = null;

    /** whether this player hosts the room they're in */
    get isHost() { return !!this.lobby && this.lobby.you === this.lobby.host; }

    get connected() { return this.ws?.readyState === WebSocket.OPEN; }

    connect(): Promise<void> {
        if (this.connected) return Promise.resolve();
        return new Promise((resolve, reject) => {
            const ws = new WebSocket(serverUrl());
            this.ws = ws;
            let opened = false;
            ws.onopen = () => {
                opened = true;
                this.pingTimer = window.setInterval(() => this.send({ t: 'ping', at: performance.now() }), 2000);
                resolve();
            };
            ws.onerror = () => { if (!opened) reject(new Error('Could not reach the game server.')); };
            ws.onclose = () => {
                window.clearInterval(this.pingTimer);
                if (this.ws === ws) this.ws = null;
                if (opened) this.closeHandlers.forEach(h => h('Lost connection to the server.'));
            };
            ws.onmessage = e => {
                let msg: ServerMsg;
                try { msg = JSON.parse(e.data); } catch { return; }
                if (msg.t === 'pong') {
                    const sample = performance.now() - msg.at;
                    this.rtt = this.rtt ? this.rtt * 0.8 + sample * 0.2 : sample;
                }
                if (msg.t === 'lobby') this.lobby = msg;
                this.handlers.get(msg.t)?.forEach(h => h(msg));
            };
        });
    }

    send(msg: ClientMsg) {
        if (this.connected) this.ws!.send(JSON.stringify(msg));
    }

    create(name: string, character: string) { this.send({ t: 'create', v: PROTOCOL_VERSION, name, character }); }
    join(code: string, name: string, character: string) { this.send({ t: 'join', v: PROTOCOL_VERSION, code, name, character }); }

    /** Subscribe; returns an unsubscribe function. */
    on<T extends ServerMsg['t']>(type: T, handler: Handler<T>): () => void {
        let set = this.handlers.get(type);
        if (!set) this.handlers.set(type, set = new Set());
        set.add(handler as (m: ServerMsg) => void);
        return () => set!.delete(handler as (m: ServerMsg) => void);
    }

    onClose(handler: (reason: string) => void): () => void {
        this.closeHandlers.add(handler);
        return () => this.closeHandlers.delete(handler);
    }

    disconnect() {
        const ws = this.ws;
        this.ws = null;
        window.clearInterval(this.pingTimer);
        ws?.close();
    }
}

/** The single connection shared by the online scenes. */
export const net = new NetClient();
