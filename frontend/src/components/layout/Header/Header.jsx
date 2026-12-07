import { useEffect, useState, useRef, useCallback } from 'react';
import { Link, useNavigate, useLocation } from 'react-router-dom';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import { useAuth } from '../../../context/AuthContext.jsx';
import { API_URL, LOGO_URL } from '../../../utils/constants.js';
import Navbar from '../Navbar/Navbar.jsx';
import Drawer from '../Drawer/Drawer.jsx';
import './Header.css';

export default function Header() {
  const { t, lang, setLang } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [scrolled, setScrolled] = useState(false);
  const [drawerOpen, setDrawerOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const langRef = useRef(null);

  const [searchOpen, setSearchOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState('');
  const searchInputRef = useRef(null);

  const [unreadCount, setUnreadCount] = useState(0);

  const fetchUnreadCount = useCallback(async () => {
    try {
      const emailParam = user?.email ? `?email=${encodeURIComponent(user.email)}` : '';
      const headers = user?.token ? { Authorization: `Bearer ${user.token}` } : {};
      const res = await fetch(`${API_URL}/notifications/user${emailParam}`, { headers });
      if (!res.ok) return;
      const data = await res.json();
      setUnreadCount(Number(data.unreadCount || 0));
    } catch {
      // Ignore network errors during background poll
    }
  }, [user]);

  useEffect(() => {
    fetchUnreadCount();
    const interval = setInterval(fetchUnreadCount, 25000);
    return () => clearInterval(interval);
  }, [fetchUnreadCount, location.pathname]);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 10);
    window.addEventListener('scroll', onScroll);
    return () => window.removeEventListener('scroll', onScroll);
  }, []);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (langRef.current && !langRef.current.contains(e.target)) setLangOpen(false);
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  useEffect(() => {
    if (searchOpen) {
      setTimeout(() => searchInputRef.current?.focus(), 40);
    }
  }, [searchOpen]);

  const handleLangSelect = (newLang) => {
    setLang(newLang);
    setLangOpen(false);
  };

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    const q = searchQuery.trim();
    if (!q) return;
    setSearchOpen(false);
    navigate(`/booking?q=${encodeURIComponent(q)}`);
  };

  return (
    <>
      <header className={`site-header ${scrolled ? 'scrolled' : ''}`}>
        <div className="hd">
          {/* 1. Brand Area */}
          <Link to="/" className="brand">
            <span className="logo">
              <img src={LOGO_URL} alt="HZTMS Logo" className="logo-img" />
            </span>
            <div className="brand-text">
              <b>HZTMS</b>
              <small>{t('sub')}</small>
            </div>
          </Link>

          {/* 2. Center Nav */}
          <Navbar />

          {/* 3. Right Actions */}
          <div className="acts">
            <button
              type="button"
              className={`ibtn ${searchOpen ? 'active-act' : ''}`}
              aria-label={t('search')}
              title={t('search')}
              onClick={() => setSearchOpen((v) => !v)}
            >
              🔍
            </button>

            <Link
              className="ibtn notif-btn"
              to="/notifications"
              aria-label={t('notifications')}
              title={t('notifications')}
            >
              🔔
              {unreadCount > 0 && (
                <span className="notif-badge">{unreadCount > 99 ? '99+' : unreadCount}</span>
              )}
            </Link>

            {/* Language Dropdown */}
            <div className={`dd ${langOpen ? 'open' : ''}`} ref={langRef}>
              <button
                type="button"
                className="ibtn lang-trigger"
                onClick={() => setLangOpen(!langOpen)}
                aria-label="Language"
              >
                🌐 <span>{lang === 'en' ? 'En' : 'አማ'}</span> ▾
              </button>

              <div className="menu r">
                <button type="button" onClick={() => handleLangSelect('en')}>English (En)</button>
                <button type="button" onClick={() => handleLangSelect('am')}>አማርኛ (Am)</button>
              </div>
            </div>

            {user ? (
              <Link
                to={user.role === 'Admin' ? '/admin' : '/dashboard'}
                className="ibtn hide-m user-pill"
                style={{ fontWeight: 'bold' }}
              >
                👤 <span>{user.name.split(' ')[0]}</span>
              </Link>
            ) : (
              <Link to="/auth" className="ibtn hide-m">
                👤 <span>{t('login')}</span>
              </Link>
            )}

            <Link className="btn btn-primary hide-m" to="/booking">
              🎫 {t('book')}
            </Link>

            <button
              type="button"
              className="ibtn ham"
              aria-label="Menu"
              onClick={() => setDrawerOpen(true)}
            >
              ☰
            </button>
          </div>
        </div>

        {/* Full-Length Expandable Search Bar */}
        {searchOpen && (
          <div className="full-search-bar">
            <form className="full-search-inner" onSubmit={handleSearchSubmit}>
              <span className="full-search-icon">🔍</span>
              <input
                ref={searchInputRef}
                type="text"
                className="full-search-input"
                placeholder={t('searchPlaceholder')}
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
              />
              <button type="submit" className="full-search-submit">
                {t('searchBtn')}
              </button>
              <button
                type="button"
                className="full-search-close"
                aria-label="Close search"
                onClick={() => setSearchOpen(false)}
              >
                ✕
              </button>
            </form>
          </div>
        )}
      </header>

      <Drawer
        open={drawerOpen}
        onClose={() => setDrawerOpen(false)}
        unreadCount={unreadCount}
      />
    </>
  );
}
