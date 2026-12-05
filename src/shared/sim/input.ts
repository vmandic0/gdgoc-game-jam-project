/** One player's controls for one tick: plain "is it held" booleans. */
export interface Input { left: boolean; right: boolean; jump: boolean; item: boolean; }

export const NO_INPUT: Input = { left: false, right: false, jump: false, item: false };

/** Compact form for the network: 4 bits. */
export function encodeInput(i: Input): number {
    return (+i.left) | (+i.right << 1) | (+i.jump << 2) | (+i.item << 3);
}

export function decodeInput(bits: number): Input {
    return {
        left: !!(bits & 1), right: !!(bits & 2), jump: !!(bits & 4), item: !!(bits & 8),
    };
}
