import { buildUpiUrl, isValidUpiId } from './upi';
import { buildPaymentReminderUrl } from './whatsapp';

test('isValidUpiId accepts handle@provider only', () => {
  expect(isValidUpiId('door2door@okhdfcbank')).toBe(true);
  expect(isValidUpiId(' 9876543210@ybl ')).toBe(true);
  expect(isValidUpiId('no-at-sign')).toBe(false);
  expect(isValidUpiId('')).toBe(false);
});

test('buildUpiUrl encodes payee, amount and note', () => {
  expect(buildUpiUrl({ upiId: 'Shop@YBL', payeeName: 'Door2Door Interiors', amount: 2370.4, note: 'INV/2026-27/001' }))
    .toBe('upi://pay?pa=shop%40ybl&pn=Door2Door%20Interiors&cu=INR&am=2370.40&tn=INV%2F2026-27%2F001');
});

test('buildUpiUrl omits a zero amount and refuses invalid IDs', () => {
  expect(buildUpiUrl({ upiId: 'shop@ybl', payeeName: 'Shop', amount: 0 })).toBe('upi://pay?pa=shop%40ybl&pn=Shop&cu=INR');
  expect(buildUpiUrl({ upiId: 'bad', amount: 10 })).toBe('');
});

test('buildPaymentReminderUrl drafts a reminder with balance, invoice and UPI', () => {
  const url = buildPaymentReminderUrl({ phone: '98765 43210', clientName: 'Amit', businessName: 'Door2Door', invoiceNumber: 'INV/2026-27/004', balance: 237040, dueDate: '2026-12-01', upiId: 'shop@ybl' });
  expect(url.startsWith('https://wa.me/919876543210?text=')).toBe(true);
  const text = decodeURIComponent(url.split('text=')[1]);
  expect(text).toBe('Hello Amit, this is a gentle reminder from Door2Door that ₹2,37,040 is pending for invoice INV/2026-27/004 (due 2026-12-01). You can pay by UPI to shop@ybl. Please ignore if already paid. Thank you!');
  expect(buildPaymentReminderUrl({ phone: '', balance: 10 })).toBe('');
});
