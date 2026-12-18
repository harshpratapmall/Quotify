import { useEffect, useState } from 'react';
import businessDeskLogo from '../assets/business-desk-logo.png';
import { APP_ROUTES } from '../config/routes';
import { connectUrl } from '../utils/partnerConnect';
import { isEmbedded } from '../utils/partnerSession';

// Shown while Business Desk is being opened from a partner website.
function PartnerScreen({ state, retry }) {
  const [isConnecting, setIsConnecting] = useState(false);
  const notConnected = state.status === 'not-connected';

  // The account is connected in another tab, so look again on coming back.
  useEffect(() => {
    if (!isConnecting) return undefined;
    const check = () => { if (document.visibilityState === 'visible') retry(); };
    document.addEventListener('visibilitychange', check);
    return () => document.removeEventListener('visibilitychange', check);
  }, [isConnecting, retry]);

  const connect = () => {
    setIsConnecting(true);
    window.open(connectUrl(state.request), '_blank');
  };

  return (
    <main className="partner-page">
      <section className="partner-card">
        <img src={businessDeskLogo} alt="Business Desk" />
        {state.status === 'opening' && <p role="status">Opening Business Desk…</p>}
        {notConnected && (
          <>
            <h1>Connect your Business Desk account</h1>
            <p>{state.message}</p>
            <p>You do this once. After that, Business Desk opens here without another login.</p>
            <button type="button" className="primary-action" onClick={connect}>Connect account</button>
            {isConnecting && <button type="button" className="secondary-action" onClick={retry}>I have connected it</button>}
          </>
        )}
        {state.status === 'error' && (
          <>
            <h1>Business Desk did not open</h1>
            <p role="alert">{state.message}</p>
            <button type="button" className="primary-action" onClick={retry}>Try again</button>
            {!isEmbedded() && <a href={APP_ROUTES.login}>Sign in with your password instead</a>}
          </>
        )}
      </section>
    </main>
  );
}

export default PartnerScreen;
