import { GameObjects, Scene } from 'phaser';
import { CHARACTERS, characterById } from '../../shared/characters';
import { MENU_W } from '../../shared/constants';
import { CURRENCY, ShopState, SKINS } from '../../shared/skins';
import { characterAnim, characterTexture } from '../assets/characterArt';
import { sfx } from '../audio';
import { account, leaderboardEnabled } from '../leaderboard/api';
import { buy, buyWithSavedCard, forgetCard, openPaymentTab, shopState } from '../shop/api';
import { owned, setWorn, worn } from '../shop/wardrobe';
import { backdrop, label } from '../ui/backdrop';
import { confirmDialog } from '../ui/dialog';
import { MenuList } from '../ui/MenuList';
import { hex } from '../view/RunnerView';

const RESULTS: Record<string, [string, string]> = {
    ok: ['PAYMENT SUCCESSFUL! SKIN UNLOCKED.', '#80ff80'],
    failed: ['PAYMENT DECLINED. NOTHING WAS UNLOCKED.', '#ff8080'],
    pending: ['PAYMENT NOT CONFIRMED YET. REOPEN THE SHOP IN A MOMENT.', '#fce060'],
};

/** Buy skins (paid on Payten's page, or one click with a saved card) and choose which to wear. */
export class Shop extends Scene {
    constructor() { super('Shop'); }

    create(data: { result?: string }) {
        const cx = MENU_W / 2;
        backdrop(this, 'SHOP');
        const back = () => this.scene.start('MainMenu');
        let state: ShopState | null = null;
        let selected = 0, saveCard = false, busy = false, asking = false, closed = false;
        this.events.once('shutdown', () => { closed = true; });

        const note = label(this, cx, 692, '', 12);
        const say = (text: string, color = '#fcfcfc') => note.setText(text).setColor(color);

        const cards = SKINS.map((skin, i) => {
            const x = cx + (i - (SKINS.length - 1) / 2) * 250;
            const box = this.add.rectangle(x, 255, 210, 200, 0x000000, 0.35).setInteractive({ useHandCursor: true });
            const sprite: GameObjects.Sprite = this.add.sprite(x, 285, characterTexture(skin.id)).setScale(1.9).setOrigin(0.5, 1);
            label(this, x, 308, `${skin.name.toUpperCase()}\n${characterById(skin.character).name.toUpperCase()}`, 12, hex(CHARACTERS.find(c => c.id === skin.character)!.color));
            const tag = label(this, x, 340, '', 12);
            box.on('pointerdown', () => { selected = i; refresh(); });
            return { skin, box, sprite, tag };
        });

        const skin = () => SKINS[selected];
        const has = () => owned().includes(skin().id);
        const wearing = () => worn().includes(skin().id);
        const price = () => `${skin().price} ${CURRENCY}`;
        const ready = () => !!state && !busy && !asking;

        const load = async () => {
            try { state = await shopState(); }
            catch (e) { if (!closed) say((e as Error).message, '#ff8080'); return; }
            if (closed) return;
            if (!state.configured) say('PAYMENTS ARE NOT SET UP ON THE SERVER', '#ff8080');
            refresh();
        };

        /** Runs a server request with the buttons off, then reloads what you own. */
        const request = async (waiting: string, work: () => Promise<[string, string] | void>) => {
            busy = true; say(waiting); refresh();
            let message: [string, string] | void;
            try { message = await work(); }
            catch (e) { message = [(e as Error).message, '#ff8080']; }
            if (closed) return;
            await load();
            if (closed) return;
            busy = false;
            if (message) say(...message);
            menu.select(1); // the button just used may be off now
            refresh();
        };

        const ask = (question: string, onYes: () => void) => {
            asking = true;
            confirmDialog(this, question, () => { asking = false; onYes(); }, () => { asking = false; });
        };

        const main = () => {
            if (has()) { setWorn(skin().id, !wearing()); sfx(this, 'color_change'); refresh(); return; }
            const tab = openPaymentTab();
            const id = skin().id, before = owned().length;
            void request('OPENING PAYTEN...', async () => {
                if (await buy(id, saveCard, tab)) { void waitForPayment(before); return ['PAY IN THE NEW TAB, THEN COME BACK HERE', '#fce060']; }
            });
        };

        /** The payment page is in another tab: check now and then whether the skin arrived. */
        const waitForPayment = async (before: number) => {
            for (let i = 0; i < 60 && !closed; i++) {
                await new Promise(r => setTimeout(r, 4000));
                if (closed) return;
                if (busy || asking) continue;
                try { state = await shopState(); } catch { continue; }
                if (owned().length > before) { sfx(this, 'payment'); say(...RESULTS.ok); refresh(); return; }
            }
        };

        const oneClick = () => ask(`PAY ${price()} WITH ${state!.card!.brand} **** ${state!.card!.last4}?`, () => {
            const id = skin().id;
            void request('PAYING...', async () => {
                const { ok } = await buyWithSavedCard(id);
                if (ok) sfx(this, 'payment');
                return RESULTS[ok ? 'ok' : 'failed'];
            });
        });

        const menu = new MenuList(this, [
            {
                kind: 'choice', label: 'SKIN', value: () => `${skin().name.toUpperCase()} ${has() ? '(YOURS)' : price()}`,
                change: d => { selected = (selected + d + SKINS.length) % SKINS.length; refresh(); },
            },
            {
                kind: 'button', label: () => (has() ? (wearing() ? 'TAKE OFF' : 'WEAR') : 'BUY'),
                enabled: () => has() || (ready() && state!.configured), action: main,
            },
            {
                kind: 'button', label: () => (state?.card ? `ONE-CLICK: **** ${state.card.last4}` : 'ONE-CLICK: NO SAVED CARD'),
                enabled: () => ready() && state!.configured && !!state!.card && !has(), action: oneClick,
            },
            {
                kind: 'choice', label: 'SAVE MY CARD', value: () => (saveCard ? 'YES' : 'NO'),
                hint: () => 'Payten keeps the card, not the game. It lets you buy the next skin with one click.',
                change: () => { saveCard = !saveCard; refresh(); },
            },
            {
                kind: 'button', label: 'FORGET SAVED CARD', enabled: () => ready() && !!state!.card,
                action: () => ask('FORGET YOUR SAVED CARD?', () => void request('...', async () => { await forgetCard(); })),
            },
            { kind: 'button', label: 'BACK', action: back },
        ], { x: cx, y: 400, spacing: 46, size: 20, onBack: back });

        const refresh = () => {
            cards.forEach((c, i) => {
                c.box.setStrokeStyle(i === selected ? 6 : 2, i === selected ? 0xfce060 : 0xfcfcfc);
                c.sprite.play(characterAnim(c.skin.id, i === selected ? 'run' : 'idle'), true);
                const mine = owned().includes(c.skin.id);
                c.tag.setText(mine ? (worn().includes(c.skin.id) ? 'WEARING' : 'YOURS') : `${c.skin.price} ${CURRENCY}`)
                    .setColor(mine ? '#80ff80' : '#fce060');
            });
            menu.refresh();
        };
        refresh();
        menu.select(1);

        if (!leaderboardEnabled || !account()) { say('SAVE A NAME AND PIN IN OPTIONS TO BUY SKINS', '#fce060'); return; }
        const result = data?.result ? RESULTS[data.result] : undefined;
        say(result ? result[0] : 'LOADING...', result?.[1]);
        if (data?.result === 'ok') sfx(this, 'payment');
        void load().then(() => { if (!closed && !result && state?.configured) say('TEST MODE: NO REAL MONEY'); });
    }
}
