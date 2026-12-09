import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { API_URL } from '../../utils/constants.js';
import { isValidLettersName, isValidPhone } from '../../utils/validators.js';
import './Auth.css';

export default function DriverRegister() {
  const { token } = useParams();
  const [loadingInvite, setLoadingInvite] = useState(true);
  const [inviteError, setInviteError] = useState('');
  const [form, setForm] = useState({
    fullName: '',
    username: '',
    phone: '',
    email: '',
    licenseNumber: '',
    address: '',
    password: '',
    confirmPassword: '',
  });
  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState('');
  const [result, setResult] = useState(null); // { approved, pendingReview, message }

  useEffect(() => {
    fetch(`${API_URL}/auth/driver-invite/${encodeURIComponent(token)}`)
      .then(async (res) => {
        const data = await res.json();
        if (!res.ok) throw new Error(data.message || 'Invalid invitation link');
        setForm((prev) => ({ ...prev, email: data.email || '' }));
      })
      .catch((err) => setInviteError(err.message))
      .finally(() => setLoadingInvite(false));
  }, [token]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setFormError('');

    if (!isValidLettersName(form.fullName)) {
      setFormError('Full Name must contain letters only (no numbers).');
      return;
    }
    if (!isValidPhone(form.phone)) {
      setFormError('Phone Number must be a valid numeric phone number.');
      return;
    }
    if (!form.licenseNumber.trim() || !form.address.trim()) {
      setFormError('Driver License Number and Address are required.');
      return;
    }
    if (form.password.length < 6) {
      setFormError('Password must be at least 6 characters.');
      return;
    }
    if (form.password !== form.confirmPassword) {
      setFormError('Passwords do not match.');
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/auth/driver-invite/${encodeURIComponent(token)}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: form.fullName,
          username: form.username.trim(),
          phone: form.phone,
          email: form.email,
          licenseNumber: form.licenseNumber,
          address: form.address,
          password: form.password,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Registration failed');
      setResult(data);
    } catch (err) {
      setFormError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  if (loadingInvite) {
    return <div className="wrap s" style={{ textAlign: 'center' }}>Loading invitation...</div>;
  }

  if (inviteError) {
    return (
      <div className="wrap s" style={{ maxWidth: 520, margin: '40px auto' }}>
        <div className="card" style={{ padding: 32, textAlign: 'center' }}>
          <h2 style={{ color: '#dc2626', marginBottom: 10 }}>Invalid Invitation</h2>
          <p className="muted" style={{ marginBottom: 20 }}>{inviteError}</p>
          <Link to="/" className="btn btn-outline">Return Home</Link>
        </div>
      </div>
    );
  }

  if (result) {
    return (
      <div className="wrap s" style={{ maxWidth: 560, margin: '40px auto' }}>
        <div className="card" style={{ padding: 36, textAlign: 'center' }}>
          <div style={{ fontSize: 48, marginBottom: 12 }}>
            {result.approved ? '✅' : '⏳'}
          </div>
          <h2 style={{ color: result.approved ? '#16a34a' : '#d97706', marginBottom: 10 }}>
            {result.approved ? 'Registration Automatically Approved!' : 'Pending Admin Review'}
          </h2>
          <p className="muted" style={{ marginBottom: 24 }}>{result.message}</p>
          <Link to="/auth" className="btn btn-primary">
            {result.approved ? 'Log in to Driver Dashboard →' : 'Go to Login Page'}
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap s auth-wrap">
      <div className="card auth-card" style={{ maxWidth: 540 }}>
        <h2>🚌 Driver Invitation Registration</h2>
        <p className="muted" style={{ fontSize: 13.5, marginTop: 4 }}>
          Enter your details exactly as provided to the HZTMS Administration. Your Full Name and Driver’s License Number will be verified automatically.
        </p>

        {formError && <div className="auth-error">{formError}</div>}

        <form onSubmit={handleSubmit} className="auth-form">
          <div>
            <label>1. Full Name (Letters only) *</label>
            <input
              type="text"
              className="field"
              value={form.fullName}
              onChange={(e) => setForm({ ...form, fullName: e.target.value })}
              required
            />
          </div>
          <div>
            <label>2. Phone Number *</label>
            <input
              type="tel"
              className="field"
              placeholder="09xxxxxxxx"
              value={form.phone}
              onChange={(e) => setForm({ ...form, phone: e.target.value })}
              required
            />
          </div>
          <div>
            <label>3. Email Address *</label>
            <input
              type="email"
              className="field"
              value={form.email}
              onChange={(e) => setForm({ ...form, email: e.target.value })}
              required
            />
          </div>
          <div>
            <label>4. Driver&apos;s License Number *</label>
            <input
              type="text"
              className="field"
              value={form.licenseNumber}
              onChange={(e) => setForm({ ...form, licenseNumber: e.target.value })}
              required
            />
          </div>
          <div>
            <label>5. Address *</label>
            <input
              type="text"
              className="field"
              value={form.address}
              onChange={(e) => setForm({ ...form, address: e.target.value })}
              required
            />
          </div>
          <div>
            <label>6. Choose Username (for login) *</label>
            <input
              type="text"
              className="field"
              placeholder="e.g. dawit.driver"
              value={form.username}
              onChange={(e) => setForm({ ...form, username: e.target.value })}
              required
            />
          </div>
          <div>
            <label>7. Password (min 6 characters) *</label>
            <input
              type="password"
              className="field"
              value={form.password}
              onChange={(e) => setForm({ ...form, password: e.target.value })}
              required
            />
          </div>
          <div>
            <label>8. Confirm Password *</label>
            <input
              type="password"
              className="field"
              value={form.confirmPassword}
              onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })}
              required
            />
          </div>
          <button type="submit" className="btn btn-primary auth-btn" disabled={submitting}>
            {submitting ? 'Verifying & Submitting...' : 'Submit Registration'}
          </button>
        </form>
      </div>
    </div>
  );
}
