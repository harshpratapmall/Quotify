import { useState } from 'react';
import businessDeskLogo from '../assets/business-desk-logo.png';
import { connectPartner } from '../services/partners';

// Asks the signed-in user to connect a partner account to this one.
function PartnerConnect({ request, user, onDone, onSignInAgain }) {
  const [isBusy, setIsBusy] = useState(false);
  const [isConnected, setIsConnected] = useState(false);
  const [error, setError] = useState('');
  const isAdmin = user?.role?.toLowerCase() === 'admin';

  const connect = async () => {
    setIsBusy(true);
    setError('');
    try {
      const { response, data } = await connectPartner(request.token);
      if (response.status === 401) {
        await onSignInAgain();
        return;
      }
      if (response.ok) setIsConnected(true);
      else setError(data?.error || 'Unable to connect the account. Please try again.');
    } catch {
      setError('Unable to connect the account. Please try again.');
    }
    setIsBusy(false);
  };

  return (
    <main className="partner-page">
      <section className="partner-card">
        <img src={businessDeskLogo} alt="Business Desk" />
        {isConnected ? (
          <>
            <h1>{request.partnerName} is connected</h1>
            <p role="status">You can close this tab and go back to {request.partnerName}.</p>
            <button type="button" className="primary-action" onClick={() => window.close()}>Close this tab</button>
            <button type="button" className="secondary-action" onClick={onDone}>Stay in Business Desk</button>
          </>
        ) : (
          <>
            <h1>Connect {request.partnerName}?</h1>
            <dl>
              <div><dt>{request.partnerName} account</dt><dd>{request.label}</dd></div>
              <div><dt>Business Desk account</dt><dd>{user?.displayName || user?.username}{user?.displayName && user.displayName !== user.username ? ` (${user.username})` : ''}</dd></div>
            </dl>
            <p>{isAdmin
              ? 'This is an administrator account, which only manages users. Sign in with the account that holds your quotations and bills.'
              : `Anyone signed in to that ${request.partnerName} account will be able to open this Business Desk account without its password. Connect only an account that is yours. You can disconnect it on the Business profile page.`}</p>
            {error && <p className="login-error" role="alert">{error}</p>}
            {!isAdmin && <button type="button" className="primary-action" onClick={connect} disabled={isBusy}>{isBusy ? 'Connecting...' : 'Connect'}</button>}
            <button type="button" className="secondary-action" onClick={onSignInAgain} disabled={isBusy}>Use another account</button>
            <button type="button" className="secondary-action" onClick={onDone} disabled={isBusy}>Not now</button>
          </>
        )}
      </section>
    </main>
  );
}

export default PartnerConnect;
