import { useState, useEffect, useCallback } from 'react';
import { API_URL } from '../../../utils/constants.js';
import { isValidLettersName } from '../../../utils/validators.js';
import { useLanguage } from '../../../context/LanguageContext.jsx';

export default function TicketOfficerPanel({ token, onNotify }) {
  const { lang } = useLanguage();
  const am = lang === 'am';

  const [officers, setOfficers] = useState([]);
  const [form, setForm] = useState({ name: '', email: '', password: '' });
  const [createdInfo, setCreatedInfo] = useState(null);
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const loadOfficers = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/admin/officers?role=TicketOfficer`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) setOfficers(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error(e);
    }
  }, [token]);

  useEffect(() => {
    loadOfficers();
  }, [loadOfficers]);

  const authFetch = (path, options = {}) =>
    fetch(`${API_URL}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}), Authorization: `Bearer ${token}` },
    });

  const createOfficer = async (e) => {
    e.preventDefault();
    setErr('');
    setCreatedInfo(null);
    if (!isValidLettersName(form.name)) {
      setErr(am ? 'የቲኬት ኦፊሰር ስም ፊደላትን ብቻ መያዝ አለበት።' : 'Ticket Officer name must contain letters only.');
      return;
    }
    if (form.password.length < 6) {
      setErr(am ? 'መነሻ የይለፍ ቃል ቢያንስ 6 ፊደላት/ቁጥሮች መሆን አለበት።' : 'Initial password must be at least 6 characters.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/admin/officers', {
        method: 'POST',
        body: JSON.stringify({ ...form, role: 'TicketOfficer' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || (am ? 'የቲኬት ኦፊሰር መፍጠር አልተሳካም' : 'Failed to create Ticket Officer'));
      setCreatedInfo(data);
      setForm({ name: '', email: '', password: '' });
      if (data.emailStatus?.sent) {
        onNotify?.(am ? `የቲኬት ኦፊሰር ተጋብዟል! የማረጋገጫ ሊንክ ወደ ${data.officer?.email || 'Gmail'} ተልኳል።` : `Ticket Officer invited! Verification link delivered to ${data.officer?.email || 'Gmail'}.`);
      } else {
        onNotify?.(am ? `ኦፊሰሩ ተፈጥሯል፣ ነገር ግን Gmail አልተላከም (${data.emailStatus?.error || 'SMTP አልተዋቀረም'})` : `Ticket Officer created, but Gmail failed: ${data.emailStatus?.error || 'SMTP not configured'}`);
      }
      loadOfficers();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const updateOfficer = async (id, patch) => {
    const res = await authFetch(`/admin/officers/${id}`, { method: 'PUT', body: JSON.stringify(patch) });
    if (res.ok) {
      onNotify?.(am ? 'የቲኬት ኦፊሰር መረጃ ተዘምኗል።' : 'Ticket Officer updated.');
      loadOfficers();
    }
  };

  const resendVerify = async (id) => {
    const res = await authFetch(`/admin/officers/${id}/resend-verification`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      setCreatedInfo({ verificationLink: data.verificationLink, emailStatus: data.emailStatus, officer: { email: data.emailStatus?.to || 'Officer' } });
      onNotify?.(data.emailStatus?.sent
        ? (am ? 'የማረጋገጫ ኢሜይል በድጋሚ ተልኳል!' : 'Verification email resent!')
        : (am ? `ሊንኩ ተፈጥሯል፣ ግን Gmail አልተላከም (${data.emailStatus?.error || 'SMTP'})` : `Link generated, Gmail failed: ${data.emailStatus?.error || 'SMTP not configured'}`));
    }
  };

  return (
    <div className="admin-section">
      <h1>🎟️ {am ? 'የቲኬት ኦፊሰር አስተዳደር ፓነል' : 'Ticket Officer Management Panel'}</h1>

      {err && <div className="booking-error">{err}</div>}

      <form className="admin-form register-form" onSubmit={createOfficer}>
        <h3 className="form-section-title">{am ? 'የቲኬት ኦፊሰር መለያ ፍጠር' : 'Create Ticket Officer Account'}</h3>
        <p className="muted" style={{ fontSize: 13 }}>
          {am
            ? 'የቲኬት ኦፊሰሩን ሙሉ ስም፣ ኢሜይል እና መነሻ የይለፍ ቃል ያስገቡ። የማረጋገጫ ሊንክ ወደ Gmail ይላካል፤ ኦፊሰሩ የራሱን የተጠቃሚ ስምና የይለፍ ቃል ይፈጥራል እና እርስዎ አረጋግጠው ያነቁታል።'
            : 'Enter Full Name, Email Address, and an initial password. A verification email is sent automatically — no registration form is required, and first login requires changing the initial password.'}
        </p>
        <div className="form-grid">
          <div className="input-group">
            <label>{am ? 'ሙሉ ስም (ፊደላት ብቻ) *' : 'Full Name (Letters only) *'}</label>
            <input className="field" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </div>
          <div className="input-group">
            <label>{am ? 'ኢሜይል አድራሻ *' : 'Email Address *'}</label>
            <input type="email" className="field" value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} required />
          </div>
          <div className="input-group">
            <label>{am ? 'መነሻ የይለፍ ቃል *' : 'Initial Password *'}</label>
            <input type="text" className="field" placeholder={am ? 'ቢያንስ 6 ፊደላት' : 'Min 6 characters'} value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} required />
          </div>
        </div>
        <button type="submit" className="btn btn-primary submit-btn" disabled={saving}>
          {saving ? (am ? 'በመፍጠር ላይ...' : 'Creating...') : (am ? '+ ቲኬት ኦፊሰር ፍጠር እና ኢሜይል ላክ' : '+ Create Ticket Officer & Send Verification Email')}
        </button>

        {createdInfo && (
          <div className="admin-reply" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
            <div style={{
              padding: '8px 12px',
              borderRadius: 6,
              fontSize: 13,
              fontWeight: 600,
              background: createdInfo.emailStatus?.sent ? '#ecfdf5' : '#fef3c7',
              color: createdInfo.emailStatus?.sent ? '#065f46' : '#92400e',
              border: `1px solid ${createdInfo.emailStatus?.sent ? '#a7f3d0' : '#fde68a'}`,
            }}>
              {createdInfo.emailStatus?.sent
                ? (am ? `የGmail ግብዣ ወደ ${createdInfo.officer?.email || 'ተቀባይ'} ተልኳል።` : `Gmail invitation delivered to ${createdInfo.officer?.email || 'recipient'}.`)
                : (am ? `Gmail መላክ አልተሳካም (${createdInfo.emailStatus?.error || 'የGmail ቅንብርን ያስተካክሉ'})። ከታች ያለውን ሊንክ ያጋሩ:` : `Gmail delivery failed (${createdInfo.emailStatus?.error || 'Gmail SMTP not configured in Gmail Settings tab'}). Share the link below or configure Gmail Settings first.`)}
            </div>
            <div><b>{am ? 'የግብዣ / ማረጋገጫ ሊንክ:' : 'Invitation / Verification Link:'}</b> <a href={createdInfo.verificationLink} target="_blank" rel="noreferrer">{createdInfo.verificationLink}</a></div>
            {createdInfo.initialPassword && <div><b>{am ? 'ጊዜያዊ የይለፍ ቃል:' : 'Temporary Initial Password:'}</b> <code>{createdInfo.initialPassword}</code></div>}
          </div>
        )}
      </form>

      <div className="tw card" style={{ padding: 0 }}>
        <table>
          <thead>
            <tr>
              <th>{am ? 'ስም / መለያ' : 'Name'}</th>
              <th>{am ? 'ኢሜይል' : 'Email'}</th>
              <th>{am ? 'ሁኔታ' : 'Status'}</th>
              <th>{am ? 'ተግባር' : 'Action'}</th>
            </tr>
          </thead>
          <tbody>
            {officers.length === 0 ? (
              <tr><td colSpan="4">{am ? 'እስካሁን የተፈጠረ የቲኬት ኦፊሰር የለም።' : 'No Ticket Officers created yet.'}</td></tr>
            ) : (
              officers.map((o) => (
                <tr key={o._id}>
                  <td>
                    <b>{o.name}</b>
                    <div style={{ fontSize: 12, color: 'var(--mfg)' }}>
                      {o.username ? <>{am ? 'መለያ:' : 'Username:'} <code>@{o.username}</code></> : (am ? 'መለያ: ገና አልተዘጋጀም' : 'Username: not set yet')}
                    </div>
                  </td>
                  <td>{o.email}</td>
                  <td>
                    <span className={`st ${o.status === 'Active' ? 'Confirmed' : (o.status === 'PendingVerification' || o.status === 'PendingReview') ? 'Pending' : 'Cancelled'}`}>
                      {o.status === 'PendingReview' ? (am ? 'ማረጋገጫ ይጠብቃል' : 'Pending Cross-Check') : o.status}
                    </span>
                    {o.status === 'PendingReview' && (
                      <div style={{ fontSize: 11, color: '#0369a1', marginTop: 4 }}>{am ? 'መለያ ተልኳል — አረጋግጠው ያንቁ' : 'Credentials submitted — verify & activate'}</div>
                    )}
                    {o.mustChangePassword && <div style={{ fontSize: 11, color: '#d97706', marginTop: 4 }}>{am ? 'መነሻ የይለፍ ቃል መቀየር አለበት' : 'Must change initial password'}</div>}
                  </td>
                  <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {!o.isVerified && (
                      <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => resendVerify(o._id)}>
                        {am ? 'ሊንክ በድጋሚ ላክ' : 'Resend Link'}
                      </button>
                    )}
                    {o.status === 'PendingReview' ? (
                      <button type="button" className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => updateOfficer(o._id, { status: 'Active' })}>
                        {am ? 'አረጋግጥ እና አንቃ' : 'Cross-Check & Activate'}
                      </button>
                    ) : (
                      <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => updateOfficer(o._id, { status: o.status === 'Active' ? 'Suspended' : 'Active' })}>
                        {o.status === 'Active' ? (am ? 'አግድ' : 'Suspend') : (am ? 'አንቃ' : 'Activate')}
                      </button>
                    )}
                    <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => authFetch(`/admin/officers/${o._id}`, { method: 'DELETE' }).then(loadOfficers)}>
                      {am ? 'ሰርዝ' : 'Delete'}
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
