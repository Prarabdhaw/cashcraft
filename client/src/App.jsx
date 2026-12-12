import { useEffect, useState } from 'react';
import { NavLink, Navigate, Route, Routes } from 'react-router-dom';
import { api } from './api.js';
import AddEntry from './pages/AddEntry.jsx';
import Dashboard from './pages/Dashboard.jsx';
import Insights from './pages/Insights.jsx';
import Login from './pages/Login.jsx';

export default function App() {
  const [user, setUser] = useState(undefined); // undefined = still checking
  const [meta, setMeta] = useState(null);
  const [error, setError] = useState('');
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    const timer = setTimeout(() => setSlow(true), 4000);
    api('/auth/me')
      .then((d) => setUser(d.user))
      .catch((e) => { if (e.status !== 401) setError(e.message); setUser(null); })
      .finally(() => clearTimeout(timer));
    const expired = () => setUser(null);
    window.addEventListener('session-expired', expired);
    return () => { clearTimeout(timer); window.removeEventListener('session-expired', expired); };
  }, []);

  useEffect(() => {
    if (user) api('/transactions/meta').then(setMeta).catch((e) => setError(e.message));
  }, [user]);

  async function signOut() {
    try {
      await api('/auth/logout', { method: 'POST' });
      window.google?.accounts.id.disableAutoSelect();
      setUser(null);
      setMeta(null);
    } catch (e) { setError(e.message); }
  }

  if (user === undefined) {
    return <p className="center muted">{slow ? 'Waking the free server. This can take about a minute…' : 'Loading…'}</p>;
  }
  if (!user) return <Login onLogin={(u) => { setError(''); setUser(u); }} serverError={error} />;

  return (
    <>
      <header>
        <strong>CashCraft</strong>
        <nav>
          <NavLink to="/" end>Dashboard</NavLink>
          <NavLink to="/add">Add entry</NavLink>
          <NavLink to="/insights">Savings insights</NavLink>
        </nav>
        <div className="who">
          {user.avatar_url && <img src={user.avatar_url} alt="" referrerPolicy="no-referrer" />}
          <span>{user.name}</span>
          <button onClick={signOut}>Sign out</button>
        </div>
      </header>
      <main>
        {error && <p className="error" role="alert">{error}</p>}
        {!meta ? <p className="muted">Loading…</p> : (
          <Routes>
            <Route path="/" element={<Dashboard meta={meta} />} />
            <Route path="/add" element={<AddEntry meta={meta} />} />
            <Route path="/insights" element={<Insights />} />
            <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        )}
      </main>
    </>
  );
}
