/**
 * @jest-environment node
 */
import { generateDocumentPdf } from './documentPdf';

// Uncompressed streams keep the drawn text searchable in the output.
jest.mock('jspdf', () => {
  const actual = jest.requireActual('jspdf');
  class UncompressedPdf extends actual.jsPDF {
    constructor(options) { super({ ...options, compress: false }); }
  }
  return { ...actual, jsPDF: UncompressedPdf };
});

const base = {
  items: [{ description: 'Modular kitchen', quantity: 1, rate: 200000 }],
  includeGst: true, gstPercentage: 18, subtotal: 200000, tax: 36000, total: 236000,
  activeQuotationId: 'bill_abc123', businessProfile: { businessName: 'Test Interiors', phone: '9876543210', upiId: 'test@ybl' },
};

test('bill PDF uses the invoice number, prints the due date and adds a UPI QR when money is owed', async () => {
  const { pdf, filename } = await generateDocumentPdf({ ...base, documentType: 'bill', quotation: { clientName: 'Amit Test', quoteDate: '2026-12-06', dueDate: '2026-12-20', invoiceNumber: 'INV/2026-27/001', status: 'sent', paymentStatus: 'unpaid', payments: [] } });
  const out = pdf.output();
  expect(filename).toBe('bill-amit-test-06dec.pdf');
  expect(out).toContain('INV/2026-27/001');
  expect(out).toContain('Due Date');
  expect(out).toContain('Scan to pay via UPI');
  expect(out).toContain('/Subtype /Image');
});

test('paid or cancelled bills and quotations get no UPI QR', async () => {
  const paid = await generateDocumentPdf({ ...base, documentType: 'bill', quotation: { clientName: 'Amit', quoteDate: '2026-12-06', status: 'sent', paymentStatus: 'paid' } });
  expect(paid.pdf.output()).not.toContain('Scan to pay via UPI');
  const quote = await generateDocumentPdf({ ...base, documentType: 'quotation', quotation: { clientName: 'Amit', quoteDate: '2026-12-06', status: 'sent', paymentStatus: 'unpaid', dueDate: '2026-12-20' } });
  expect(quote.pdf.output()).not.toContain('Scan to pay via UPI');
  expect(quote.pdf.output()).not.toContain('Due Date');
});
