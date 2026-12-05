/** One player's controls for one tick: plain "is it held" booleans. */
export interface Input { left: boolean; right: boolean; jump: boolean; sprint: boolean; item: boolean; down: boolean; }

export const NO_INPUT: Input = { left: false, right: false, jump: false, sprint: false, item: false, down: false };

/** Compact form for the network: 6 bits. */
export function encodeInput(i: Input): number {
    return (+i.left) | (+i.right << 1) | (+i.jump << 2) | (+i.sprint << 3) | (+i.item << 4) | (+i.down << 5);
}

export function decodeInput(bits: number): Input {
    return {
        left: !!(bits & 1), right: !!(bits & 2), jump: !!(bits & 4), sprint: !!(bits & 8), item: !!(bits & 16),
        down: !!(bits & 32),
    };
}
