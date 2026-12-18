import { apiRequest, request, setTokenProvider } from '../services/apiClient';
import { APP_ROUTES } from '../config/routes';
import { PARTNER_ORIGINS } from '../config/partners';

// Business Desk can be opened from an approved partner website, either inside one
// of its pages or in a new tab. The partner's page hands over a signed pass that
// works once; the server turns it into a session.
//
// Messages: we send "ready", the partner answers with "pass" or "denied".
const READY = 'business-desk:ready';
const PASS = 'business-desk:pass';
const DENIED = 'business-desk:denied';
const SESSION_PATH = '/api/v1/auth/partner/session';
const HEALTH_PATH = '/api/v1/auth/health';
const ANSWER_TIMEOUT = 90 * 1000;
const RENEW_BEFORE = 60 * 1000;

let session = null; // kept in memory only: { token, userId, until }
let renewing = null;
let onLost = () => {};

export const isEmbedded = () => window.parent !== window && !window.location.pathname.startsWith('/share/');
const isPartnerTab = () => window.parent === window && window.location.pathname === APP_ROUTES.partner && Boolean(window.opener);
export const isPartnerPage = () => isEmbedded() || isPartnerTab();
export const onPartnerSessionLost = (callback) => { onLost = callback; };

const askForPass = () => new Promise((resolve, reject) => {
  const host = isEmbedded() ? window.parent : window.opener;
  if (!host) {
    reject(new Error('Open Business Desk again from the website you came from.'));
    return;
  }
  const finish = (action, value) => {
    window.removeEventListener('message', receive);
    window.clearTimeout(timer);
    action(value);
  };
  const receive = (event) => {
    if (event.source !== host || !PARTNER_ORIGINS.includes(event.origin)) return;
    if (event.data?.type === PASS && typeof event.data.pass === 'string') finish(resolve, event.data.pass);
    if (event.data?.type === DENIED) finish(reject, new Error(String(event.data.message || 'You cannot open Business Desk from this account.')));
  };
  const timer = window.setTimeout(() => finish(reject, new Error('The website did not answer. Please try again.')), ANSWER_TIMEOUT);
  window.addEventListener('message', receive);
  // The message carries nothing private, so any website may receive it.
  host.postMessage({ type: READY }, '*');
});

export const openPartnerSession = async () => {
  try {
    // A sleeping server can take longer to wake up than a pass lasts.
    await request(HEALTH_PATH);
    const pass = await askForPass();
    const { response, data } = await apiRequest('POST', SESSION_PATH, { pass, cookie: !isEmbedded() });
    if (response.ok) {
      const changedUser = session && session.userId !== data.user.id;
      session = isEmbedded() ? { token: data.token, userId: data.user.id, until: Date.now() + data.expiresIn * 1000 } : null;
      if (changedUser) window.location.reload();
      return { status: 'signed-in', user: data.user, expiresAt: data.expiresAt };
    }
    if (data?.code === 'not_connected') {
      return { status: 'not-connected', request: data.request, partnerName: data.partnerName, message: data.error };
    }
    return { status: 'error', message: data?.error || 'Unable to open Business Desk. Please try again.' };
  } catch (error) {
    return { status: 'error', message: error instanceof TypeError || error instanceof SyntaxError ? 'Business Desk is unavailable. Please try again shortly.' : error.message };
  }
};

// Every API call passes through here, so a session is renewed just before it ends.
setTokenProvider(async (path) => {
  if (!session || path === SESSION_PATH || path === HEALTH_PATH) return '';
  if (session.until - Date.now() < RENEW_BEFORE) {
    renewing = renewing || openPartnerSession().finally(() => { renewing = null; });
    const result = await renewing;
    if (result.status !== 'signed-in' && session && (result.status === 'not-connected' || session.until < Date.now())) {
      session = null;
      onLost(result);
    }
  }
  return session?.token || '';
});
