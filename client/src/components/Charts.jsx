import { Bar, BarChart, CartesianGrid, Legend, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { compact, label, money } from '../format.js';

const axis = { stroke: 'var(--border)', tick: { fill: 'var(--muted)', fontSize: 12 }, tickLine: false };
const tooltip = {
  formatter: (v) => money(v),
  contentStyle: { background: 'var(--surface)', border: '1px solid var(--border)', borderRadius: 8 },
  labelStyle: { color: 'var(--text)' }, itemStyle: { color: 'var(--text)' }, cursor: { fill: 'var(--hover)' },
};
const tick = (period) => (s) => (period === 'monthly' ? s.slice(0, 7) : s.slice(5));

export function Trend({ series, period }) {
  return (
    <>
      <ResponsiveContainer width="100%" height={280}>
        <BarChart data={series} barGap={2}>
          <CartesianGrid vertical={false} stroke="var(--border)" />
          <XAxis dataKey="start" tickFormatter={tick(period)} {...axis} />
          <YAxis tickFormatter={compact} width={48} {...axis} />
          <Tooltip {...tooltip} />
          <Legend formatter={(v) => <span style={{ color: 'var(--text)' }}>{v}</span>} />
          <Bar dataKey="income" name="Income" fill="var(--income)" radius={[4, 4, 0, 0]} maxBarSize={24} />
          <Bar dataKey="expense" name="Expense" fill="var(--expense)" radius={[4, 4, 0, 0]} maxBarSize={24} />
        </BarChart>
      </ResponsiveContainer>
      <details>
        <summary>View as table</summary>
        <div className="scroll">
          <table>
            <thead><tr><th>Starting</th><th className="num">Income</th><th className="num">Expense</th><th className="num">Net</th></tr></thead>
            <tbody>
              {series.map((s) => (
                <tr key={s.start}><td>{s.start}</td><td className="num">{money(s.income)}</td>
                  <td className="num">{money(s.expense)}</td><td className="num">{money(s.net)}</td></tr>
              ))}
            </tbody>
          </table>
        </div>
      </details>
    </>
  );
}

export function Categories({ data }) {
  if (!data.length) return <p className="muted">No expenses in this period.</p>;
  return (
    <ResponsiveContainer width="100%" height={Math.max(120, data.length * 34 + 30)}>
      <BarChart data={data.map((d) => ({ ...d, name: label(d.category) }))} layout="vertical">
        <CartesianGrid horizontal={false} stroke="var(--border)" />
        <XAxis type="number" tickFormatter={compact} {...axis} />
        <YAxis type="category" dataKey="name" width={100} {...axis} />
        <Tooltip {...tooltip} />
        <Bar dataKey="amount" name="Spent" fill="var(--expense)" radius={[0, 4, 4, 0]} maxBarSize={20} />
      </BarChart>
    </ResponsiveContainer>
  );
}
