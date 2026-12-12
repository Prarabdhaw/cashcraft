const currency = import.meta.env.VITE_CURRENCY || 'NPR';
const full = new Intl.NumberFormat('en-IN', { style: 'currency', currency, maximumFractionDigits: 2 });
const short = new Intl.NumberFormat('en', { notation: 'compact', maximumFractionDigits: 1 });
export const money = (n) => full.format(n);
export const compact = (n) => short.format(n);
export const label = (s) => s.replace(/_/g, ' ').replace(/^./, (c) => c.toUpperCase());
export function localToday() {
  const d = new Date();
  return new Date(d.getTime() - d.getTimezoneOffset() * 60000).toISOString().slice(0, 10);
}
