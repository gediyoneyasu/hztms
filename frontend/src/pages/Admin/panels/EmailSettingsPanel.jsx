import { useState, useEffect } from 'react';
import { API_URL } from '../../../utils/constants.js';

export default function EmailSettingsPanel({ token, onNotify }) {
  const authFetch = async (path, options = {}) => {
    const res = await fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
        Authorization: `Bearer ${token}`,
      },
    });
    const data = await res.json();
    if (!res.ok) throw new Error(data.message || 'Request failed');
    return data;
  };
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [statusMsg, setStatusMsg] = useState(null);
  const [configured, setConfigured] = useState(false);
  const [hasPassword, setHasPassword] = useState(false);
  const [testRecipient, setTestRecipient] = useState('');
  const [form, setForm] = useState({
    smtpUser: '',
    smtpPass: '',
    smtpHost: 'smtp.gmail.com',
    smtpPort: 587,
    fromName: 'HZTMS Transport System',
  });

  const loadConfig = async () => {
    setLoading(true);
    try {
      const data = await authFetch('/admin/email-config');
      setConfigured(Boolean(data.configured));
      setHasPassword(Boolean(data.hasPassword));
      setForm({
        smtpUser: data.smtpUser || '',
        smtpPass: '',
        smtpHost: data.smtpHost || 'smtp.gmail.com',
        smtpPort: data.smtpPort || 587,
        fromName: data.fromName || 'HZTMS Transport System',
      });
      if (!testRecipient && data.smtpUser) {
        setTestRecipient(data.smtpUser);
      }
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to load email settings.' });
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadConfig();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    setStatusMsg(null);
    try {
      const data = await authFetch('/admin/email-config', {
        method: 'PUT',
        body: JSON.stringify(form),
      });
      setStatusMsg({ type: 'success', text: data.message || 'Gmail SMTP settings saved successfully.' });
      onNotify?.('Gmail / SMTP settings saved!');
      await loadConfig();
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Failed to save email settings.' });
    } finally {
      setSaving(false);
    }
  };

  const handleTest = async (e) => {
    e.preventDefault();
    if (!testRecipient.trim()) return;
    setTesting(true);
    setStatusMsg(null);
    try {
      const data = await authFetch('/admin/email-config/test', {
        method: 'POST',
        body: JSON.stringify({ to: testRecipient.trim() }),
      });
      setStatusMsg({ type: 'success', text: data.message || `Test email delivered to ${testRecipient}!` });
      onNotify?.(`Test email sent to ${testRecipient}`);
    } catch (err) {
      setStatusMsg({ type: 'error', text: err.message || 'Test email delivery failed.' });
    } finally {
      setTesting(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
      <div className="card" style={{ padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 12 }}>
          <div>
            <h3 style={{ margin: 0 }}>Gmail / Email Delivery Settings</h3>
            <p className="muted" style={{ fontSize: 13, margin: '4px 0 0' }}>
              Configure a Gmail account and 16-character Google App Password so invitation links and activation confirmations deliver directly to Drivers and Officers.
            </p>
          </div>
          <span
            style={{
              padding: '5px 12px',
              borderRadius: 999,
              fontSize: 12,
              fontWeight: 700,
              background: configured ? '#dcfce7' : '#fef3c7',
              color: configured ? '#166534' : '#92400e',
            }}
          >
            {configured ? 'Gmail SMTP Configured' : 'Not Configured (Simulated Only)'}
          </span>
        </div>

        <div style={{ padding: '12px 14px', borderRadius: 8, background: '#f8fafc', border: '1px solid #e2e8f0', fontSize: 13, lineHeight: 1.6, marginBottom: 16 }}>
          <b>How to get a Gmail App Password:</b>
          <ol style={{ margin: '6px 0 0', paddingLeft: 20 }}>
            <li>Open your Google Account → <b>Security</b> → enable <b>2-Step Verification</b>.</li>
            <li>Go to <b>App passwords</b>, create a password for &ldquo;HZTMS Mail&rdquo;.</li>
            <li>Paste your Gmail address and the 16-character App Password below and click <b>Save Settings</b>.</li>
          </ol>
        </div>

        {statusMsg && (
          <div
            style={{
              padding: '10px 14px',
              borderRadius: 8,
              marginBottom: 14,
              fontSize: 13.5,
              background: statusMsg.type === 'success' ? '#ecfdf5' : '#fef2f2',
              color: statusMsg.type === 'success' ? '#065f46' : '#991b1b',
              border: `1px solid ${statusMsg.type === 'success' ? '#a7f3d0' : '#fecaca'}`,
            }}
          >
            {statusMsg.text}
          </div>
        )}

        {loading ? (
          <p className="muted">Loading email settings...</p>
        ) : (
          <form onSubmit={handleSave} style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', gap: 14 }}>
            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Gmail Address / SMTP User *</label>
              <input
                type="email"
                className="field"
                placeholder="youraccount@gmail.com"
                value={form.smtpUser}
                onChange={(e) => setForm({ ...form, smtpUser: e.target.value })}
                required
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>
                Gmail App Password {hasPassword ? '(leave blank to keep current)' : '*'}
              </label>
              <input
                type="password"
                className="field"
                placeholder={hasPassword ? '••••••••••••' : '16-character App Password'}
                value={form.smtpPass}
                onChange={(e) => setForm({ ...form, smtpPass: e.target.value })}
                required={!hasPassword}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Sender Display Name</label>
              <input
                type="text"
                className="field"
                value={form.fromName}
                onChange={(e) => setForm({ ...form, fromName: e.target.value })}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>SMTP Host</label>
              <input
                type="text"
                className="field"
                value={form.smtpHost}
                onChange={(e) => setForm({ ...form, smtpHost: e.target.value })}
              />
            </div>

            <div>
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>SMTP Port</label>
              <input
                type="number"
                className="field"
                value={form.smtpPort}
                onChange={(e) => setForm({ ...form, smtpPort: Number(e.target.value) || 587 })}
              />
            </div>

            <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="submit" className="btn btn-primary" disabled={saving}>
                {saving ? 'Saving...' : 'Save Gmail Settings'}
              </button>
            </div>
          </form>
        )}
      </div>

      <div className="card" style={{ padding: 20 }}>
        <h4 style={{ margin: '0 0 8px' }}>Send Live Test Email</h4>
        <p className="muted" style={{ fontSize: 13, margin: '0 0 12px' }}>
          Verify that Gmail actually delivers invitation emails before inviting Drivers or Officers.
        </p>
        <form onSubmit={handleTest} style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <input
            type="email"
            className="field"
            style={{ flex: '1 1 260px' }}
            placeholder="recipient@gmail.com"
            value={testRecipient}
            onChange={(e) => setTestRecipient(e.target.value)}
            required
          />
          <button type="submit" className="btn btn-outline" disabled={testing || !configured}>
            {testing ? 'Sending...' : 'Send Test Email'}
          </button>
        </form>
      </div>
    </div>
  );
}
