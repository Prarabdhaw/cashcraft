import { addDays, addMonths, monthStart, weekStart } from './dates.js';

const PERIODS = {
  daily: { count: 14, start: (d) => d, shift: (d, n) => addDays(d, n) },
  weekly: { count: 12, start: weekStart, shift: (d, n) => addDays(d, 7 * n) },
  monthly: { count: 12, start: monthStart, shift: addMonths },
};

export function seriesRange(period, date) {
  const p = PERIODS[period];
  const current = p.start(date);
  return { from: p.shift(current, -(p.count - 1)), to: addDays(p.shift(current, 1), -1) };
}

const totals = (income, expense) => ({
  income: income / 100,
  expense: expense / 100,
  net: (income - expense) / 100,
  savings_rate: income > 0 ? (income - expense) / income : null,
});

/** rows: [{date, type, category, total}] covering seriesRange(). Sums in cents. */
export function summarise(rows, period, date) {
  const p = PERIODS[period];
  const { from } = seriesRange(period, date);
  const buckets = Array.from({ length: p.count }, (_, i) => ({ start: p.shift(from, i), income: 0, expense: 0 }));
  const byStart = new Map(buckets.map((b) => [b.start, b]));
  const currentStart = p.start(date);
  const categories = new Map();
  for (const row of rows) {
    const bucket = byStart.get(p.start(row.date));
    if (!bucket) continue;
    const cents = Math.round(row.total * 100);
    bucket[row.type] += cents;
    if (row.type === 'expense' && bucket.start === currentStart) {
      categories.set(row.category, (categories.get(row.category) || 0) + cents);
    }
  }
  const [previous, current] = buckets.slice(-2);
  return {
    period,
    current: { start: current.start, end: addDays(p.shift(current.start, 1), -1), ...totals(current.income, current.expense) },
    previous: { start: previous.start, ...totals(previous.income, previous.expense) },
    series: buckets.map((b) => ({ start: b.start, ...totals(b.income, b.expense) })),
    categories: [...categories].map(([category, c]) => ({ category, amount: c / 100 }))
      .sort((a, b) => b.amount - a.amount),
  };
}
