/**
 * Playable characters. Gameplay is identical for all of them; this list only says which
 * characters exist (the server validates choices against it). Ids stay red / green / blue /
 * yellow (they name the sprite files); `name` is what players see. Their look is defined on the
 * client in src/game/assets/characterArt.ts.
 */
export interface CharacterInfo { id: string; name: string; color: number; }

export const CHARACTERS: readonly CharacterInfo[] = [
    { id: 'red', name: 'Mario', color: 0xd82800 },
    { id: 'green', name: 'Luigi', color: 0x00a800 },
    { id: 'blue', name: 'Princess Peach', color: 0x2060f0 },
    { id: 'yellow', name: 'Princess Daisy', color: 0xe8a800 },
];

export function characterById(id: string): CharacterInfo {
    return CHARACTERS.find(c => c.id === id) ?? CHARACTERS[0];
}
