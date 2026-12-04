/** Fullscreen helpers. Browsers may refuse (no user gesture, iframe, policy), so never throw. */
export function enterFullscreen() {
    if (document.fullscreenElement) return;
    document.getElementById('app')?.requestFullscreen?.().catch(() => undefined);
}

export function toggleFullscreen() {
    if (document.fullscreenElement) document.exitFullscreen().catch(() => undefined);
    else enterFullscreen();
}
