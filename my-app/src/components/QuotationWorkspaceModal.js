import { APP_ROUTES } from '../config/routes';
import ActionIcon from './ActionIcon';
import ClientSelector from './ClientSelector';
import ModalOverlay from './ModalOverlay';
import SaveStatus from './SaveStatus';
import { currency } from '../utils/formatters';
import { isValidationMessage } from '../utils/quotation';
import WorkspaceControls from './WorkspaceControls';
import { ANALYTICS_EVENTS, trackAction } from '../utils/analytics';
import { DOCUMENT_TYPES, documentCopy } from '../config/documents';

function QuotationWorkspaceModal({
  pathname,
  documentType,
  previewOnly,
  goBack,
  activeQuotationId,
  quotation,
  items,
  includeGst,
  gstRate,
  gstPercentage,
  subtotal,
  tax,
  total,
  saveStatus,
  handleQuotationChange,
  selectClient,
  handleItemChange,
  removeLineItem,
  addLineItem,
  setIncludeGst,
  setGstRate,
  clearQuotation,
  saveQuotation,
  generateQuotation,
}) {
  if (
    pathname !== APP_ROUTES.quotationNew &&
    pathname !== APP_ROUTES.billNew &&
    !(pathname === APP_ROUTES.quotationPreview && !previewOnly) &&
    !(pathname === APP_ROUTES.billPreview && !previewOnly)
  ) {
    return null;
  }

  const copy = documentCopy(documentType);
  const isBill = documentType === DOCUMENT_TYPES.bill;

  const closeWorkspace = (source) => {
    trackAction(ANALYTICS_EVENTS.workspaceClosed, { source, documentType });
    goBack();
  };

  const resetWorkspace = () => {
    trackAction(ANALYTICS_EVENTS.workspaceReset, { documentType });
    clearQuotation();
  };

  const addItem = () => {
    trackAction(ANALYTICS_EVENTS.lineItemAdded);
    addLineItem();
  };

  const removeItem = (index) => {
    trackAction(ANALYTICS_EVENTS.lineItemRemoved);
    removeLineItem(index);
  };

  const toggleGst = (enabled) => {
    trackAction(ANALYTICS_EVENTS.gstToggled, { enabled });
    setIncludeGst(enabled);
  };

  return (
    <ModalOverlay onClose={() => closeWorkspace('backdrop')} backdropClass={`form-modal-backdrop ${documentType === DOCUMENT_TYPES.bill ? 'bill-workspace-backdrop' : ''}`} sectionClass={`form-card form-workspace-modal ${documentType === DOCUMENT_TYPES.bill ? 'bill-workspace' : ''}`} sectionProps={{ 'aria-labelledby': 'quotation-workspace-title' }}>
      <div className="section-heading">
          <div>
            <p className="eyebrow">{copy.singular} Workspace</p>
            <h3 id="quotation-workspace-title">{activeQuotationId ? `Edit saved ${copy.singular.toLowerCase()}` : `Create a new ${copy.singular.toLowerCase()}`}</h3>
          </div>
          <p className="section-text">
            Fill in project details, add pricing lines, and review totals instantly.
          </p>
          <WorkspaceControls className="workspace-actions" actions={[
            { type: 'close', label: `Close ${copy.singular.toLowerCase()} workspace`, onClick: () => closeWorkspace('button') },
          ]} />
        </div>

        <form className="quotation-form" onSubmit={generateQuotation}>
          <section className="form-section" aria-labelledby="workspace-step-client">
          <div className="form-section-heading"><span className="form-step">1</span><h4 id="workspace-step-client">Client &amp; project</h4></div>
          <ClientSelector clientId={quotation.clientId} onSelect={selectClient} />
          <div className="form-grid">
            <label>
              Client Name
              <input type="text" value={quotation.clientName} onChange={(event) => handleQuotationChange('clientName', event.target.value)} placeholder="Enter client name" />
            </label>
            <label>
              {copy.projectLabel}
              <input type="text" value={quotation.projectName} onChange={(event) => handleQuotationChange('projectName', event.target.value)} placeholder={isBill ? 'Completed work or job reference' : '3BHK Interior Package'} />
            </label>
            <label>
              Phone Number
              <input type="tel" value={quotation.phone} onChange={(event) => handleQuotationChange('phone', event.target.value)} placeholder="+91 98765 43210" />
            </label>
            <label>
              Email Address
              <input type="email" value={quotation.email} onChange={(event) => handleQuotationChange('email', event.target.value)} placeholder="client@email.com" />
            </label>
            <label>
              Site Location
              <input type="text" value={quotation.siteLocation} onChange={(event) => handleQuotationChange('siteLocation', event.target.value)} placeholder="Project address" />
            </label>
            <label>
              {copy.dateLabel}
              <input type="date" value={quotation.quoteDate} onChange={(event) => handleQuotationChange('quoteDate', event.target.value)} />
            </label>
            {isBill && <label>Payment due date<input type="date" value={quotation.dueDate || ''} onChange={(event) => handleQuotationChange('dueDate', event.target.value)} /></label>}
          </div>
          </section>

          <div className="line-items">
            <div className="line-items-header form-section-heading">
              <span className="form-step">2</span><h4>Items</h4>
              <span>{items.length} {items.length === 1 ? 'line' : 'lines'}</span>
            </div>
            <div className="line-item-columns" aria-hidden="true"><span>Description</span><span>Qty</span><span>Rate (₹)</span><span>Amount</span><span /></div>

            {items.map((item, index) => (
              <div className="line-item-row" key={`item-${index}`}>
                <label className="line-item-description">
                  <span className="line-item-label">Description</span>
                  <input type="text" value={item.description} onChange={(event) => handleItemChange(index, 'description', event.target.value)} placeholder="Wardrobe, kitchen shutters, TV unit..." />
                </label>
                <label>
                  <span className="line-item-label">Qty</span>
                  <input type="number" min="0" step="any" inputMode="decimal" value={item.quantity} onChange={(event) => handleItemChange(index, 'quantity', event.target.value)} />
                </label>
                <label>
                  <span className="line-item-label">Rate</span>
                  <input type="number" min="0" step="any" inputMode="decimal" value={item.rate} onChange={(event) => handleItemChange(index, 'rate', event.target.value)} placeholder="0" />
                </label>
                <output className="line-item-amount" aria-label={`Item ${index + 1} amount`}>{currency((Number(item.quantity) || 0) * (Number(item.rate) || 0))}</output>
                <button type="button" className="remove-item-action" onClick={() => removeItem(index)} aria-label={`Remove item ${index + 1}`} title="Remove item" disabled={items.length === 1}>
                  <ActionIcon type="delete" />
                </button>
              </div>
            ))}
            <button type="button" className="add-item-action" onClick={addItem}>
              <ActionIcon type="plus" /> Add another item
            </button>
          </div>

          <section className="form-section totals-section" aria-labelledby="workspace-step-totals">
            <div className="form-section-heading"><span className="form-step">3</span><h4 id="workspace-step-totals">Tax &amp; totals</h4></div>
            <div className="totals-row">
              <div className="gst-controls">
                <label className="gst-toggle">
                  <input type="checkbox" checked={includeGst} onChange={(event) => toggleGst(event.target.checked)} />
                  <span>Include GST in this {copy.singular.toLowerCase()}</span>
                </label>
                {includeGst && (
                  <label className="gst-rate">
                    GST Rate (%)
                    <input type="number" min="0" max="100" step="0.01" value={gstRate} onChange={(event) => setGstRate(event.target.value)} />
                  </label>
                )}
              </div>

              <div className="summary-card">
                <div>
                  <span>Subtotal</span>
                  <strong>{currency(subtotal)}</strong>
                </div>
                <div>
                  <span>{includeGst ? `GST (${gstPercentage}%)` : 'GST (not included)'}</span>
                  <strong>{currency(tax)}</strong>
                </div>
                <div className="summary-total">
                  <span>{copy.totalLabel}</span>
                  <strong>{currency(total)}</strong>
                </div>
              </div>
            </div>
          </section>

          <div className="footer-actions">
            <SaveStatus message={saveStatus} className={isValidationMessage(saveStatus) ? 'is-error' : ''} />
            <button type="button" className="clean-slate-action" onClick={resetWorkspace}>
              Clean slate
            </button>
            <div className="footer-actions-main">
              <button type="button" className="secondary-action" onClick={() => saveQuotation('workspace')}><ActionIcon type="save" /> {activeQuotationId ? 'Update' : 'Save draft'}</button>
              <button type="submit" className={documentType === DOCUMENT_TYPES.bill ? 'bill-primary-action' : 'primary-action'}>
                Preview {copy.singular.toLowerCase()} <ActionIcon type="arrow" />
              </button>
            </div>
          </div>
        </form>
      </ModalOverlay>
    );
}

export default QuotationWorkspaceModal;
