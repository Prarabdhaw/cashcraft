import { useState } from 'react';
import { api } from '../api.js';
import { label, localToday } from '../format.js';

const blank = () => ({
  type: 'expense', amount: '', category: 'groceries', payment_method: '',
  date: localToday(), notes: '', recurrence_hint: 'one-time',
});

export default function TransactionForm({ meta, editing, onSaved, onCancel }) {
  const [form, setForm] = useState(() => editing
    ? { ...editing, amount: String(editing.amount), payment_method: editing.payment_method || '', notes: editing.notes || '' }
    : blank());
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState({ text: '', error: false });
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value });

  async function submit(e) {
    e.preventDefault();
    setBusy(true);
    const { id, ...fields } = form;
    const body = { ...fields, amount: Number(form.amount), payment_method: form.payment_method || null, notes: form.notes || null };
    try {
      await api(editing ? `/transactions/${editing.id}` : '/transactions', { method: editing ? 'PUT' : 'POST', body });
      setMessage({ text: editing ? 'Updated' : 'Saved', error: false });
      // Keep type, category and date so several entries can be typed quickly.
      if (!editing) setForm((f) => ({ ...f, amount: '', notes: '', recurrence_hint: 'one-time' }));
      onSaved?.();
    } catch (err) {
      setMessage({ text: err.message, error: true });
    } finally {
      setBusy(false);
    }
  }

  const setType = (type) => setForm({ ...form, type, category: meta.categories[type][0] });

  return (
    <form className="card grid" onSubmit={submit}>
      <div className="tabs wide">
        {['expense', 'income'].map((t) => (
          <button type="button" key={t} aria-pressed={form.type === t} onClick={() => setType(t)}>{label(t)}</button>
        ))}
      </div>
      <label>Amount
        <input type="number" min="0.01" step="0.01" required value={form.amount} onChange={set('amount')} inputMode="decimal" />
      </label>
      <label>Category
        <select value={form.category} onChange={set('category')}>
          {meta.categories[form.type].map((c) => <option key={c} value={c}>{label(c)}</option>)}
        </select>
      </label>
      <label>Date
        <input type="date" required value={form.date} onChange={set('date')} />
      </label>
      <label>Payment method (optional)
        <select value={form.payment_method} onChange={set('payment_method')}>
          <option value="">Not set</option>
          {meta.payment_methods.map((m) => <option key={m} value={m}>{label(m)}</option>)}
        </select>
      </label>
      <label>Repeats (note only)
        <select value={form.recurrence_hint} onChange={set('recurrence_hint')}>
          {meta.recurrence.map((r) => <option key={r} value={r}>{label(r)}</option>)}
        </select>
      </label>
      <label>Notes (optional)
        <input maxLength="500" value={form.notes} onChange={set('notes')} />
      </label>
      <div className="wide actions">
        <button className="primary" disabled={busy}>{busy ? 'Saving…' : editing ? 'Save changes' : `Add ${form.type}`}</button>
        {editing && <button type="button" onClick={onCancel}>Close</button>}
        {message.text && <span role="status" className={message.error ? 'error' : 'muted'}>{message.text}</span>}
      </div>
    </form>
  );
}
