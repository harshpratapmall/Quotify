import { APP_ROUTES } from '../config/routes';

// A request to connect a partner account, kept for this tab while the user signs
// in (Google sign-in leaves the page and comes back).
const STORAGE_KEY = 'business-desk-partner-connect';

export const connectUrl = (request) => `${APP_ROUTES.connect}#${request}`;

// Taken out of the address at once, before anything can record the address.
if (window.parent === window && window.location.pathname === APP_ROUTES.connect && window.location.hash.length > 1) {
  try {
    window.sessionStorage.setItem(STORAGE_KEY, window.location.hash.slice(1));
  } catch {
    // Without storage the user is simply asked to start again.
  }
  window.history.replaceState({}, '', APP_ROUTES.connect);
}

export const clearConnectRequest = () => {
  try {
    window.sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // Nothing was stored.
  }
};

// The details are only for display. The server checks the signature on connect.
export const readConnectRequest = () => {
  if (window.parent !== window) return null;
  try {
    const token = window.sessionStorage.getItem(STORAGE_KEY);
    if (!token) return null;
    const bytes = Uint8Array.from(window.atob(token.split('.')[0].replace(/-/g, '+').replace(/_/g, '/')), (letter) => letter.charCodeAt(0));
    const details = JSON.parse(new TextDecoder().decode(bytes));
    if (details.expiresAt * 1000 > Date.now()) return { token, partnerName: String(details.name), label: String(details.label) };
  } catch {
    // Malformed: treated as if there were no request.
  }
  clearConnectRequest();
  return null;
};
