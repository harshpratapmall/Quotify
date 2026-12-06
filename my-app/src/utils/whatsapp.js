export const normalizeWhatsAppPhone = (value) => {
  const digits = String(value || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
};

export const buildWhatsAppUrl = ({ phone, businessName, documentType, total, shareUrl }) => {
  const normalizedPhone = normalizeWhatsAppPhone(phone);
  if (!normalizedPhone) return '';
  const isBill = documentType === 'bill';
  const message = isBill
    ? `Hello, ${businessName || 'your business'} has prepared your bill. Total due: ${total}.${shareUrl ? ` View it here: ${shareUrl}` : ''}`
    : `Hello, ${businessName || 'your business'} has shared your quotation. Total estimate: ${total}.${shareUrl ? ` View it here: ${shareUrl}` : ''}`;
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
};

export const buildEmployeeWhatsAppUrl = (name, phone) => {
  const normalizedPhone = normalizeWhatsAppPhone(phone);
  if (!normalizedPhone) return '';
  const message = `Hello, ${name}.`;
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
};

export const buildPhoneLink = (phone) => {
  const normalizedPhone = normalizeWhatsAppPhone(phone);
  return normalizedPhone ? `tel:+${normalizedPhone}` : '';
};
const formatRupees = (amount) => `₹${(Number(amount) || 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}`;

// Friendly payment reminder for an outstanding bill. Opens a WhatsApp draft;
// the owner reviews and sends it themselves.
export const buildPaymentReminderUrl = ({ phone, clientName, businessName, invoiceNumber, balance, dueDate, upiId }) => {
  const normalizedPhone = normalizeWhatsAppPhone(phone);
  if (!normalizedPhone) return '';
  const reference = invoiceNumber ? ` for invoice ${invoiceNumber}` : '';
  const due = dueDate ? ` (due ${dueDate})` : '';
  const pay = upiId ? ` You can pay by UPI to ${upiId}.` : '';
  const message = `Hello ${clientName || ''}, this is a gentle reminder from ${businessName || 'us'} that ${formatRupees(balance)} is pending${reference}${due}.${pay} Please ignore if already paid. Thank you!`.replace(/\s+/g, ' ');
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
};

export const buildQuoteFollowUpUrl = ({ phone, clientName, businessName, projectName }) => {
  const normalizedPhone = normalizeWhatsAppPhone(phone);
  if (!normalizedPhone) return '';
  const project = projectName ? ` for ${projectName}` : '';
  const message = `Hello ${clientName || ''}, just following up on the quotation${project} from ${businessName || 'us'}. Happy to answer any questions or adjust it for you.`.replace(/\s+/g, ' ');
  return `https://wa.me/${normalizedPhone}?text=${encodeURIComponent(message)}`;
};
