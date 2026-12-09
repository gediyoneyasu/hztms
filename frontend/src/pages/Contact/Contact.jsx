import { useState, useEffect } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import Field from '../../components/ui/Field/Field.jsx';
import Modal from '../../components/ui/Modal/Modal.jsx';
import { API_URL } from '../../utils/constants.js';
import './Contact.css';

export default function Contact() {
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const [sent, setSent] = useState(false);
  const [sending, setSending] = useState(false);
  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: '',
    subject: '',
    message: '',
  });

  useEffect(() => {
    if (user) {
      setFormData((prev) => ({
        ...prev,
        name: prev.name || user.name || '',
        email: prev.email || user.email || '',
      }));
    }
  }, [user]);

  const submit = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await fetch(`${API_URL}/messages`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(formData),
      });
      if (!res.ok) throw new Error('Failed to send');
      setSent(true);
      setFormData((prev) => ({ ...prev, subject: '', message: '' }));
    } catch {
      alert(lang === 'am' ? 'መልእክቱን መላክ አልተቻለም' : 'Failed to send message');
    } finally {
      setSending(false);
    }
  };

  return (
    <>
      <div className="banner">
        <div className="wrap">
          <h1>{t('contactTitle')}</h1>
          <p>{t('contactSub')}</p>
        </div>
      </div>

      <section className="s wrap contact">
        {!user?.token ? (
          <div className="card" style={{ padding: 32, textAlign: 'center', maxWidth: 540, margin: '0 auto' }}>
            <h3>🔒 {lang === 'am' ? 'መልእክት ለመላክ ይግቡ' : 'Sign In Required to Send a Message'}</h3>
            <p className="muted" style={{ margin: '10px 0 20px' }}>
              {lang === 'am'
                ? 'ለአስተዳዳሪው መልእክት ለመላክ እና ምላሾችን በመለያዎ ለመከታተል እባክዎ ይግቡ።'
                : 'Please sign in or register as a passenger to send messages and track responses in your account.'}
            </p>
            <Link to="/auth?redirect=/contact" className="btn btn-primary">
              {lang === 'am' ? 'ይግቡ / ይመዝገቡ' : 'Sign In / Register'}
            </Link>
          </div>
        ) : (
        <form className="form card contact-form" onSubmit={submit}>
          <Field
            label={t('contactName')}
            value={formData.name}
            required
            onChange={(e) => setFormData({ ...formData, name: e.target.value })}
          />
          <Field
            label={t('contactEmail')}
            type="email"
            value={formData.email}
            required
            onChange={(e) => setFormData({ ...formData, email: e.target.value })}
          />
          <Field
            label={t('contactPhone')}
            value={formData.phone}
            onChange={(e) => setFormData({ ...formData, phone: e.target.value })}
          />
          <Field
            label={t('contactSubject')}
            value={formData.subject}
            required
            onChange={(e) => setFormData({ ...formData, subject: e.target.value })}
          />
          <div className="field-wrap">
            <label className="field-label">{t('contactMsg')}</label>
            <textarea
              className="field"
              rows="5"
              value={formData.message}
              required
              onChange={(e) => setFormData({ ...formData, message: e.target.value })}
            />
          </div>
          <button className="btn btn-primary" type="submit" disabled={sending}>
            {sending ? (lang === 'am' ? 'በመላክ ላይ...' : 'Sending...') : t('contactSubmit')}
          </button>
        </form>
        )}
      </section>

      <Modal open={sent} onClose={() => setSent(false)}>
        <h3>✅ {t('contactSuccessTitle')}</h3>
        <p className="muted" style={{ marginTop: 8, marginBottom: 18 }}>
          {t('contactSuccessDesc')}
        </p>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          {user && (
            <Link to="/dashboard" className="btn btn-primary" onClick={() => setSent(false)}>
              {t('dashboard')}
            </Link>
          )}
          <Link to="/notifications" className="btn btn-outline" onClick={() => setSent(false)}>
            {t('notifications')}
          </Link>
          <button type="button" className="btn btn-outline" onClick={() => setSent(false)}>
            {t('contactClose')}
          </button>
        </div>
      </Modal>
    </>
  );
}
