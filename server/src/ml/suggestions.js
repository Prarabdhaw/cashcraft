import { toDayNumber } from '../dates.js';
import { SCORED_CATEGORIES, categoryFeatures, median, prepare } from './features.js';

export const MIN_HISTORY_DAYS = 90;
export const MIN_EXPENSES = 30;

// Assumption, not a model output: the share of a category a person can realistically trim.
const TRIMMABLE = {
  dining: 0.25, shopping: 0.3, entertainment: 0.25, subscriptions: 0.4,
  transport: 0.12, groceries: 0.1, utilities: 0.08, other: 0.2,
};
const TIPS = {
  dining: 'Set a weekly eating-out budget and cook one or two of those meals at home.',
  shopping: 'Wait 48 hours before any non-essential purchase, and shop from a written list.',
  entertainment: 'Pick a fixed monthly fun budget and look for one free alternative each week.',
  subscriptions: 'List every subscription and cancel or pause the ones unused in the last month.',
  transport: 'Combine errands, share rides, or use a transit pass for regular routes.',
  groceries: 'Plan meals for the week and buy staples in bulk.',
  utilities: 'Check for standby power use and review your internet and mobile plans.',
  other: 'Label these purchases more precisely, then cap the ones you would not repeat.',
};
const pct = (x) => `${Math.round(x * 100)}%`;
const money = (x) => Math.round(x * 100) / 100;

function savingsFor(category, current, usual) {
  const excess = Math.max(0, current - usual);
  return money(Math.min(0.5 * current, Math.max(TRIMMABLE[category] * current, 0.6 * excess)));
}

function reasonsFor(stats, features) {
  const out = [];
  const usual = (stats.previous + stats.oldest) / 2;
  if (usual > 0 && stats.current > 1.15 * usual) {
    out.push(`spending is ${pct(stats.current / usual - 1)} above the previous two 30-day periods`);
  }
  if (stats.share >= 0.15) out.push(`it is ${pct(stats.share)} of your spending in the last 30 days`);
  if (features.count_30d >= 8 && features.small_share >= 0.4) {
    out.push(`many small purchases (${stats.count} in 30 days)`);
  }
  if (features.weekend_share >= 0.6 && stats.count >= 5) out.push(`${pct(features.weekend_share)} of it falls on Friday to Sunday`);
  if (features.burst_share >= 0.5 && stats.count >= 6) out.push('purchases often come several in one day');
  return out;
}

const sentence = (parts, fallback) => {
  const text = parts.length ? parts.join('; ') : fallback;
  return `${text[0].toUpperCase()}${text.slice(1)}.`;
};

function modelSuggestions(tx, asOfDay, model) {
  const out = [];
  for (const category of SCORED_CATEGORIES) {
    const result = categoryFeatures(tx, category, asOfDay);
    if (!result || result.stats.current <= 0) continue;
    const { features, stats } = result;
    const probability = model.predict(features);
    const usual = (stats.previous + stats.oldest) / 2;
    const flagged = probability >= model.threshold;
    const spiked = usual > 0 && stats.current > 1.25 * usual;
    if (stats.share < 0.04 || !(flagged || spiked)) continue;
    const savings = savingsFor(category, stats.current, usual || stats.current);
    out.push({
      category, source: flagged ? 'model' : 'rule', probability: money(probability),
      estimated_monthly_savings: savings,
      reason: sentence([...(flagged ? [`${pct(probability)} estimated chance of running high next month`] : []),
        ...reasonsFor(stats, features)], 'recent spending stands out'),
      tip: TIPS[category],
      score: savings * (0.5 + probability),
    });
  }
  return out;
}

/** Baseline for new users: uses only the last 30 days, no model. */
function ruleSuggestions(tx, asOfDay) {
  const recent = tx.filter((t) => t.type === 'expense' && asOfDay - t.day >= 0 && asOfDay - t.day < 30);
  const total = recent.reduce((s, t) => s + t.amount, 0);
  if (!total) return [];
  const limits = { dining: 0.12, shopping: 0.12, entertainment: 0.08, subscriptions: 0.05, transport: 0.15, other: 0.1 };
  const small = 0.5 * median(recent.map((t) => t.amount));
  const out = [];
  for (const [category, limit] of Object.entries(limits)) {
    const items = recent.filter((t) => t.category === category);
    const current = items.reduce((s, t) => s + t.amount, 0);
    const share = current / total;
    const frequent = items.filter((t) => t.amount < small).length >= 8;
    if (share <= limit && !frequent) continue;
    const savings = savingsFor(category, current, current);
    out.push({
      category, source: 'rule', probability: null, estimated_monthly_savings: savings,
      reason: sentence([
        ...(share > limit ? [`it is ${pct(share)} of your recent spending (guide: ${pct(limit)} or less)`] : []),
        ...(frequent ? ['lots of small purchases add up here'] : []),
      ]),
      tip: TIPS[category], score: savings,
    });
  }
  return out;
}

// demoMin > 0 turns on demo mode: suggestions start after that many transactions.
export function buildSuggestions(transactions, asOf, model, firstDate, demoMin = 0) {
  const tx = prepare(transactions);
  const asOfDay = toDayNumber(asOf);
  const historyDays = firstDate ? Math.max(0, asOfDay - toDayNumber(firstDate) + 1) : 0;
  const expenses = tx.filter((t) => t.type === 'expense' && asOfDay - t.day >= 0 && asOfDay - t.day < 90).length;
  const recent = tx.filter((t) => asOfDay - t.day >= 0 && asOfDay - t.day < 90).length;
  const demo = demoMin > 0;
  const waiting = demo && recent < demoMin;
  let useModel = Boolean(model) && (demo
    ? !waiting && expenses > 0
    : historyDays >= MIN_HISTORY_DAYS && expenses >= MIN_EXPENSES);
  let found = [];
  if (!waiting) found = useModel ? modelSuggestions(tx, asOfDay, model) : ruleSuggestions(tx, asOfDay);
  if (demo && useModel && !found.length) { // show rule results instead of an empty demo page
    useModel = false;
    found = ruleSuggestions(tx, asOfDay);
  }
  const suggestions = found
    .sort((a, b) => b.score - a.score).slice(0, 5)
    .map(({ score, ...s }) => s);
  return {
    mode: useModel ? 'model' : 'baseline',
    as_of: asOf,
    demo: demo ? { needed: demoMin, have: recent } : null,
    readiness: { history_days: historyDays, expenses_90d: expenses, needed_days: MIN_HISTORY_DAYS, needed_expenses: MIN_EXPENSES },
    total_estimated_monthly_savings: money(suggestions.reduce((s, x) => s + x.estimated_monthly_savings, 0)),
    suggestions,
  };
}
