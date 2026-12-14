import { label, localToday, money } from '../format.js';
import { useApi } from '../useApi.js';

export default function Insights() {
  const { data, error } = useApi(`/insights/savings?as_of=${localToday()}`);
  if (error) return <p className="error" role="alert">{error}</p>;
  if (!data) return <p className="muted">Analysing your transactions…</p>;
  const r = data.readiness;

  return (
    <>
      <h1>Savings suggestions</h1>
      <p className="muted">
        {data.demo
          ? `Demo mode: suggestions start after ${data.demo.needed} transactions. With this little data they are only illustrative.`
          : data.mode === 'model'
          ? 'Ranked using the trained model on your last 90 days.'
          : `Using simple spending rules for now. The model starts after ${r.needed_days} days of history and ${r.needed_expenses} expenses in the last 90 days (you have ${r.history_days} days and ${r.expenses_90d}).`}
      </p>
      {data.suggestions.length === 0 ? (
        <div className="card">
          {data.demo && data.demo.have < data.demo.needed
            ? `Add ${data.demo.needed - data.demo.have} more transaction(s) to see suggestions.`
            : r.expenses_90d === 0 ? 'Add a few expenses and suggestions will appear here.' : 'Nothing stands out right now. Keep recording and check back.'}
        </div>
      ) : (
        <>
          <div className="card">
            <span>Possible monthly savings</span>
            <b className="hero">{money(data.total_estimated_monthly_savings)}</b>
          </div>
          {data.suggestions.map((s) => (
            <article className="card" key={s.category}>
              <div className="row">
                <h2>{label(s.category)}</h2>
                <strong>Save about {money(s.estimated_monthly_savings)} a month</strong>
              </div>
              <p>{s.reason}</p>
              <p><b>Try this:</b> {s.tip}</p>
              <small className="muted">{s.source === 'model' ? 'Flagged by the model' : 'Flagged by a spending rule'}</small>
            </article>
          ))}
          <p className="muted">
            Savings figures are rough estimates based on an assumed trimmable share of each category. The model was trained on synthetic data. This is not financial advice.
          </p>
        </>
      )}
    </>
  );
}
