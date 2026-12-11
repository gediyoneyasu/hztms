import { useEffect, useRef, useState } from 'react';
import { API_URL } from '../../utils/constants.js';

export default function GoogleSignInButton({ onSuccess, onError, label = 'Continue with Google' }) {
  const btnRef = useRef(null);
  const [gsiReady, setGsiReady] = useState(false);
  const [busy, setBusy] = useState(false);
  const [clientId, setClientId] = useState(import.meta.env.VITE_GOOGLE_CLIENT_ID || '');

  useEffect(() => {
    if (clientId) return;
    fetch(`${API_URL}/auth/google-config`)
      .then((r) => (r.ok ? r.json() : null))
      .then((d) => {
        if (d?.clientId) setClientId(d.clientId);
      })
      .catch(() => {});
  }, [clientId]);

  useEffect(() => {
    if (!clientId) return;

    const initGsi = () => {
      if (!window.google?.accounts?.id || !btnRef.current) return;
      window.google.accounts.id.initialize({
        client_id: clientId,
        callback: async (response) => {
          if (!response?.credential) {
            onError?.('Google sign-in was cancelled.');
            return;
          }
          setBusy(true);
          try {
            const res = await fetch(`${API_URL}/auth/google`, {
              method: 'POST',
              headers: { 'Content-Type': 'application/json' },
              body: JSON.stringify({ idToken: response.credential }),
            });
            const data = await res.json();
            if (!res.ok) throw new Error(data.message || 'Google authentication failed.');
            onSuccess?.(data);
          } catch (err) {
            onError?.(err.message);
          } finally {
            setBusy(false);
          }
        },
      });
      btnRef.current.innerHTML = '';
      window.google.accounts.id.renderButton(btnRef.current, {
        theme: 'outline',
        size: 'large',
        width: '100%',
        text: 'continue_with',
      });
      setGsiReady(true);
    };

    if (window.google?.accounts?.id) {
      initGsi();
      return;
    }

    const existing = document.querySelector('script[src="https://accounts.google.com/gsi/client"]');
    if (existing) {
      existing.addEventListener('load', initGsi);
      return () => existing.removeEventListener('load', initGsi);
    }

    const script = document.createElement('script');
    script.src = 'https://accounts.google.com/gsi/client';
    script.async = true;
    script.defer = true;
    script.onload = initGsi;
    document.body.appendChild(script);
  }, [clientId, onSuccess, onError]);

  if (!clientId) {
    return (
      <button
        type="button"
        className="btn btn-outline auth-btn"
        style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 10, width: '100%' }}
        onClick={() => onError?.('Google OAuth is not configured yet (set VITE_GOOGLE_CLIENT_ID in frontend .env).')}
      >
        <GoogleLogo />
        <span>{label}</span>
      </button>
    );
  }

  return (
    <div style={{ width: '100%', opacity: busy ? 0.6 : 1, pointerEvents: busy ? 'none' : 'auto' }}>
      <div ref={btnRef} style={{ display: 'flex', justifyContent: 'center', minHeight: 42 }} />
      {!gsiReady && (
        <div className="muted" style={{ fontSize: 12, textAlign: 'center', marginTop: 4 }}>
          Loading Google Sign-In...
        </div>
      )}
    </div>
  );
}

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" aria-hidden="true">
      <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z" />
      <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z" />
      <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z" />
      <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z" />
    </svg>
  );
}
