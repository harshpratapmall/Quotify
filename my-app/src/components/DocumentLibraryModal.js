import { useState } from 'react';
import ActionIcon from './ActionIcon';
import IconButton from './IconButton';
import DocumentStatus from './DocumentStatus';
import ModalHeader from './ModalHeader';
import ModalOverlay from './ModalOverlay';
import SaveStatus from './SaveStatus';
import StatusBadge from './StatusBadge';
import WorkspaceControls from './WorkspaceControls';
import { APP_ROUTES } from '../config/routes';
import { DOCUMENT_TYPES, documentCopy } from '../config/documents';
import { currency } from '../utils/formatters';
import { parsePayments, getPaymentSummary } from '../utils/payments';

function DocumentLibraryModal({ pathname, documents, openDocument, deleteDocument, startNewDocument, goBack, saveStatus, changeStatus, statusBusy }) {
  const [queries, setQueries] = useState({});
  const [openEntry, setOpenEntry] = useState(null);
  const type = pathname === APP_ROUTES.bills ? DOCUMENT_TYPES.bill : DOCUMENT_TYPES.quotation;
  const query = queries[type] || '';
  if (pathname !== APP_ROUTES.quotations && pathname !== APP_ROUTES.bills) return null;
  const copy = documentCopy(type);
  const entries = (documents[type] || []).filter((entry) => {
    const needle = query.trim().toLowerCase();
    if (!needle) return true;
    return [entry.clientName, entry.projectName, entry.owner, entry.invoiceNumber].filter(Boolean).some((field) => String(field).toLowerCase().includes(needle));
  });
  const toggleEntry = (id) => setOpenEntry((current) => current === id ? null : id);
  return <ModalOverlay onClose={goBack} backdropClass="modal-backdrop library-backdrop" sectionClass={`document-library-modal ${type}`} sectionProps={{ 'aria-labelledby': 'document-library-title' }}>
      <ModalHeader eyebrow="Saved work" title={`${copy.plural} library`} titleId="document-library-title" trailingAction={<WorkspaceControls actions={[
        { type: 'plus', label: `New ${copy.singular.toLowerCase()}`, onClick: () => startNewDocument(type, 'library') },
        { type: 'close', label: `Close ${copy.plural.toLowerCase()} library`, onClick: goBack },
      ]} />} />
      <div className="library-toolbar">
        <label className="library-search"><span className="library-search-icon" aria-hidden="true" /><input type="search" aria-label={`Search ${copy.plural.toLowerCase()} by username, client, or project`} placeholder="Search by username, client, or project" value={query} onChange={(event) => setQueries((current) => ({ ...current, [type]: event.target.value }))} /></label>
        <p>{entries.length ? `${entries.length} saved ${copy.plural.toLowerCase()}` : 'No saved documents match your search.'}</p>
      </div>
      {entries.length === 0 ? <div className="library-empty"><ActionIcon type={type} /><h3>{query ? 'No matches found' : `No ${copy.plural.toLowerCase()} yet`}</h3><p>{query ? 'Try a different username, client, or project.' : `Create your first ${copy.singular.toLowerCase()} to keep it ready for later.`}</p></div> : <div className="saved-quotation-list document-library-list">
        {entries.map((entry) => {
          const isOpen = openEntry === entry.id;
          const partial = (entry.status || 'draft') !== 'cancelled' && entry.paymentStatus === 'partially_paid';
          const summary = partial ? getPaymentSummary(parsePayments(entry.payments), entry.total) : null;
          return <article className={`saved-quotation-card ${isOpen ? 'is-open' : ''}`} key={entry.id}>
            <div className="library-tile" role="button" tabIndex={0} aria-expanded={isOpen} onClick={() => toggleEntry(entry.id)} onKeyDown={(event) => { if (event.key === 'Enter' || event.key === ' ') { event.preventDefault(); toggleEntry(entry.id); } }}>
              <div className="library-document-info"><div className="library-title-row"><strong>{entry.clientName || 'Untitled client'}</strong><span className="library-badges"><StatusBadge status={entry.status || 'draft'} />{(entry.status || 'draft') !== 'cancelled' && <StatusBadge status={entry.paymentStatus || 'unpaid'} />}</span></div><span>{entry.projectName || 'Untitled project'}</span><small className="library-meta">{entry.invoiceNumber && <span className="document-number">{entry.invoiceNumber}</span>}<b>{currency(Number(entry.total || 0))}</b> · {entry.quoteDate || 'No date'}{entry.dueDate ? ` · Due ${entry.dueDate}` : ''}</small>
                {summary && <small className="bill-payment-summary">Received {currency(summary.received)} · Pending {currency(summary.pending)} of {currency(summary.total)}</small>}
              </div>
              <div className="saved-actions">
                <IconButton icon="open" className="color-save" label={`Preview ${copy.singular.toLowerCase()}`} onClick={(event) => { event.stopPropagation(); openDocument(type, entry.id, true); }} />
                <IconButton icon="edit" className="color-link" label={`Edit ${copy.singular.toLowerCase()}`} onClick={(event) => { event.stopPropagation(); openDocument(type, entry.id); }} />
                <IconButton icon="delete" label={`Delete ${copy.singular.toLowerCase()}`} className="danger-icon" onClick={(event) => { event.stopPropagation(); deleteDocument(type, entry.id); }} />
                <IconButton icon="chevron" className={`tile-toggle ${isOpen ? 'is-open' : ''}`} label={isOpen ? `Hide ${copy.singular.toLowerCase()} details` : `Show ${copy.singular.toLowerCase()} details`} onClick={(event) => { event.stopPropagation(); toggleEntry(entry.id); }} />
              </div>
            </div>
            {isOpen && <div className="library-tile-details"><DocumentStatus type={type} document={entry} disabled={statusBusy} onChange={(changes) => changeStatus(type, entry.id, changes)} /></div>}
          </article>;
        })}
      </div>}
      <SaveStatus message={saveStatus} />
    </ModalOverlay>;
}
export default DocumentLibraryModal;
