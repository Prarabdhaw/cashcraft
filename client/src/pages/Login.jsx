import { useEffect, useRef, useState } from 'react';
import { api } from '../api.js';

const CLIENT_ID = import.meta.env.VITE_GOOGLE_CLIENT_ID;

let googleScript; // load once, even if the component mounts twice
function loadGoogle() {
  googleScript ??= new Promise((resolve, reject) => {
    if (window.google?.accounts) return resolve();
    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.onload = resolve;
    script.onerror = () => {
      script.remove();
      googleScript = undefined;
      reject(new Error('Could not load Google sign-in'));
    };
    document.head.appendChild(script);
  });
  return googleScript;
}

export default function Login({ onLogin, serverError }) {
  const button = useRef(null);
  const [error, setError] = useState(serverError);

  useEffect(() => {
    if (!CLIENT_ID) { setError('VITE_GOOGLE_CLIENT_ID is not set'); return; }
    let live = true;
    loadGoogle().then(() => {
      if (!live) return; // StrictMode runs effects twice; render the button once
      window.google.accounts.id.initialize({
        client_id: CLIENT_ID,
        callback: async ({ credential }) => {
          try {
            const { user } = await api('/auth/google', { method: 'POST', body: { credential } });
            onLogin(user);
          } catch (e) { setError(e.message); }
        },
      });
      window.google.accounts.id.renderButton(button.current, { theme: 'outline', size: 'large', width: 260 });
    }).catch((e) => setError(e.message));
    return () => { live = false; };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <div className="center">
      <div className="card login">
        <h1>CashCraft</h1>
        <p className="muted">Record income and spending, see where it goes, and find what to cut.</p>
        <div ref={button} />
        {error && <p className="error" role="alert">{error}</p>}
      </div>
    </div>
  );
}
