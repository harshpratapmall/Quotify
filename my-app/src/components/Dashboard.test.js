import { summarizeDocuments } from './Dashboard';

test('overdue counts unpaid issued bills past their due date', () => {
  const bill = (changes) => ({ status: 'issued', paymentStatus: 'unpaid', total: 1500, quoteDate: '2026-12-01', dueDate: '2026-12-15', ...changes });
  const stats = summarizeDocuments({ bill: [
    bill(),
    bill({ paymentStatus: 'overdue', dueDate: '' }),
    bill({ dueDate: '2026-12-26' }),
    bill({ paymentStatus: 'paid' }),
    bill({ status: 'draft' }),
    bill({ status: 'cancelled' }),
  ] }, '2026-12-26');
  expect(stats.overdueCount).toBe(2);
});
