import { useEffect, useState } from 'react';
import { fetchPublicShare } from '../services/shares';
import { currency } from '../utils/formatters';
import { parsePayments, getPaymentSummary } from '../utils/payments';

const shareTheme = (documentType) => (documentType === 'bill' ? 'bill' : 'quotation');

function ShareState({ title, children }) {
  return (
    <main className="public-share-page">
      <section className="public-share-card public-share-state">
        <p className="eyebrow">Shared document</p>
        <h1>{title}</h1>
        <p>{children}</p>
      </section>
    </main>
  );
}

function PublicShare({ token }) {
  const [share, setShare] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    fetchPublicShare(token).then(({ response, data }) => {
      if (!response.ok) {
        setError(data?.error || 'This shared document is unavailable.');
        return;
      }
      setShare(data);
    }).catch(() => setError('This shared document is unavailable.'));
  }, [token]);

  if (error) return <ShareState title="Link unavailable">{error}</ShareState>;
  if (!share) return <ShareState title="Loading document...">Please wait while we prepare the document.</ShareState>;

  let payload = share.payload;
  if (typeof payload === 'string') {
    try { payload = JSON.parse(payload); } catch { payload = {}; }
  }
  const items = (payload?.items || []).filter((item) => item.description || item.rate);
  const theme = shareTheme(share.documentType);
  const businessName = share.business?.businessName || share.username || 'Quotation';
  const showPayments = share.status !== 'cancelled' && share.paymentStatus === 'partially_paid';
  const payments = showPayments ? getPaymentSummary(parsePayments(share.payments), share.total) : null;

  return (
    <main className={`public-share-page ${theme}`}>
      <section className="public-share-card">
        <header className="public-share-header">
          <div>
            {share.business?.logoUrl ? <img src={share.business.logoUrl} alt="" /> : <span className="public-share-monogram" aria-hidden="true">{businessName.slice(0, 2).toUpperCase()}</span>}
            <div><p className="eyebrow">{theme === 'bill' ? 'Bill / Invoice' : 'Quotation'}</p><h1>{businessName}</h1></div>
          </div>
          <span className="public-share-date">{share.date}</span>
        </header>
        <div className="public-share-client">
          <div><small>Prepared for</small><strong>{share.clientName}</strong><span>{share.email || share.phone}</span></div>
          <div><small>Project</small><strong>{share.projectName}</strong><span>{share.siteLocation}</span></div>
        </div>
        <p className="public-share-scope">{share.scopeOfWork || 'Project details and pricing are listed below.'}</p>
        <div className="public-share-items">
          <div className="public-share-item public-share-item-heading"><span>Description</span><span>Qty x Rate</span><span>Amount</span></div>
          {items.map((item, index) => <div className="public-share-item" key={`${item.description}-${index}`}><span>{item.description || 'Item'}</span><span>{item.quantity || 0} x {currency(Number(item.rate) || 0)}</span><strong>{currency((Number(item.quantity) || 0) * (Number(item.rate) || 0))}</strong></div>)}
        </div>
        <div className="public-share-total">
          <span>Subtotal <strong>{currency(share.subtotal)}</strong></span>
          {share.includeGst && <span>GST ({share.gstRate}%) <strong>{currency(share.tax)}</strong></span>}
          <span className="grand-total">Total <strong>{currency(share.total)}</strong></span>
          {payments && <span className="public-share-received">Received <strong>{currency(payments.received)}</strong></span>}
          {payments && <span className="public-share-pending">Pending <strong>{currency(payments.pending)}</strong></span>}
        </div>
        {share.business?.terms && <p className="public-share-footer">{share.business.terms}</p>}
      </section>
    </main>
  );
}

export default PublicShare;
