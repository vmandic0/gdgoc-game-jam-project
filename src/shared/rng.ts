export type Rng = ReturnType<typeof createRng>;

/** Small deterministic PRNG (mulberry32). Same seed => same results on every machine. */
export function createRng(seed: number) {
    let a = seed >>> 0;
    const next = () => {
        a = (a + 0x6d2b79f5) >>> 0;
        let t = a;
        t = Math.imul(t ^ (t >>> 15), t | 1);
        t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
        return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    return {
        next,
        range: (min: number, max: number) => min + next() * (max - min),
        int: (min: number, max: number) => Math.floor(min + next() * (max - min + 1)),
        chance: (p: number) => next() < p,
        pick: <T>(items: readonly T[]) => items[Math.floor(next() * items.length)],
    };
}

/** Stateless deterministic hash of a few integers -> uint32 (for rolls that must match everywhere). */
export function hash32(...values: number[]): number {
    let h = 0x811c9dc5;
    for (const v of values) {
        h = Math.imul(h ^ (v | 0), 0x01000193);
        h ^= h >>> 13;
        h = Math.imul(h, 0x5bd1e995);
        h ^= h >>> 15;
    }
    return h >>> 0;
}
