import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL } from '../../utils/constants.js';
import { uploadImage } from '../../services/uploadService.js';
import './Complaints.css';

const CATEGORIES = [
  { en: 'Driver behavior', am: 'የሹፌር ባህሪ' },
  { en: 'Conductor behavior', am: 'የረዳት ባህሪ' },
  { en: 'Bus condition', am: 'የአውቶቡስ ሁኔታ' },
  { en: 'Late departure', am: 'የመነሻ ሰዓት መዘግየት' },
  { en: 'Trip cancellation', am: 'የጉዞ መሰረዝ' },
  { en: 'Ticket booking problems', am: 'የቲኬት ቦታ ማስያዝ ችግር' },
  { en: 'Payment problems', am: 'የክፍያ ችግር' },
  { en: 'Lost belongings', am: 'የጠፋ እቃ' },
  { en: 'Other', am: 'ሌላ' },
];

export default function Complaints() {
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const [step, setStep] = useState(1);
  const [ticketId, setTicketId] = useState('');
  const [error, setError] = useState('');
  const [success, setSuccess] = useState(false);
  const [saving, setSaving] = useState(false);
  const [image, setImage] = useState(null);

  const [form, setForm] = useState({
    category: 'Driver behavior',
    subject: '',
    description: '',
    travelDate: '',
    busPlate: '',
    contactPhone: user?.phone || '',
  });

  const verifyTicket = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/bookings/verify/${ticketId}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Ticket not found');
      setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const submitComplaint = async (e) => {
    e.preventDefault();
    setSaving(true);
    setError('');
    try {
      let imageUrl = '';
      if (image) imageUrl = await uploadImage(image);

      const res = await fetch(`${API_URL}/complaints`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({
          ...form,
          bookingId: ticketId,
          userEmail: user.email,
          imageUrl,
        }),
      });

      if (!res.ok) throw new Error('Failed to submit complaint');
      setSuccess(true);
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  if (success) {
    return (
      <div className="wrap s" style={{ textAlign: 'center', padding: '80px 20px' }}>
        <h2 style={{ color: '#22c55e', marginBottom: '16px' }}>✅ {t('cmpSuccessTitle')}</h2>
        <p className="muted" style={{ maxWidth: 520, margin: '0 auto 24px' }}>{t('cmpSuccessDesc')}</p>
        <div style={{ display: 'flex', gap: 12, justifyContent: 'center', flexWrap: 'wrap' }}>
          <Link to="/notifications" className="btn btn-primary">{t('cmpGoNotif')}</Link>
          <Link to="/dashboard" className="btn btn-outline">{t('cmpGoDash')}</Link>
        </div>
      </div>
    );
  }

  return (
    <div className="wrap s cmp-page">
      <div className="banner" style={{ borderRadius: '16px', marginBottom: '30px' }}>
        <div className="wrap">
          <h1>{t('cmpTitle')}</h1>
          <p>{t('cmpSub')}</p>
        </div>
      </div>

      {error && <div className="alert-error" style={{ marginBottom: '20px' }}>{error}</div>}

      {!user?.token ? (
        <div className="verify-card" style={{ textAlign: 'center' }}>
          <h3 style={{ marginBottom: '12px' }}>🔒 {lang === 'am' ? 'ቅሬታ ለማቅረብ መግባት ያስፈልጋል' : 'Sign In Required to Submit a Complaint'}</h3>
          <p className="muted" style={{ marginBottom: '20px' }}>
            {lang === 'am'
              ? 'ቲኬትዎን ለማረጋገጥ እና ቅሬታ ለማስገባት እባክዎ በቅድሚያ ይግቡ ወይም እንደ ተሳፋሪ ይመዝገቡ።'
              : 'You can view our complaint service here, but you must sign in or register as a passenger before verifying your ticket or submitting a complaint.'}
          </p>
          <Link to="/auth?redirect=/complaints" className="btn btn-primary">
            {lang === 'am' ? 'ይግቡ / ይመዝገቡ' : 'Sign In / Register'}
          </Link>
        </div>
      ) : step === 1 && (
        <div className="verify-card">
          <h3 style={{ marginBottom: '14px' }}>{t('cmpVerifyTitle')}</h3>
          <p className="muted" style={{ marginBottom: '20px' }}>{t('cmpVerifySub')}</p>
          <form onSubmit={verifyTicket} className="verify-form">
            <input
              className="field"
              placeholder="HZ-XXXXXX"
              value={ticketId}
              onChange={(e) => setTicketId(e.target.value.toUpperCase())}
              required
            />
            <button className="btn btn-primary" type="submit" disabled={saving}>
              {saving ? t('cmpChecking') : t('cmpVerifyBtn')}
            </button>
          </form>
        </div>
      )}

      {user?.token && step === 2 && (
        <form className="card register-form" onSubmit={submitComplaint}>
          <h3 className="form-section-title">{t('cmpDetailsTitle')}</h3>
          <div className="form-grid">
            <div className="input-group">
              <label>{t('cmpTicketId')}</label>
              <input className="field" value={ticketId} disabled />
            </div>
            <div className="input-group">
              <label>{t('cmpCategory')}</label>
              <select
                className="field"
                value={form.category}
                onChange={(e) => setForm({ ...form, category: e.target.value })}
              >
                {CATEGORIES.map((c) => (
                  <option key={c.en} value={c.en}>
                    {lang === 'am' ? c.am : c.en}
                  </option>
                ))}
              </select>
            </div>
            <div className="input-group" style={{ gridColumn: '1 / -1' }}>
              <label>{t('cmpSubject')}</label>
              <input
                className="field"
                placeholder={lang === 'am' ? 'የችግሩ አጭር ማጠቃለያ' : 'Brief summary of the issue'}
                value={form.subject}
                onChange={(e) => setForm({ ...form, subject: e.target.value })}
                required
              />
            </div>
            <div className="input-group" style={{ gridColumn: '1 / -1' }}>
              <label>{t('cmpDesc')}</label>
              <textarea
                className="field"
                rows="4"
                placeholder={lang === 'am' ? 'የተፈጠረውን ሁኔታ በዝርዝር ይጻፉ...' : 'Explain what happened...'}
                value={form.description}
                onChange={(e) => setForm({ ...form, description: e.target.value })}
                required
              />
            </div>
            <div className="input-group">
              <label>{t('cmpTravelDate')}</label>
              <input
                className="field"
                type="date"
                value={form.travelDate}
                onChange={(e) => setForm({ ...form, travelDate: e.target.value })}
                required
              />
            </div>
            <div className="input-group">
              <label>{t('cmpPhone')}</label>
              <input
                className="field"
                value={form.contactPhone}
                onChange={(e) => setForm({ ...form, contactPhone: e.target.value })}
                required
              />
            </div>
            <div className="input-group" style={{ gridColumn: '1 / -1' }}>
              <label>{t('cmpEvidence')}</label>
              <input
                className="field"
                type="file"
                accept="image/*"
                onChange={(e) => setImage(e.target.files?.[0] || null)}
              />
            </div>
          </div>
          <button className="btn btn-primary submit-btn" type="submit" disabled={saving}>
            {saving ? t('cmpSubmitting') : t('cmpSubmit')}
          </button>
        </form>
      )}
    </div>
  );
}
