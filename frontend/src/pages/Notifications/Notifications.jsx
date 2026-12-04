import { useState, useEffect, useCallback } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL } from '../../utils/constants.js';
import './Notifications.css';

const TYPE_ICONS = {
  booking: '🎫',
  complaint: '📝',
  lost_found: '🔍',
  announcement: '📢',
  contact: '✉️',
  schedule: '🚌',
  user: '👤',
  system: '🔔',
};

export default function Notifications() {
  const { user } = useAuth();
  const { t, lang } = useLanguage();
  const [notifications, setNotifications] = useState([]);
  const [filter, setFilter] = useState('all');
  const [loading, setLoading] = useState(true);

  const loadNotifications = useCallback(async () => {
    setLoading(true);
    try {
      const emailParam = user?.email ? `?email=${encodeURIComponent(user.email)}` : '';
      const headers = user?.token ? { Authorization: `Bearer ${user.token}` } : {};
      const res = await fetch(`${API_URL}/notifications/user${emailParam}`, { headers });
      const data = await res.json();
      setNotifications(Array.isArray(data?.notifications) ? data.notifications : []);
    } catch (err) {
      console.error('Failed to load notifications:', err);
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    loadNotifications();
  }, [loadNotifications]);

  const markRead = async (id) => {
    try {
      await fetch(`${API_URL}/notifications/${id}/read`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ email: user?.email || 'guest' }),
      });
      setNotifications((prev) =>
        prev.map((n) => (n._id === id ? { ...n, isReadByMe: true } : n))
      );
    } catch {
      // ignore
    }
  };

  const markAllRead = async () => {
    try {
      await fetch(`${API_URL}/notifications/read-all`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ scope: 'user', email: user?.email || 'guest' }),
      });
      setNotifications((prev) => prev.map((n) => ({ ...n, isReadByMe: true })));
    } catch {
      // ignore
    }
  };

  const filtered = notifications.filter((n) => {
    if (filter === 'all') return true;
    if (filter === 'news') return ['announcement', 'schedule', 'system'].includes(n.type);
    return n.type === filter;
  });

  const unreadCount = notifications.filter((n) => !n.isReadByMe).length;

  return (
    <>
      <div className="banner">
        <div className="wrap">
          <h1>🔔 {t('notifTitle')}</h1>
          <p>{t('notifSub')}</p>
        </div>
      </div>

      <section className="s wrap notif-page">
        {!user && (
          <div className="notif-login-hint card">
            <div>
              <b>{lang === 'am' ? 'የግል ዝመናዎችን ይመልከቱ' : 'Sign in for personal updates'}</b>
              <p className="muted">
                {lang === 'am'
                  ? 'የቦታ ማስያዣ ማረጋገጫዎችን፣ የቅሬታ ምላሾችን እና የመልእክት ምላሾችን ለማየት ይግቡ።'
                  : 'Log in to see your booking approvals, complaint responses, lost item updates, and admin contact replies.'}
              </p>
            </div>
            <Link to="/auth" className="btn btn-primary">{t('login')}</Link>
          </div>
        )}

        <div className="notif-toolbar">
          <div className="notif-filters">
            <button type="button" className={filter === 'all' ? 'active' : ''} onClick={() => setFilter('all')}>
              {t('notifAll')} ({notifications.length})
            </button>
            <button type="button" className={filter === 'booking' ? 'active' : ''} onClick={() => setFilter('booking')}>
              🎫 {t('notifBookings')}
            </button>
            <button type="button" className={filter === 'complaint' ? 'active' : ''} onClick={() => setFilter('complaint')}>
              📝 {t('notifComplaints')}
            </button>
            <button type="button" className={filter === 'lost_found' ? 'active' : ''} onClick={() => setFilter('lost_found')}>
              🔍 {t('notifLostFound')}
            </button>
            <button type="button" className={filter === 'contact' ? 'active' : ''} onClick={() => setFilter('contact')}>
              ✉️ {t('notifContact')}
            </button>
            <button type="button" className={filter === 'news' ? 'active' : ''} onClick={() => setFilter('news')}>
              📢 {t('notifNews')}
            </button>
          </div>

          {unreadCount > 0 && (
            <button type="button" className="btn btn-outline" onClick={markAllRead}>
              ✓ {t('notifMarkAll')} ({unreadCount})
            </button>
          )}
        </div>

        {loading ? (
          <p className="muted">{lang === 'am' ? 'በመጫን ላይ...' : 'Loading notifications...'}</p>
        ) : filtered.length === 0 ? (
          <div className="card notif-empty">
            <div style={{ fontSize: '42px', marginBottom: '10px' }}>🔔</div>
            <p className="muted">{t('notifEmpty')}</p>
          </div>
        ) : (
          <div className="notif-list">
            {filtered.map((n) => {
              const title = lang === 'am' ? (n.title_am || n.title_en) : n.title_en;
              const message = lang === 'am' ? (n.message_am || n.message_en) : n.message_en;
              return (
                <article
                  key={n._id}
                  className={`card notif-card status-${n.status || 'info'} ${n.isReadByMe ? 'read' : 'unread'}`}
                >
                  <div className="notif-icon">{TYPE_ICONS[n.type] || '🔔'}</div>
                  <div className="notif-body">
                    <div className="notif-head">
                      <h3>{title}</h3>
                      <div className="notif-meta">
                        {!n.isReadByMe && <span className="unread-dot">{lang === 'am' ? 'አዲስ' : 'New'}</span>}
                        <small className="muted">{new Date(n.createdAt).toLocaleString()}</small>
                      </div>
                    </div>
                    <p>{message}</p>
                    <div className="notif-actions">
                      {n.link && (
                        <Link
                          to={n.link}
                          className="btn btn-primary notif-link-btn"
                          onClick={() => !n.isReadByMe && markRead(n._id)}
                        >
                          {lang === 'am' ? 'ዝርዝር ይመልከቱ →' : 'View Details →'}
                        </Link>
                      )}
                      {!n.isReadByMe && (
                        <button
                          type="button"
                          className="btn btn-outline notif-read-btn"
                          onClick={() => markRead(n._id)}
                        >
                          {lang === 'am' ? 'እንደተነበበ ምልክት አድርግ' : 'Mark Read'}
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>
    </>
  );
}
