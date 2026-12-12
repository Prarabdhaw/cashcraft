import { useState } from 'react';
import { Categories, Trend } from '../components/Charts.jsx';
import History from '../components/History.jsx';
import { label, localToday, money } from '../format.js';
import { useApi } from '../useApi.js';

function change(now, before) {
  if (!before) return 'No earlier data';
  const pct = Math.round(((now - before) / before) * 100);
  return `${pct > 0 ? '▲' : pct < 0 ? '▼' : ''} ${Math.abs(pct)}% vs previous`;
}

export default function Dashboard({ meta }) {
  const [period, setPeriod] = useState('monthly');
  const [date, setDate] = useState(localToday);
  const [version, setVersion] = useState(0);
  const { data, error } = useApi(`/summary?period=${period}&date=${date}`, version);
  const ready = data?.period === period;
  const c = data?.current;

  return (
    <>
      <div className="toolbar">
        <div className="tabs">
          {['daily', 'weekly', 'monthly'].map((p) => (
            <button key={p} aria-pressed={p === period} onClick={() => setPeriod(p)}>{label(p)}</button>
          ))}
        </div>
        <label>Showing period containing
          <input type="date" value={date} onChange={(e) => e.target.value && setDate(e.target.value)} />
        </label>
      </div>
      {error && <p className="error" role="alert">{error}</p>}
      {ready ? (
        <>
          <p className="muted">
            {c.start === c.end ? c.start : `${c.start} to ${c.end}`}
            {c.end >= localToday() && ' · still in progress, so comparisons with the previous full period are partial'}
          </p>
          <div className="tiles">
            <div className="card"><span>Income</span><b>{money(c.income)}</b><small>{change(c.income, data.previous.income)}</small></div>
            <div className="card"><span>Expenditure</span><b>{money(c.expense)}</b><small>{change(c.expense, data.previous.expense)}</small></div>
            <div className="card"><span>Net savings</span><b className={c.net < 0 ? 'error' : ''}>{money(c.net)}</b><small>Income minus expenditure</small></div>
            <div className="card"><span>Savings rate</span><b>{c.savings_rate === null ? '—' : `${Math.round(c.savings_rate * 100)}%`}</b>
              <small>{c.savings_rate === null ? 'No income in this period' : 'Share of income kept'}</small></div>
          </div>
          <div className="columns">
            <section className="card"><h2>Income and spending over time</h2><Trend series={data.series} period={period} /></section>
            <section className="card"><h2>Expenses by category</h2><Categories data={data.categories} /></section>
          </div>
        </>
      ) : !error && <p className="muted">Loading…</p>}
      <History meta={meta} version={version} onChange={() => setVersion((v) => v + 1)} />
    </>
  );
}
