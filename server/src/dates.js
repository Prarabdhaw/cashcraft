// All dates are plain 'YYYY-MM-DD' strings; UTC maths avoids timezone shifts.
const DAY = 86_400_000;
export const toDayNumber = (s) => Math.floor(Date.parse(`${s}T00:00:00Z`) / DAY);
export const fromDayNumber = (n) => new Date(n * DAY).toISOString().slice(0, 10);
export const addDays = (s, n) => fromDayNumber(toDayNumber(s) + n);
export const today = () => new Date().toISOString().slice(0, 10);
export const weekStart = (s) => addDays(s, -new Date(`${s}T00:00:00Z`).getUTCDay()); // Sunday
export const monthStart = (s) => `${s.slice(0, 7)}-01`;
export function addMonths(s, n) {
  const d = new Date(`${monthStart(s)}T00:00:00Z`);
  d.setUTCMonth(d.getUTCMonth() + n);
  return d.toISOString().slice(0, 10);
}
