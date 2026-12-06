/**
 * Where the online game server is.
 *  - VITE_SERVER_URL set at build time (e.g. wss://ultra-mario.onrender.com) -> use it.
 *    Needed when the client is hosted separately (Firebase Hosting).
 *  - dev server (npm run dev) -> the local game server (npm run server) on port 8787.
 *  - otherwise -> the same host that served the page (client + server on one Render service).
 */
export function serverUrl(): string {
    const configured = import.meta.env.VITE_SERVER_URL as string | undefined;
    if (configured) return configured;
    if (import.meta.env.DEV) return `ws://${location.hostname}:8787`;
    return `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}`;
}
