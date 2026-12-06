import { ageReceivables, billBalance, billsNeedingAttention, daysBetween, quotesNeedingFollowUp } from './receivables';

const today = '2026-12-06';
const bill = (overrides) => ({ id: 'B', status: 'issued', paymentStatus: 'unpaid', total: 1000, quoteDate: '2026-12-01', payments: '', ...overrides });

test('daysBetween counts calendar days and rejects bad dates', () => {
  expect(daysBetween('2026-12-01', '2026-12-06')).toBe(5);
  expect(daysBetween('2026-12-06', '2026-12-01')).toBe(-5);
  expect(daysBetween('2026-02-28', '2026-03-01')).toBe(1);
  expect(daysBetween('', '2026-12-01')).toBeNull();
});

test('billBalance subtracts recorded payments and treats paid as settled', () => {
  expect(billBalance(bill({ payments: '[{"date":"2026-12-02","amount":400}]' }))).toBe(600);
  expect(billBalance(bill({ paymentStatus: 'paid' }))).toBe(0);
});

test('ageReceivables buckets issued bills by bill date and skips drafts, cancelled and paid', () => {
  const { buckets, total } = ageReceivables([
    bill({ quoteDate: '2026-12-01' }),
    bill({ quoteDate: '2026-10-20', total: 500 }),
    bill({ quoteDate: '2026-09-20', total: 250 }),
    bill({ quoteDate: '2026-01-01', total: 100 }),
    bill({ status: 'draft' }),
    bill({ status: 'cancelled' }),
    bill({ paymentStatus: 'paid' }),
  ], today);
  expect(buckets.map((b) => [b.key, b.amount, b.count])).toEqual([
    ['current', 1000, 1],
    ['days31', 500, 1],
    ['days61', 250, 1],
    ['days90', 100, 1],
  ]);
  expect(total).toBe(1850);
});

test('billsNeedingAttention lists overdue (most late first) before due-soon bills', () => {
  const entries = billsNeedingAttention([
    bill({ id: 'soon', dueDate: '2026-12-10' }),
    bill({ id: 'later', dueDate: '2026-12-30' }),
    bill({ id: 'late2', dueDate: '2026-12-04' }),
    bill({ id: 'late10', dueDate: '2026-11-26' }),
    bill({ id: 'flagged', paymentStatus: 'overdue' }),
    bill({ id: 'paid', dueDate: '2026-11-01', paymentStatus: 'paid' }),
    bill({ id: 'nodue' }),
  ], today);
  expect(entries.map((e) => e.bill.id)).toEqual(['flagged', 'late10', 'late2', 'soon']);
  expect(entries[1]).toMatchObject({ overdue: true, daysToDue: -10, balance: 1000 });
  expect(entries[3]).toMatchObject({ overdue: false, dueSoon: true, daysToDue: 4 });
});

test('quotesNeedingFollowUp flags sent or viewed quotes left waiting', () => {
  const entries = quotesNeedingFollowUp([
    { id: 'old-sent', status: 'sent', sentAt: '2026-11-25T10:00:00Z' },
    { id: 'viewed', status: 'viewed', sentAt: '2026-11-20T10:00:00Z', viewedAt: '2026-11-30T10:00:00Z' },
    { id: 'fresh', status: 'sent', sentAt: '2026-12-04T10:00:00Z' },
    { id: 'accepted', status: 'accepted', sentAt: '2026-11-01T10:00:00Z' },
    { id: 'draft', status: 'draft', updatedAt: '2026-11-01T10:00:00Z' },
  ], today);
  expect(entries.map((e) => [e.quote.id, e.waitingDays])).toEqual([['old-sent', 11], ['viewed', 6]]);
});
