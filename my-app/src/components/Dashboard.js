import { useMemo } from 'react';
import ActionIcon from './ActionIcon';
import StatusBadge from './StatusBadge';
import { APP_ROUTES } from '../config/routes';
import { DOCUMENT_TYPES, documentCopy } from '../config/documents';
import { getTodayDate } from '../config/quotation';
import { currency } from '../utils/formatters';
import { getPaymentSummary, parsePayments } from '../utils/payments';
import { ageReceivables, billsNeedingAttention, quotesNeedingFollowUp } from '../utils/receivables';
import { buildPaymentReminderUrl, buildQuoteFollowUpUrl } from '../utils/whatsapp';

const dueLabel = (daysToDue, overdue) => {
  if (overdue) {
    if (daysToDue === null) return 'Overdue';
    const late = Math.abs(daysToDue);
    return `${late} ${late === 1 ? 'day' : 'days'} overdue`;
  }
  if (daysToDue === 0) return 'Due today';
  return `Due in ${daysToDue} ${daysToDue === 1 ? 'day' : 'days'}`;
};

const openPipelineStatuses = ['sent', 'viewed', 'accepted'];

const receivedFor = (document) => {
  const { received } = getPaymentSummary(parsePayments(document.payments), document.total);
  if (document.paymentStatus === 'paid' && received === 0) return Number(document.total) || 0;
  return received;
};

// Figures shown on the overview. Exported for unit tests.
export const summarizeDocuments = ({ quotation = [], bill = [] } = {}, today = getTodayDate()) => {
  const pipeline = quotation.filter((entry) => openPipelineStatuses.includes(entry.status));
  const liveBills = bill.filter((entry) => entry.status !== 'cancelled');
  const issuedBills = liveBills.filter((entry) => entry.status !== 'draft');
  const outstanding = issuedBills.reduce((sum, entry) => sum + (entry.paymentStatus === 'paid' ? 0 : Math.max(0, (Number(entry.total) || 0) - receivedFor(entry))), 0);
  return {
    pipelineValue: pipeline.reduce((sum, entry) => sum + (Number(entry.total) || 0), 0),
    pipelineCount: pipeline.length,
    acceptedCount: quotation.filter((entry) => entry.status === 'accepted').length,
    outstanding,
    unpaidBills: issuedBills.filter((entry) => entry.paymentStatus !== 'paid').length,
    collected: liveBills.reduce((sum, entry) => sum + receivedFor(entry), 0),
    overdueCount: billsNeedingAttention(bill, today).filter((entry) => entry.overdue).length,
  };
};

const greeting = () => {
  const hour = Number(new Intl.DateTimeFormat('en-GB', { hour: 'numeric', hour12: false, timeZone: 'Asia/Kolkata' }).format(new Date()));
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
};

