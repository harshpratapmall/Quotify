// Websites that may show Business Desk inside their own pages and sign their
// users in. Keep in step with blackbox-api/apps/quotify/internal/config/partners.go and the
// frame-ancestors rule in vercel.json.
const productionOrigins = ['https://printing-platform.vercel.app'];
const localOrigins = ['http://localhost:5173'];

const isLocalHost = ['localhost', '127.0.0.1'].includes(window.location.hostname);

export const PARTNER_ORIGINS = isLocalHost ? localOrigins : productionOrigins;
