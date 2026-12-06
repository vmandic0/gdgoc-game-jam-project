/**
 * Ultra Mario game server: serves the built client (dist/) over HTTP and runs online rooms
 * over WebSocket on the same port. Deploy as one Node web service (e.g. Render).
 *
 *   npm run server          (dev: build + run on :8787)
 *   PORT=10000 node build/server.cjs
 */
import './env';
import { createReadStream, existsSync, statSync } from 'node:fs';
import { createServer } from 'node:http';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, resolve } from 'node:path';
import { WebSocket, WebSocketServer } from 'ws';
import { STEP_MS } from '../src/shared/constants';
import { ClientMsg, isValidRoomCode, PROTOCOL_VERSION, ROOM_CODE_CHARS, ROOM_CODE_LENGTH, ServerMsg } from '../src/shared/net';
import { Room } from './room';
import { publicUrl } from './shop/config';
import { createShop } from './shop/shop';

const PORT = Number(process.env.PORT ?? 8787);
const STATIC_DIR = resolve(process.env.STATIC_DIR ?? 'dist');
const MAX_ROOMS = 200;

const MIME: Record<string, string> = {
    '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.png': 'image/png',
    '.json': 'application/json', '.woff2': 'font/woff2', '.woff': 'font/woff', '.svg': 'image/svg+xml',
    '.ico': 'image/x-icon', '.mp3': 'audio/mpeg', '.ogg': 'audio/ogg', '.wav': 'audio/wav',
};

const shop = createShop(publicUrl(PORT));

const http = createServer((req, res) => {
    const url = new URL(req.url ?? '/', 'http://x');
    if (url.pathname === '/health') { res.writeHead(200, { 'content-type': 'text/plain' }).end('ok'); return; }
    if (shop.handle(req, res, url.pathname)) return;
    let file = normalize(join(STATIC_DIR, decodeURIComponent(url.pathname)));
    if (!file.startsWith(STATIC_DIR)) { res.writeHead(403).end(); return; }
    if (!existsSync(file) || statSync(file).isDirectory()) file = join(STATIC_DIR, 'index.html');
    if (!existsSync(file)) { res.writeHead(404, { 'content-type': 'text/plain' }).end('Ultra Mario server is running (no client build found).'); return; }
    res.writeHead(200, { 'content-type': MIME[extname(file)] ?? 'application/octet-stream' });
    createReadStream(file).pipe(res);
});

const rooms = new Map<string, Room>();
const roomOf = new Map<WebSocket, Room>();

function newCode(): string {
    for (;;) {
        let code = '';
        for (let k = 0; k < ROOM_CODE_LENGTH; k++) code += ROOM_CODE_CHARS[Math.floor(Math.random() * ROOM_CODE_CHARS.length)];
        if (!rooms.has(code)) return code;
    }
}

const send = (ws: WebSocket, msg: ServerMsg) => { if (ws.readyState === ws.OPEN) ws.send(JSON.stringify(msg)); };

const wss = new WebSocketServer({ server: http, maxPayload: 16 * 1024 });
wss.on('connection', ws => {
    ws.on('message', raw => {
        let msg: ClientMsg;
        try { msg = JSON.parse(String(raw)); } catch { return; }
        if (!msg || typeof msg !== 'object') return;
        const room = roomOf.get(ws);

        if (msg.t === 'ping') { send(ws, { t: 'pong', at: msg.at }); return; }
        if (msg.t === 'create' || msg.t === 'join') {
            if (room) return;
            if (msg.v !== PROTOCOL_VERSION) { send(ws, { t: 'error', message: 'Game version mismatch: refresh the page.' }); return; }
            let target: Room | undefined;
            if (msg.t === 'create') {
                if (rooms.size >= MAX_ROOMS) { send(ws, { t: 'error', message: 'Server is full, try again later.' }); return; }
                const code = newCode();
                target = new Room(code, r => rooms.delete(r.code));
                rooms.set(code, target);
            } else {
                const code = String(msg.code).toUpperCase();
                target = isValidRoomCode(code) ? rooms.get(code) : undefined;
                if (!target) { send(ws, { t: 'error', message: `No room with code ${code}.` }); return; }
            }
            const r = target.join(ws, String(msg.name ?? ''), String(msg.character ?? ''));
            if (typeof r === 'string') {
                send(ws, { t: 'error', message: r });
                if (target.size === 0) rooms.delete(target.code);
                return;
            }
            roomOf.set(ws, target);
            return;
        }
        if (msg.t === 'wear') {
            // Only skins this player really owns show up for the others.
            const worn = Array.isArray(msg.skins) ? msg.skins.map(String) : [];
            shop.ownedBy(String(msg.token ?? ''))
                .then(owned => room?.wear(ws, worn.filter(id => owned.includes(id))))
                .catch(e => console.warn('shop: wear:', e.message));
            return;
        }
        room?.handle(ws, msg);
    });
    ws.on('close', () => {
        roomOf.get(ws)?.leave(ws);
        roomOf.delete(ws);
    });
});

// Fixed 60 Hz simulation loop for every room, corrected for timer drift.
let next = performance.now();
function loop() {
    const now = performance.now();
    let steps = 0;
    while (now >= next && steps < 5) {
        for (const room of rooms.values()) room.tick();
        next += STEP_MS;
        steps++;
    }
    if (now - next > 250) next = now; // way behind (laptop slept?): don't try to catch up
    setTimeout(loop, Math.max(0, next - performance.now()));
}
loop();

http.listen(PORT, () => {
    console.log(`Ultra Mario server on port ${PORT} (static: ${STATIC_DIR})`);
    if (!existsSync(join(STATIC_DIR, 'index.html'))) { console.log('No client build found: run "npm run build-nolog" first.'); return; }
    console.log(`  This computer:        http://localhost:${PORT}`);
    for (const list of Object.values(networkInterfaces())) {
        for (const a of list ?? []) {
            if (a.family === 'IPv4' && !a.internal) console.log(`  Same Wi-Fi / network: http://${a.address}:${PORT}`);
        }
    }
});
