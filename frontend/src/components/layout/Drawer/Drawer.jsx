import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import { useAuth } from '../../../context/AuthContext.jsx';
import { LOGO_URL } from '../../../utils/constants.js';
import './Drawer.css';

export default function Drawer({ open, onClose, unreadCount = 0 }) {
  const { t, lang, setLang } = useLanguage();
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  const [servicesOpen, setServicesOpen] = useState(false);

  const handleLogout = () => {
    logout();
    onClose();
    navigate('/');
  };

  return (
    <div className={`drawer ${open ? 'open' : ''}`}>
      <div className="ov" onClick={onClose} />
      <div className="pn">
        <div className="drawer-top">
          <div className="drawer-brand">
            <img src={LOGO_URL} alt="HZTMS Logo" className="drawer-logo-img" />
            <b>HZTMS</b>
          </div>
          <button type="button" className="drawer-close" onClick={onClose} aria-label="Close">✕</button>
        </div>

        <Link to="/" onClick={onClose}>🏠 {t('home')}</Link>

        <div className={`drawer-dd ${servicesOpen ? 'open' : ''}`}>
          <button type="button" onClick={() => setServicesOpen((v) => !v)}>
            <span>🛎️ {t('services')}</span>
            <span className="chevron">▾</span>
          </button>
          <div className="drawer-menu">
            <Link to="/services" onClick={onClose}>{t('svcTitle')}</Link>
            <Link to="/lost-found" onClick={onClose}>{t('lostFound')}</Link>
            <Link to="/complaints" onClick={onClose}>{t('complain')}</Link>
            <Link to="/schedules" onClick={onClose}>{t('schedules')}</Link>
            <Link to="/routes" onClick={onClose}>{t('routes')}</Link>
            <Link to="/walk-in" onClick={onClose}>{t('walkIn')}</Link>
          </div>
        </div>

        <Link to="/announcements" onClick={onClose}>📢 {t('announcements')}</Link>
        <Link to="/notifications" onClick={onClose} className="drawer-notif">
          <span>🔔 {t('notifications')}</span>
          {unreadCount > 0 && <span className="drawer-badge">{unreadCount}</span>}
        </Link>
        <Link to="/about" onClick={onClose}>ℹ️ {t('about')}</Link>
        <Link to="/contact" onClick={onClose}>✉️ {t('contact')}</Link>

        <div className="drawer-divider" />

        {user ? (
          <>
            <Link to="/dashboard" onClick={onClose}>👤 {t('dashboard')} ({user.name.split(' ')[0]})</Link>
            {user.role === 'Admin' && (
              <Link to="/admin" onClick={onClose}>🛡️ {t('adminTitle')}</Link>
            )}
            <button type="button" className="drawer-logout" onClick={handleLogout}>
              🚪 {t('logout')}
            </button>
          </>
        ) : (
          <Link to="/auth" onClick={onClose}>👤 {t('login')}</Link>
        )}

        <div className="drawer-lang">
          <button
            type="button"
            className={lang === 'en' ? 'active' : ''}
            onClick={() => setLang('en')}
          >
            English (En)
          </button>
          <button
            type="button"
            className={lang === 'am' ? 'active' : ''}
            onClick={() => setLang('am')}
          >
            አማርኛ (Am)
          </button>
        </div>

        <Link
          to="/booking"
          onClick={onClose}
          className="btn btn-primary drawer-book"
        >
          🎫 {t('book')}
        </Link>
      </div>
    </div>
  );
}
