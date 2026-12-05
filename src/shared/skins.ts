/**
 * Skins sold in the shop: one per character, only a change of colours. The server takes the
 * price from here, never from the browser.
 */
export interface Skin { id: string; character: string; name: string; /** RSD */ price: number; }

export const SKINS: readonly Skin[] = [
    { id: 'red-shadow', character: 'red', name: 'Shadow', price: 199 },
    { id: 'green-frost', character: 'green', name: 'Frost', price: 249 },
    { id: 'blue-violet', character: 'blue', name: 'Violet', price: 299 },
    { id: 'yellow-emerald', character: 'yellow', name: 'Emerald', price: 349 },
];

export const CURRENCY = 'RSD';

export const skinById = (id: string) => SKINS.find(s => s.id === id);

/** The skin `character` wears out of `worn` skin ids, if any. */
export const skinFor = (character: string, worn: readonly string[]) =>
    SKINS.find(s => s.character === character && worn.includes(s.id))?.id;

/** What the shop API tells the browser about the signed-in player. */
export interface ShopState {
    /** false until the server has Payten test credentials */
    configured: boolean;
    owned: string[];
    /** saved card for one-click buying (the card itself stays at Payten) */
    card: { brand: string; last4: string } | null;
}
