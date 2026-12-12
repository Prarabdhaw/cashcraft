// Mirror of ml/features.py. Change both together; test/model.test.js checks parity.
import { toDayNumber } from '../dates.js';

export const SCORED_CATEGORIES = ['groceries', 'dining', 'transport', 'utilities', 'shopping',
  'entertainment', 'subscriptions', 'other'];
const DISCRETIONARY = new Set(['dining', 'shopping', 'entertainment', 'subscriptions', 'other']);

const clip = (x, lo, hi) => Math.max(lo, Math.min(hi, x));
const sum = (xs) => xs.reduce((a, b) => a + b, 0);

export function median(xs) {
  if (!xs.length) return 0;
  const s = [...xs].sort((a, b) => a - b);
  const mid = Math.floor(s.length / 2);
  return s.length % 2 ? s[mid] : (s[mid - 1] + s[mid]) / 2;
}

export const prepare = (transactions) => transactions.map((t) => ({ ...t, day: toDayNumber(t.date) }));

export function categoryFeatures(prepared, category, asOfDay) {
  const totals = [0, 0, 0], counts = [0, 0, 0], allTotals = [0, 0, 0];
  let income = 0;
  const catNow = [], amounts90 = [];
  for (const t of prepared) {
    const age = asOfDay - t.day;
    if (age < 0 || age >= 90) continue;
    const w = Math.floor(age / 30);
    if (t.type === 'income') { income += t.amount; continue; }
    allTotals[w] += t.amount;
    amounts90.push(t.amount);
    if (t.category === category) {
      totals[w] += t.amount;
      counts[w] += 1;
      if (w === 0) catNow.push(t);
    }
  }
  const baseline = sum(totals) / 3;
  if (baseline <= 0) return null;

  const [cur, prev, oldest] = totals;
  const n = catNow.length;
  const smallCut = 0.5 * median(amounts90);
  const perDay = new Map();
  for (const t of catNow) perDay.set(t.day, (perDay.get(t.day) || 0) + 1);
  // Day 0 of the Unix epoch was a Thursday. Weekend here is Friday to Sunday.
  const weekend = sum(catNow.filter((t) => [0, 5, 6].includes((t.day + 4) % 7)).map((t) => t.amount));
  const meanCount = sum(counts) / 3;
  const variance = sum(totals.map((x) => (x - baseline) ** 2)) / 3;
  const avgIncome = income / 3;

  const features = {
    share_30d: allTotals[0] > 0 ? cur / allTotals[0] : 0,
    share_90d: sum(totals) / sum(allTotals),
    ratio_to_baseline: clip(cur / baseline, 0, 3),
    mom_change: prev > 0 ? clip((cur - prev) / prev, -1, 3) : (cur > 0 ? 3 : 0),
    trend: clip((cur - oldest) / baseline, -3, 3),
    count_30d: n,
    count_ratio: clip(counts[0] / meanCount, 0, 3),
    small_share: n ? catNow.filter((t) => t.amount < smallCut).length / n : 0,
    weekend_share: cur > 0 ? weekend / cur : 0,
    burst_share: n ? sum([...perDay.values()].filter((c) => c > 1)) / n : 0,
    volatility: clip(Math.sqrt(variance) / baseline, 0, 3),
    expense_to_income: avgIncome > 0 ? clip(allTotals[0] / avgIncome, 0, 3) : 1,
    is_discretionary: DISCRETIONARY.has(category) ? 1 : 0,
  };
  const stats = { current: cur, previous: prev, oldest, baseline, count: n, share: features.share_30d };
  return { features, stats };
}
