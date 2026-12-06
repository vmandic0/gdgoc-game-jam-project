/**
 * The few Payten MSU API calls the shop needs (hackathon CIT/MIT guide and <host>/msu/api/v2/doc).
 * Card numbers never pass through here: they're typed on Payten's own page.
 */
import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';
import { CURRENCY } from '../../src/shared/skins';
import { payten } from './config';

type Reply = Record<string, any>;

async function call(action: string, params: Record<string, string>): Promise<Reply> {
    const res = await fetch(payten.apiUrl, {
        method: 'POST',
        body: new URLSearchParams({
            ACTION: action, MERCHANT: payten.merchant, MERCHANTUSER: payten.user, MERCHANTPASSWORD: payten.password, ...params,
        }),
        signal: AbortSignal.timeout(15000),
    });
    const body = await res.json().catch(() => null) as Reply | null;
    if (!body) throw new Error(`Payten ${action}: HTTP ${res.status}, no JSON`);
    return body;
}

const approved = (r: Reply) => r.responseCode === '00';
const why = (r: Reply) => `${r.responseCode} ${r.responseMsg}${r.errorCode ? ` ${r.errorCode}` : ''}${r.errorMsg ? ` ${r.errorMsg}` : ''}`;

/** At most 20 characters: some banks behind the gateway take no more. */
export const newOrderId = () => `${payten.orderPrefix.slice(0, 6)}-${Date.now().toString(36)}-${randomBytes(2).toString('hex')}`;

export interface Order { id: string; amount: number; customer: string; name: string; }

const orderParams = (o: Order) => ({
    MERCHANTPAYMENTID: o.id, AMOUNT: o.amount.toFixed(2), CURRENCY, CUSTOMER: o.customer,
    // The gateway wants contact details; the game has none, so these are placeholders.
    CUSTOMERNAME: o.name, CUSTOMEREMAIL: `${o.name.toLowerCase()}@players.voiddash.example`, CUSTOMERPHONE: '0600000000',
});

/** A session for Payten's hosted payment page. Returns the token and the page to send the player to. */
export async function startPayment(o: Order, returnUrl: string, saveCard: boolean) {
    const r = await call('SESSIONTOKEN', {
        SESSIONTYPE: 'PAYMENTSESSION', SESSIONEXPIRY: '1h', RETURNURL: returnUrl, LANGUAGE: 'en', ...orderParams(o),
        // Halk bank parameters go on every payment. Saving the card also makes this the first,
        // customer-initiated transaction (CIT) of the stored card.
        EXTRA: encodeURI(JSON.stringify({
            ...(payten.halk && { 'HALK_SRB.COFINDICATOR': 'C103', 'HALK_SRB.COFSTARTER': 'Y' }), SALE: 'YES',
            ...(saveCard && { saveCard: 'YES', RecurringType: 'Subscription', Recurring: 'C' }),
        })),
    });
    if (!approved(r) || !r.sessionToken) throw new Error(`Payten SESSIONTOKEN: ${why(r)}`);
    return { sessionToken: String(r.sessionToken), page: payten.paymentPage + r.sessionToken };
}

/** One-click: the player confirmed in the game, pay with the card saved at Payten (CIT). */
export async function payWithSavedCard(o: Order, cardToken: string) {
    const r = await call('SALE', { ...orderParams(o), CARDTOKEN: cardToken });
    if (!approved(r)) console.warn('Payten SALE:', why(r));
    return approved(r);
}

/** Is the result posted back to us really from Payten? null = no secret key to check it with. */
export function signatureOk(post: URLSearchParams): boolean | null {
    if (!payten.secretKey) return null;
    const parts = ['merchantPaymentId', 'customerId', 'sessionToken', 'responseCode', 'random'].map(k => post.get(k) ?? '');
    const ours = createHash('sha512').update([...parts, payten.secretKey].join('|')).digest();
    const theirs = Buffer.from(post.get('sdSha512') ?? post.get('SD_SHA512') ?? '', 'hex');
    return theirs.length === ours.length && timingSafeEqual(ours, theirs);
}

/** Asks Payten directly whether this order has an approved sale for exactly this amount. */
export async function isPaid(orderId: string, amount: number) {
    const r = await call('QUERYTRANSACTION', { MERCHANTPAYMENTID: orderId });
    return (r.transactionList ?? []).some((t: Reply) => t.transactionStatus === 'AP' && t.transactionType === 'SALE'
        && Number(t.amount) === amount && (t.currency ?? CURRENCY) === CURRENCY);
}

/** Brand and last digits of a saved card, for the one-click button. */
export async function cardInfo(customer: string, cardToken: string) {
    const r = await call('QUERYCARD', { CUSTOMER: customer });
    const card = (r.cardList ?? []).find((c: Reply) => c.cardToken === cardToken);
    return { brand: String(card?.cardbrand ?? card?.cardBrand ?? 'CARD'), last4: String(card?.panLast4 ?? '????') };
}

/** The id a later merchant-initiated charge (MIT) of the saved card must quote. */
export function traceIdOf(post: URLSearchParams): string | undefined {
    try {
        // Arrives as URL-encoded JSON.
        let raw = post.get('bankResponseExtras') ?? '{}';
        if (!raw.startsWith('{')) raw = decodeURIComponent(raw.replace(/\+/g, ' '));
        const extras = JSON.parse(raw);
        return String(extras.TRACEID ?? extras.COFTRACEID ?? '').trim() || undefined;
    } catch { return undefined; }
}
