import { useState } from 'react';
import { Link } from 'react-router-dom';
import { KeyRound, Mail, ArrowLeft } from 'lucide-react';
import { API_URL } from '../../utils/constants.js';
import './Auth.css';

export default function ForgotPassword() {
  const [email, setEmail] = useState('');
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setMessage('');
    setLoading(true);
    try {
      const res = await fetch(`${API_URL}/auth/forgot-password`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: email.trim() }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Could not process request.');
      setMessage(data.message || 'If an account exists, a password reset link has been sent.');
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="wrap s auth-wrap">
      <div className="card auth-card">
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 6 }}>
          <KeyRound size={24} />
          <h2 style={{ margin: 0 }}>Forgot Password</h2>
        </div>
        <p className="muted" style={{ fontSize: 13, marginBottom: 16 }}>
          Enter your registered email address and we will send you a 15-minute password reset link.
        </p>

        {error && <div className="auth-error">{error}</div>}
        {message && (
          <div style={{ padding: '12px 14px', borderRadius: 10, background: '#f0fdf4', border: '1px solid #86efac', color: '#166534', fontSize: 13, marginBottom: 14 }}>
            {message}
          </div>
        )}

        <form onSubmit={handleSubmit} className="auth-form">
          <div>
            <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
              <Mail size={15} /> Registered Email Address
            </label>
            <input
              type="email"
              className="field"
              placeholder="name@example.com"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary auth-btn" disabled={loading}>
            {loading ? 'Sending...' : 'Send Reset Link'}
          </button>
        </form>

        <p className="auth-toggle" style={{ marginTop: 18 }}>
          <Link to="/auth" style={{ display: 'inline-flex', alignItems: 'center', gap: 6 }}>
            <ArrowLeft size={15} /> Back to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
