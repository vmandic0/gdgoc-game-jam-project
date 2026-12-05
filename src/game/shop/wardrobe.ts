/**
 * What this browser knows about your skins: a copy of what the server says you own (so the
 * game can draw them without asking) and which ones you're wearing. Online, the server checks
 * ownership itself, so editing this only changes what you see on your own screen.
 */
import { skinFor } from '../../shared/skins';
import { account } from '../leaderboard/api';
import { load, save } from '../storage/storage';

interface Wardrobe { uid: string; owned: string[]; worn: string[]; }

function read(): Wardrobe {
    const w = load<Wardrobe>('wardrobe', { uid: '', owned: [], worn: [] });
    // Another name means another wardrobe.
    return w.uid === (account()?.uid ?? '') ? w : { uid: account()?.uid ?? '', owned: [], worn: [] };
}

export const owned = () => read().owned;
export const worn = () => read().worn.filter(id => read().owned.includes(id));
export const setOwned = (ids: string[]) => save('wardrobe', { ...read(), owned: ids });

export function setWorn(id: string, on: boolean) {
    const w = read();
    save('wardrobe', { ...w, worn: on ? [...new Set([...w.worn, id])] : w.worn.filter(x => x !== id) });
}

/** The skin `character` should be drawn with on this machine, if any. */
export const myLook = (character: string) => skinFor(character, worn());
