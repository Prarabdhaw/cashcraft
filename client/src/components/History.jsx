import { useState } from 'react';
import { api } from '../api.js';
import { label, money } from '../format.js';
import { useApi } from '../useApi.js';
import TransactionForm from './TransactionForm.jsx';

export default function History({ meta, version, onChange }) {
  const [filters, setFilters] = useState({ from: '', to: '', type: '', category: '' });
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [actionError, setActionError] = useState('');
  const query = new URLSearchParams({ page, ...Object.fromEntries(Object.entries(filters).filter(([, v]) => v)) });
  const { data, error } = useApi(`/transactions?${query}`, version);
  const categories = filters.type
    ? meta.categories[filters.type]
    : [...new Set([...meta.categories.expense, ...meta.categories.income])];
  const pages = data ? Math.max(1, Math.ceil(data.total / data.page_size)) : 1;

  function set(key, value) {
    setFilters({ ...filters, [key]: value, ...(key === 'type' ? { category: '' } : {}) });
    setPage(1);
  }

  async function remove(t) {
    if (!window.confirm(`Delete this ${t.type} of ${money(t.amount)} on ${t.date}?`)) return;
    try {
      await api(`/transactions/${t.id}`, { method: 'DELETE' });
      if (editing?.id === t.id) setEditing(null);
      if (data.items.length === 1 && page > 1) setPage(page - 1);
      setActionError('');
      onChange();
    } catch (e) { setActionError(e.message); }
  }

  return (
    <section className="card">
      <h2>Transaction history</h2>
      <div className="filters">
        <label>From<input type="date" value={filters.from} onChange={(e) => set('from', e.target.value)} /></label>
        <label>To<input type="date" value={filters.to} onChange={(e) => set('to', e.target.value)} /></label>
        <label>Type
          <select value={filters.type} onChange={(e) => set('type', e.target.value)}>
            <option value="">All</option><option value="expense">Expense</option><option value="income">Income</option>
          </select>
        </label>
        <label>Category
          <select value={filters.category} onChange={(e) => set('category', e.target.value)}>
            <option value="">All</option>
            {categories.map((c) => <option key={c} value={c}>{label(c)}</option>)}
          </select>
        </label>
      </div>
      {(error || actionError) && <p className="error" role="alert">{error || actionError}</p>}
      {editing && (
        <TransactionForm key={editing.id} meta={meta} editing={editing}
          onSaved={() => { setEditing(null); onChange(); }} onCancel={() => setEditing(null)} />
      )}
      <div className="scroll">
        <table>
          <thead><tr><th>Date</th><th>Type</th><th>Category</th><th>Notes</th><th className="num">Amount</th><th /></tr></thead>
          <tbody>
            {data?.items.map((t) => (
              <tr key={t.id}>
                <td>{t.date}</td><td>{label(t.type)}</td><td>{label(t.category)}</td><td>{t.notes}</td>
                <td className="num">{t.type === 'income' ? '+' : '−'}{money(t.amount)}</td>
                <td className="num">
                  <button onClick={() => setEditing(t)}>Edit</button>{' '}
                  <button onClick={() => remove(t)}>Delete</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {data && !data.total && <p className="muted">No transactions match.</p>}
      {pages > 1 && (
        <div className="actions">
          <button disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button>
          <span className="muted">Page {page} of {pages}</span>
          <button disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button>
        </div>
      )}
    </section>
  );
}
