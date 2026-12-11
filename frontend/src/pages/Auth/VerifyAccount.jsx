import { useState, useEffect } from 'react';
import { useParams, useSearchParams, Link } from 'react-router-dom';
import { API_URL } from '../../utils/constants';
import './Auth.css';

export default function VerifyAccount() {
  const { token: paramToken } = useParams();
  const [searchParams] = useSearchParams();
  const token = paramToken || searchParams.get('token') || '';
  const [loading, setLoading] = useState(true);
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [completed, setCompleted] = useState(null);
  const [form, setForm] = useState({
    username: '',
    password: '',
    confirmPassword: '',
  });

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await fetch(`${API_URL}/auth/verify-email/${token}`);
        const data = await res.json();
        if (!active) return;
        if (!res.ok) {
          setError(data.message || 'Verification link is invalid or has expired.');
        } else {
          setInfo(data);
        }
      } catch {
        if (active) setError('Network error while checking verification link.');
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    const username = form.username.trim();
    if (!username || username.length < 3) {
      setError('Username must be at least 3 characters.');
      return;
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(username)) {
      setError('Username may only contain letters, numbers, dots, underscores, or hyphens.');
      return;
    }
    if (!form.password || form.password.length < 6) {
      setError('Password must be at least 6 characters.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/auth/verify-email/${token}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password: form.password }),
      });
      const data = await res.json();
      if (!res.ok) {
        setError(data.message || 'Could not complete account setup.');
        return;
      }
      setCompleted(data);
    } catch {
      setError('Network error while submitting your credentials.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="wrap s auth-wrap">
      <div className="card auth-card" style={{ maxWidth: 480 }}>
        <h2>Account Verification</h2>

        {loading && (
          <p className="muted" style={{ marginTop: 12 }}>Validating your verification link...</p>
        )}

        {!loading && info?.verified && !info?.requiresCredentialSetup && (
          <div style={{ padding: '14px 16px', borderRadius: 10, background: '#ecfdf5', color: '#065f46', margin: '14px 0 16px', border: '1px solid #a7f3d0' }}>
            <strong>Email Verified!</strong>
            <p style={{ margin: '6px 0 12px', fontSize: 14 }}>
              {info.message || 'Your passenger account is now active. You can sign in.'}
            </p>
            <Link to="/auth" className="btn btn-primary auth-btn">
              Sign In Now
            </Link>
          </div>
        )}

        {!loading && error && !info && (
          <div>
            <div className="auth-error" style={{ marginBottom: 16 }}>
              {error}
            </div>
            <Link to="/auth" className="btn btn-primary auth-btn">
              Back to Sign In
            </Link>
          </div>
        )}

        {!loading && completed && (
          <div>
            <div style={{ padding: '14px 16px', borderRadius: 10, background: '#ecfdf5', color: '#065f46', margin: '14px 0 16px', border: '1px solid #a7f3d0' }}>
              <strong>Credentials Submitted!</strong>
              <p style={{ margin: '6px 0 0', fontSize: 14 }}>
                {completed.message || 'Your username and password have been saved. Admin will cross-check your credentials and activate your account.'}
              </p>
            </div>
            <div style={{ fontSize: 14, marginBottom: 18, lineHeight: 1.7 }}>
              <div><b>Name:</b> {completed.name}</div>
              <div><b>Username:</b> <code>{completed.username}</code></div>
              <div><b>Email:</b> {completed.email}</div>
              <div><b>Role:</b> {completed.role}</div>
              <div><b>Status:</b> Pending Admin Cross-Check & Activation</div>
            </div>
            <Link to="/auth" className="btn btn-primary auth-btn">
              Go to Sign In
            </Link>
          </div>
        )}

        {!loading && info && !completed && !info.requiresCredentialSetup && (
          <div>
            <div style={{ padding: '14px 16px', borderRadius: 10, background: '#eff6ff', color: '#1e3a8a', margin: '14px 0 16px', border: '1px solid #bfdbfe' }}>
              {info.message || 'Your account setup has already been submitted.'}
            </div>
            <Link to="/auth" className="btn btn-primary auth-btn">
              Go to Sign In
            </Link>
          </div>
        )}

        {!loading && info && !completed && info.requiresCredentialSetup && (
          <form onSubmit={handleSubmit} className="auth-form">
            <p className="muted" style={{ fontSize: 13.5, margin: 0 }}>
              Verify your invitation details below and create your own username and password. Admin will cross-check and activate your account.
            </p>

            <div style={{ padding: '12px 14px', borderRadius: 8, background: 'var(--bg-soft, #f8fafc)', border: '1px solid var(--border, #e2e8f0)', fontSize: 14, lineHeight: 1.6 }}>
              <div><b>Full Name:</b> {info.name}</div>
              <div><b>Email:</b> {info.email}</div>
              <div><b>Assigned Role:</b> {info.role}</div>
            </div>

            {error && (
              <div className="auth-error" style={{ marginTop: 0 }}>
                {error}
              </div>
            )}

            <div>
              <label>Choose Username *</label>
              <input
                type="text"
                className="field"
                placeholder="e.g. abebe.officer"
                value={form.username}
                onChange={(e) => setForm({ ...form, username: e.target.value })}
                required
              />
            </div>

            <div>
              <label>Create Password *</label>
              <input
                type="password"
                className="field"
                placeholder="At least 6 characters"
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                required
              />
            </div>

            <div>
              <label>Confirm Password *</label>
              <input
                type="password"
                className="field"
                placeholder="Re-enter password"
                value={form.confirmPassword}
                onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
                required
              />
            </div>

            <button type="submit" className="btn btn-primary auth-btn" disabled={submitting}>
              {submitting ? 'Submitting...' : 'Save Credentials & Request Activation'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
