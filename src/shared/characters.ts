/**
 * Playable characters. Gameplay is identical for all of them; this list only says which
 * characters exist (the server validates choices against it). Their look is defined on the
 * client in src/game/assets/characterArt.ts.
 */
export interface CharacterInfo { id: string; name: string; color: number; }

export const CHARACTERS: readonly CharacterInfo[] = [
    { id: 'red', name: 'Red', color: 0xd82800 },
    { id: 'green', name: 'Green', color: 0x00a800 },
    { id: 'blue', name: 'Blue', color: 0x2060f0 },
    { id: 'yellow', name: 'Yellow', color: 0xe8a800 },
];

export function characterById(id: string): CharacterInfo {
    return CHARACTERS.find(c => c.id === id) ?? CHARACTERS[0];
}
