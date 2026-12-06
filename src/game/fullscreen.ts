/** Fullscreen helpers. Browsers may refuse (no user gesture, iframe, policy), so never throw. */
export function enterFullscreen() {
    if (document.fullscreenElement) return;
    document.getElementById('app')?.requestFullscreen?.()
        // Phones: play sideways. Only some browsers allow the lock (and only in fullscreen).
        .then(() => (screen.orientation as unknown as { lock?: (o: string) => Promise<void> }).lock?.('landscape'))
        .catch(() => undefined);
}

/**
 * Phones: the browser's own bars eat the game, so go fullscreen (and sideways) on every tap
 * until it sticks. Browsers only allow that from a tap, which is why it waits for one.
 */
export function fullscreenOnTap() {
    const touch = window.matchMedia?.('(pointer: coarse)').matches || 'ontouchstart' in window;
    if (touch) document.addEventListener('touchend', () => enterFullscreen(), { passive: true });
}

export function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else enterFullscreen();
}
