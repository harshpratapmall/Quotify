const answer = (status, body) => ({ ok: status === 200, status, text: async () => JSON.stringify(body) });
const signedIn = (token, expiresIn, id = 'usr_1') => answer(200, { user: { id }, token, expiresAt: 1, expiresIn });
const ORIGIN = 'http://localhost:5173';

let host;
let replies;
let passes;

const otherWindow = () => document.body.appendChild(document.createElement('iframe')).contentWindow;

// Loads a fresh copy of the modules, as if inside a partner's page.
const load = () => {
  let modules;
  jest.isolateModules(() => {
    modules = { ...require('./partnerSession'), ...require('../services/apiClient') };
  });
  return modules;
};
const say = (data, { origin = ORIGIN, source = host } = {}) => window.dispatchEvent(new MessageEvent('message', { data, origin, source }));

beforeEach(() => {
  passes = 0;
  host = otherWindow();
  host.postMessage = () => { passes += 1; say({ type: 'business-desk:pass', pass: `pass-${passes}` }); };
  jest.spyOn(window, 'parent', 'get').mockReturnValue(host);
  replies = [];
  global.fetch = jest.fn(async (url) => {
    if (String(url).endsWith('/auth/health')) return answer(200, {});
    if (String(url).endsWith('/auth/partner/session')) return replies.shift();
    return answer(200, {});
  });
});
afterEach(() => jest.restoreAllMocks());

const sent = (path) => global.fetch.mock.calls.filter(([url]) => String(url).endsWith(path)).map(([, options]) => options);

test('exchanges a pass and adds the token to later calls', async () => {
  const { openPartnerSession, request } = load();
  replies = [signedIn('token-1', 900)];
  expect((await openPartnerSession()).status).toBe('signed-in');
  expect(JSON.parse(sent('/auth/partner/session')[0].body)).toEqual({ pass: 'pass-1', cookie: false });
  await request('/api/v1/bills');
  expect(sent('/bills')[0].headers.Authorization).toBe('Bearer token-1');
});

test('renews once, just before the session ends', async () => {
  const { openPartnerSession, request } = load();
  replies = [signedIn('token-1', 30), signedIn('token-2', 900)];
  await openPartnerSession();
  await Promise.all([request('/api/v1/bills'), request('/api/v1/clients')]);
  expect(passes).toBe(2);
  expect(sent('/bills')[0].headers.Authorization).toBe('Bearer token-2');
});

test('closes the workspace when the account is no longer connected', async () => {
  const { openPartnerSession, onPartnerSessionLost, request } = load();
  const lost = jest.fn();
  onPartnerSessionLost(lost);
  replies = [signedIn('token-1', 30), answer(409, { code: 'not_connected', request: 'r', partnerName: 'Print Studio' })];
  await openPartnerSession();
  await request('/api/v1/bills');
  expect(lost).toHaveBeenCalledWith(expect.objectContaining({ status: 'not-connected' }));
  expect(sent('/bills')[0].headers.Authorization).toBeUndefined();
});

test('ignores passes from any other website or window', async () => {
  const { openPartnerSession } = load();
  host.postMessage = () => {
    say({ type: 'business-desk:pass', pass: 'bad-origin' }, { origin: 'https://evil.example' });
    say({ type: 'business-desk:pass', pass: 'bad-window' }, { source: otherWindow() });
    say({ type: 'business-desk:denied', message: 'Owner only.' });
  };
  expect(await openPartnerSession()).toEqual({ status: 'error', message: 'Owner only.' });
  expect(sent('/auth/partner/session')).toHaveLength(0);
});
