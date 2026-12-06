/** Fullscreen helpers. Browsers may refuse (no user gesture, iframe, policy), so never throw. */
export function enterFullscreen() {
    if (document.fullscreenElement) return;
    document.getElementById('app')?.requestFullscreen?.()
        // Phones: play sideways. Only some browsers allow the lock (and only in fullscreen).
        .then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
        .catch(() => undefined);
}

export function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else enterFullscreen();
}
