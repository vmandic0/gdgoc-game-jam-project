/** Shop settings, all from the environment (.env locally). Nothing here reaches the browser. */
const env = process.env;

export const payten = {
    apiUrl: env.PAYTEN_API_URL || 'https://entegrasyon.asseco-see.com.tr/msu/api/v2',
    paymentPage: env.PAYTEN_PAYMENT_PAGE || 'https://entegrasyon.asseco-see.com.tr/chipcard/pay3d/',
    merchant: env.PAYTEN_MERCHANT ?? '',
    user: env.PAYTEN_MERCHANT_USER ?? '',
    password: env.PAYTEN_MERCHANT_PASSWORD ?? '',
    /** optional: with it, results posted back are also signature-checked */
    secretKey: env.PAYTEN_SECRET_KEY ?? '',
    /** start of every order id, so teams sharing a test account don't collide */
    /** Halk bank fields on every payment; PAYTEN_HALK=off leaves them out (for testing other cards) */
    halk: (env.PAYTEN_HALK ?? 'on').toLowerCase() !== 'off',
    orderPrefix: env.PAYTEN_ORDER_PREFIX || 'voiddash',
};

export const paytenConfigured = () => !!(payten.merchant && payten.user && payten.password);

export const firebase = {
    apiKey: env.VITE_FIREBASE_API_KEY ?? '',
    projectId: env.VITE_FIREBASE_PROJECT_ID ?? '',
    emulator: env.VITE_FIREBASE_EMULATOR ?? '',
    /** service account JSON, or the path to the downloaded file */
    serviceAccount: env.FIREBASE_SERVICE_ACCOUNT ?? '',
};

/** The address players (and Payten's redirect) reach this server at. */
export const publicUrl = (port: number) =>
    (env.PUBLIC_URL || env.RENDER_EXTERNAL_URL || `http://localhost:${port}`).replace(/\/$/, '');
