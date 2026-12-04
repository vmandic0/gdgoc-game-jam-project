import { CHARACTERS } from '../../shared/characters';
import { load, save } from './storage';

/** The local player's name and favourite character, remembered between visits. */
export interface Profile { name: string; character: string; }

export function getProfile(): Profile {
    return load<Profile>('profile', { name: '', character: CHARACTERS[0].id });
}

export function setProfile(p: Partial<Profile>) {
    save('profile', { ...getProfile(), ...p });
}