function Dashboard({ profile, user, navigate, startNewDocument, savedDocuments, openDocument }) {
  const stats = useMemo(() => summarizeDocuments(savedDocuments), [savedDocuments]);
  const recent = useMemo(() => [
    ...(savedDocuments.quotation || []).map((entry) => ({ ...entry, type: DOCUMENT_TYPES.quotation })),
    ...(savedDocuments.bill || []).map((entry) => ({ ...entry, type: DOCUMENT_TYPES.bill })),
  ].sort((a, b) => String(b.updatedAt || b.quoteDate || '').localeCompare(String(a.updatedAt || a.quoteDate || ''))).slice(0, 6), [savedDocuments]);
  const firstName = (user?.displayName || user?.username || '').split(' ')[0];
  const attention = useMemo(() => billsNeedingAttention(savedDocuments.bill || []), [savedDocuments]);
  const followUps = useMemo(() => quotesNeedingFollowUp(savedDocuments.quotation || []), [savedDocuments]);
  const ageing = useMemo(() => ageReceivables(savedDocuments.bill || []), [savedDocuments]);
  const attentionCount = attention.length + followUps.length;

  return (
    <div className="dashboard-home">
      <section className="page-header dashboard-welcome">
        <div>
          <p className="eyebrow">{profile?.businessName || 'Business workspace'}</p>
          <h1>{greeting()}{firstName ? `, ${firstName}` : ''}</h1>
          <p className="page-subtitle">Here&apos;s where your quotations, bills, and payments stand today.</p>
        </div>
        <div className="page-header-actions">
          <button type="button" className="primary-action" onClick={() => startNewDocument(DOCUMENT_TYPES.quotation, 'hero')}><ActionIcon type="quotation" /> New quotation</button>
          <button type="button" className="bill-primary-action" onClick={() => startNewDocument(DOCUMENT_TYPES.bill, 'hero')}><ActionIcon type="bill" /> New bill</button>
        </div>
      </section>

      <section className="stat-grid" aria-label="Business summary">
        <article className="stat-tile tone-quotation">
          <span className="stat-icon"><ActionIcon type="trend" /></span>
          <p>Open pipeline</p>
          <strong>{currency(stats.pipelineValue)}</strong>
          <small>{stats.pipelineCount} active {stats.pipelineCount === 1 ? 'quotation' : 'quotations'} · {stats.acceptedCount} accepted</small>
        </article>
        <article className="stat-tile tone-bill">
          <span className="stat-icon"><ActionIcon type="wallet" /></span>
          <p>Outstanding on bills</p>
          <strong>{currency(stats.outstanding)}</strong>
          <small>{stats.unpaidBills} {stats.unpaidBills === 1 ? 'bill' : 'bills'} awaiting payment</small>
        </article>
        <article className="stat-tile tone-success">
          <span className="stat-icon"><ActionIcon type="save" /></span>
          <p>Collected</p>
          <strong>{currency(stats.collected)}</strong>
          <small>Recorded against bills</small>
        </article>
        <article className={`stat-tile ${stats.overdueCount ? 'tone-danger' : 'tone-neutral'}`}>
          <span className="stat-icon"><ActionIcon type="clock" /></span>
          <p>Overdue</p>
          <strong>{stats.overdueCount}</strong>
          <small>{stats.overdueCount ? 'Follow up with these clients' : 'Nothing overdue'}</small>
        </article>
      </section>

      <div className="dashboard-columns">
        <section className="panel attention-panel" aria-labelledby="attention-title">
          <div className="panel-heading">
            <div><p className="eyebrow">Follow up</p><h2 id="attention-title">Needs attention</h2></div>
            {attentionCount > 0 && <span className="panel-count">{attentionCount}</span>}
          </div>
          {attentionCount === 0 ? (
            <div className="empty-state compact"><ActionIcon type="save" /><h3>All caught up</h3><p>No overdue bills or quotations waiting on a reply.</p></div>
          ) : (
            <ul className="attention-list">
              {attention.map(({ bill, balance, daysToDue, overdue }) => {
                const reminderUrl = buildPaymentReminderUrl({ phone: bill.phone, clientName: bill.clientName, businessName: profile?.businessName, invoiceNumber: bill.invoiceNumber, balance, dueDate: bill.dueDate, upiId: profile?.upiId });
                return (
                  <li key={`bill-${bill.id}`} className={`attention-item ${overdue ? 'is-overdue' : 'is-due-soon'}`}>
                    <button type="button" className="attention-main" onClick={() => openDocument(DOCUMENT_TYPES.bill, bill.id, true)} aria-label={`Preview bill for ${bill.clientName || 'client'}`}>
                      <span className="recent-icon"><ActionIcon type="bill" /></span>
                      <span className="recent-text"><strong>{bill.clientName || 'Untitled client'}</strong><small>{[bill.invoiceNumber, bill.projectName].filter(Boolean).join(' · ') || 'Bill'}</small></span>
                      <span className="recent-meta"><strong>{currency(balance)}</strong><span className={`status-badge ${overdue ? 'status-overdue' : 'status-unpaid'}`}>{dueLabel(daysToDue, overdue)}</span></span>
                    </button>
                    {reminderUrl ? <a className="attention-action" href={reminderUrl} target="_blank" rel="noopener noreferrer" aria-label={`Send WhatsApp reminder to ${bill.clientName || 'client'}`} title="WhatsApp reminder"><ActionIcon type="message" /></a> : <span className="attention-action is-disabled" title="Add a phone number to send reminders"><ActionIcon type="message" /></span>}
                  </li>
                );
              })}
              {followUps.map(({ quote, waitingDays }) => {
                const followUpUrl = buildQuoteFollowUpUrl({ phone: quote.phone, clientName: quote.clientName, businessName: profile?.businessName, projectName: quote.projectName });
                return (
                  <li key={`quote-${quote.id}`} className="attention-item is-follow-up">
                    <button type="button" className="attention-main" onClick={() => openDocument(DOCUMENT_TYPES.quotation, quote.id, true)} aria-label={`Preview quotation for ${quote.clientName || 'client'}`}>
                      <span className="recent-icon"><ActionIcon type="quotation" /></span>
                      <span className="recent-text"><strong>{quote.clientName || 'Untitled client'}</strong><small>{quote.projectName || 'Quotation'}</small></span>
                      <span className="recent-meta"><strong>{currency(quote.total)}</strong><span className={`status-badge status-${quote.status}`}>{`${quote.status === 'viewed' ? 'Viewed' : 'Sent'} ${waitingDays}d ago`}</span></span>
                    </button>
                    {followUpUrl ? <a className="attention-action" href={followUpUrl} target="_blank" rel="noopener noreferrer" aria-label={`Send WhatsApp follow-up to ${quote.clientName || 'client'}`} title="WhatsApp follow-up"><ActionIcon type="message" /></a> : <span className="attention-action is-disabled" title="Add a phone number to follow up"><ActionIcon type="message" /></span>}
                  </li>
                );
              })}
            </ul>
          )}
        </section>

        <section className="panel ageing-panel" aria-labelledby="ageing-title">
          <div className="panel-heading">
            <div><p className="eyebrow">Receivables</p><h2 id="ageing-title">Outstanding by age</h2></div>
          </div>
          <p className="ageing-total"><strong>{currency(ageing.total)}</strong><span>to collect on issued bills</span></p>
          <ul className="ageing-list">
            {ageing.buckets.map((bucket) => (
              <li key={bucket.key} className={`ageing-row ageing-${bucket.key}`}>
                <span className="ageing-label">{bucket.label}<small>{bucket.count} {bucket.count === 1 ? 'bill' : 'bills'}</small></span>
                <span className="ageing-bar" aria-hidden="true"><span style={{ width: `${ageing.total ? Math.max(bucket.amount ? 3 : 0, (bucket.amount / ageing.total) * 100) : 0}%` }} /></span>
                <strong>{currency(bucket.amount)}</strong>
              </li>
            ))}
          </ul>
        </section>
      </div>

      <div className="dashboard-columns">
        <section className="panel recent-panel">
          <div className="panel-heading">
            <div><p className="eyebrow">Activity</p><h2>Recent documents</h2></div>
          </div>
          {recent.length === 0 ? (
            <div className="empty-state"><ActionIcon type="quotation" /><h3>No documents yet</h3><p>Create your first quotation to see it here.</p></div>
          ) : (
            <ul className="recent-list">
              {recent.map((entry) => (
                <li key={`${entry.type}-${entry.id}`}>
                  <button type="button" className={`recent-item ${entry.type}`} onClick={() => openDocument(entry.type, entry.id, true)} aria-label={`Preview ${documentCopy(entry.type).singular.toLowerCase()} for ${entry.clientName || 'client'}`}>
                    <span className="recent-icon"><ActionIcon type={entry.type} /></span>
                    <span className="recent-text"><strong>{entry.clientName || 'Untitled client'}</strong><small>{entry.projectName || 'Untitled project'} · {entry.quoteDate || 'No date'}</small></span>
                    <span className="recent-meta"><strong>{currency(entry.total)}</strong><StatusBadge status={entry.status || 'draft'} /></span>
                  </button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <section className="library-shortcuts" aria-label="Document libraries">
          {[DOCUMENT_TYPES.quotation, DOCUMENT_TYPES.bill].map((type) => {
            const copy = documentCopy(type);
            const documents = savedDocuments[type] || [];
            return (
              <button type="button" className={`document-summary-card ${type}`} key={type} onClick={() => navigate(type === DOCUMENT_TYPES.bill ? APP_ROUTES.bills : APP_ROUTES.quotations)}>
                <span className="summary-card-icon"><ActionIcon type={type} /></span>
                <span className="summary-card-text"><strong>{documents.length}</strong><span>{copy.plural}</span></span>
                <span className="summary-card-link">Open library <ActionIcon type="arrow" /></span>
              </button>
            );
          })}
          <button type="button" className="document-summary-card clients" onClick={() => navigate(APP_ROUTES.clients)}>
            <span className="summary-card-icon"><ActionIcon type="clients" /></span>
            <span className="summary-card-text"><strong>Clients</strong><span>Contacts &amp; history</span></span>
            <span className="summary-card-link">Open <ActionIcon type="arrow" /></span>
          </button>
          <button type="button" className="document-summary-card team" onClick={() => navigate(APP_ROUTES.employees)}>
            <span className="summary-card-icon"><ActionIcon type="team" /></span>
            <span className="summary-card-text"><strong>Team</strong><span>Payroll &amp; attendance</span></span>
            <span className="summary-card-link">Open <ActionIcon type="arrow" /></span>
          </button>
        </section>
      </div>
    </div>
  );
}

export default Dashboard;
