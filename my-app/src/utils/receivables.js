import { getTodayDate } from '../config/quotation';
import { getPaymentSummary, parsePayments } from './payments';

// Money owed and follow-ups for the overview. Dates are business dates
// (YYYY-MM-DD, Asia/Kolkata); "today" is injectable for tests.
const DAY_MS = 24 * 60 * 60 * 1000;
export const DUE_SOON_DAYS = 7;
export const QUOTE_FOLLOW_UP_DAYS = 5;

const toDay = (value) => {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(String(value || ''));
  return match ? Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) : null;
};

export const daysBetween = (from, to) => {
  const start = toDay(from);
  const end = toDay(to);
  return start === null || end === null ? null : Math.round((end - start) / DAY_MS);
};

// Balance still to collect on an issued bill. Paid bills owe nothing even if no
// payment rows were recorded (status set by hand).
export const billBalance = (bill) => {
  if (bill.paymentStatus === 'paid') return 0;
  return getPaymentSummary(parsePayments(bill.payments), bill.total).pending;
};

const isCollectable = (bill) => bill.status !== 'cancelled' && bill.status !== 'draft' && billBalance(bill) > 0;

export const AGEING_BUCKETS = [
  { key: 'current', label: '0–30 days', max: 30 },
  { key: 'days31', label: '31–60 days', max: 60 },
  { key: 'days61', label: '61–90 days', max: 90 },
  { key: 'days90', label: '90+ days', max: Infinity },
];

// Outstanding balance grouped by age of the bill (from its bill date).
export const ageReceivables = (bills = [], today = getTodayDate()) => {
  const buckets = AGEING_BUCKETS.map((bucket) => ({ ...bucket, amount: 0, count: 0 }));
  bills.filter(isCollectable).forEach((bill) => {
    const age = Math.max(0, daysBetween(bill.quoteDate, today) ?? 0);
    const bucket = buckets.find((entry) => age <= entry.max);
    bucket.amount += billBalance(bill);
    bucket.count += 1;
  });
  return { buckets, total: buckets.reduce((sum, bucket) => sum + bucket.amount, 0) };
};

// Bills to chase now: overdue first (most days late first), then due within a week.
export const billsNeedingAttention = (bills = [], today = getTodayDate()) => bills
  .filter(isCollectable)
  .map((bill) => {
    const daysToDue = bill.dueDate ? daysBetween(today, bill.dueDate) : null;
    const overdue = bill.paymentStatus === 'overdue' || (daysToDue !== null && daysToDue < 0);
    const dueSoon = !overdue && daysToDue !== null && daysToDue <= DUE_SOON_DAYS;
    return { bill, balance: billBalance(bill), daysToDue, overdue, dueSoon };
  })
  .filter((entry) => entry.overdue || entry.dueSoon)
  .sort((a, b) => (a.overdue === b.overdue ? (a.daysToDue ?? -Infinity) - (b.daysToDue ?? -Infinity) : (a.overdue ? -1 : 1)));

// Quotations sent or viewed but not decided after QUOTE_FOLLOW_UP_DAYS.
export const quotesNeedingFollowUp = (quotations = [], today = getTodayDate()) => quotations
  .filter((quote) => quote.status === 'sent' || quote.status === 'viewed')
  .map((quote) => {
    const lastTouch = quote.viewedAt || quote.sentAt || quote.updatedAt || quote.quoteDate;
    return { quote, waitingDays: daysBetween(String(lastTouch).slice(0, 10), today) };
  })
  .filter((entry) => entry.waitingDays !== null && entry.waitingDays >= QUOTE_FOLLOW_UP_DAYS)
  .sort((a, b) => b.waitingDays - a.waitingDays);
