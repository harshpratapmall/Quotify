// UPI "pay" deep links (NPCI linking spec). Any UPI app opens them; scanning the
// same string as a QR code works from a phone camera or UPI app. No payment
// gateway is involved, so money goes straight to the business's UPI ID.
const upiIdPattern = /^[a-z0-9._-]{2,256}@[a-z][a-z0-9.-]{1,63}$/i;

export const isValidUpiId = (value) => upiIdPattern.test(String(value || '').trim());

const roundAmount = (amount) => Math.round((Number(amount) || 0) * 100) / 100;

export const buildUpiUrl = ({ upiId, payeeName, amount, note }) => {
  if (!isValidUpiId(upiId)) return '';
  const params = [
    ['pa', String(upiId).trim().toLowerCase()],
    ['pn', String(payeeName || '').trim().slice(0, 50)],
    ['cu', 'INR'],
  ];
  const value = roundAmount(amount);
  if (value > 0) params.push(['am', value.toFixed(2)]);
  if (note) params.push(['tn', String(note).trim().slice(0, 80)]);
  return `upi://pay?${params.filter(([, v]) => v).map(([k, v]) => `${k}=${encodeURIComponent(v)}`).join('&')}`;
};

// Loaded on demand so the QR encoder stays out of the main bundle.
export const upiQrDataUrl = async (upiUrl, size = 220) => {
  if (!upiUrl) return '';
  const { toDataURL } = await import('qrcode');
  return toDataURL(upiUrl, { width: size, margin: 1, errorCorrectionLevel: 'M' });
};
