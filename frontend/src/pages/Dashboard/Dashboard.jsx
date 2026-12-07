import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { useNavigate, Link } from 'react-router-dom';
import { API_URL } from '../../utils/constants.js';
import './Dashboard.css';

export default function Dashboard() {
  const { user, logout } = useAuth();
  const { t, lang } = useLanguage();
  const navigate = useNavigate();

  const [activeTab, setActiveTab] = useState('tickets');
  const [bookings, setBookings] = useState([]);
  const [complaints, setComplaints] = useState([]);
  const [lostItems, setLostItems] = useState([]);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      navigate('/auth');
      return;
    }

    setLoading(true);
    const headers = user.token ? { Authorization: `Bearer ${user.token}` } : {};

    Promise.all([
      fetch(`${API_URL}/bookings/my/${encodeURIComponent(user.email)}`).then((res) => res.json()).catch(() => []),
      fetch(`${API_URL}/complaints/my/${encodeURIComponent(user.email)}`, { headers }).then((res) => res.json()).catch(() => []),
      fetch(`${API_URL}/lost-found/lost/my/${encodeURIComponent(user.email)}`).then((res) => res.json()).catch(() => []),
      fetch(`${API_URL}/messages/my/${encodeURIComponent(user.email)}`).then((res) => res.json()).catch(() => []),
    ])
      .then(([b, c, l, m]) => {
        setBookings(Array.isArray(b) ? b : []);
        setComplaints(Array.isArray(c) ? c : []);
        setLostItems(Array.isArray(l) ? l : []);
        setMessages(Array.isArray(m) ? m : []);
      })
      .catch((err) => console.error('Error loading dashboard', err))
      .finally(() => setLoading(false));
  }, [user, navigate]);

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  if (!user) return null;

  return (
    <div className="wrap s">
      <div className="dash-header" style={{ flexWrap: 'wrap', gap: 14 }}>
        <div>
          <h1>{user.role} {t('dashboard')}</h1>
          <p className="muted">
            {lang === 'am' ? 'እንኳን ደህና መጡ፣' : 'Welcome back,'} <b>{user.name}</b> ({user.email})
          </p>
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <Link to="/notifications" className="btn btn-primary">
            🔔 {t('notifications')}
          </Link>
          {user.role === 'Admin' && (
            <Link to="/admin" className="btn btn-outline">
              🛡️ {t('adminTitle')}
            </Link>
          )}
          <button type="button" className="btn btn-outline" onClick={handleLogout}>
            {t('logout')}
          </button>
        </div>
      </div>

      <div className="dash-tabs" style={{ flexWrap: 'wrap' }}>
        <button type="button" className={activeTab === 'tickets' ? 'active' : ''} onClick={() => setActiveTab('tickets')}>
          🎫 {lang === 'am' ? 'የእኔ ቲኬቶች' : 'My Tickets'} ({bookings.length})
        </button>
        <button type="button" className={activeTab === 'complaints' ? 'active' : ''} onClick={() => setActiveTab('complaints')}>
          📝 {lang === 'am' ? 'የእኔ ቅሬታዎች' : 'My Complaints'} ({complaints.length})
        </button>
        <button type="button" className={activeTab === 'lost' ? 'active' : ''} onClick={() => setActiveTab('lost')}>
          🔍 {lang === 'am' ? 'የጠፉ እቃዎች' : 'Lost Items'} ({lostItems.length})
        </button>
        <button type="button" className={activeTab === 'messages' ? 'active' : ''} onClick={() => setActiveTab('messages')}>
          ✉️ {lang === 'am' ? 'የእኔ መልእክቶች' : 'My Messages'} ({messages.length})
        </button>
      </div>

      {loading ? (
        <p className="muted" style={{ marginTop: '30px' }}>
          {lang === 'am' ? 'ታሪክዎን በመጫን ላይ...' : 'Loading your history...'}
        </p>
      ) : (
        <div className="dash-content">
          {activeTab === 'tickets' && (
            <div>
              <div className="tab-header">
                <h2>{lang === 'am' ? 'የእርስዎ ቦታ ማስያዣዎች' : 'Your Bookings'}</h2>
                <Link to="/schedules" className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '14px' }}>
                  + {t('book')}
                </Link>
              </div>
              {bookings.length === 0 ? (
                <div className="empty-state">
                  {lang === 'am' ? 'እስካሁን ምንም ቦታ ማስያዣ የለም።' : 'No bookings found. Go book a trip!'}
                </div>
              ) : (
                <div className="dash-grid">
                  {bookings.map((b) => (
                    <div
                      key={b._id}
                      className="card dash-ticket-card"
                      style={{ borderLeft: b.status === 'Confirmed' ? '4px solid #22c55e' : b.status === 'Cancelled' ? '4px solid #ef4444' : '4px solid #f59e0b' }}
                    >
                      <div className="ticket-top">
                        <b>{b.ticketCode}</b>
                        <span className={`st ${b.status}`}>{b.status}</span>
                      </div>
                      <p><b>{t('routeLabel')}:</b> {b.scheduleId?.from || 'Hossana'} → {b.scheduleId?.to}</p>
                      <p><b>{t('colBus')}:</b> {b.scheduleId?.busId} ({b.scheduleId?.departure})</p>
                      <p>
                        <b>{lang === 'am' ? 'መቀመጫዎች' : 'Seats'}:</b>{' '}
                        {b.seatLabels?.length ? b.seatLabels.join(', ') : b.seats} | <b>{t('colPassenger')}:</b> {b.passengerName}
                      </p>
                      <div className="ticket-footer">
                        {new Date(b.createdAt).toLocaleDateString()} · {b.bookingType || 'Online'}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'complaints' && (
            <div>
              <div className="tab-header">
                <h2>{lang === 'am' ? 'የእርስዎ ቅሬታዎች' : 'Your Complaints'}</h2>
                <Link to="/complaints" className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '14px' }}>
                  + {t('complain')}
                </Link>
              </div>
              {complaints.length === 0 ? (
                <div className="empty-state">
                  {lang === 'am' ? 'ምንም ቅሬታ አልቀረበም።' : 'No complaints filed.'}
                </div>
              ) : (
                <div className="dash-grid">
                  {complaints.map((c) => (
                    <div key={c._id} className="card dash-ticket-card">
                      <div className="ticket-top">
                        <b>{c.complaintId}</b>
                        <span className={`st ${c.status.replace(' ', '-')}`}>{c.status}</span>
                      </div>
                      <p><b>{t('colTicket')}:</b> {c.bookingId}</p>
                      <p><b>{t('cmpCategory')}:</b> {c.category}</p>
                      <p><b>{t('cmpSubject')}:</b> {c.subject}</p>
                      {c.adminResponse && (
                        <div className="admin-reply">
                          <b>{lang === 'am' ? 'የአስተዳዳሪ ምላሽ፡' : 'Admin Response:'}</b> {c.adminResponse}
                        </div>
                      )}
                      <div className="ticket-footer">
                        {new Date(c.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'lost' && (
            <div>
              <div className="tab-header">
                <h2>{lang === 'am' ? 'የጠፉ እቃዎች ሪፖርቶች' : 'Your Lost Items'}</h2>
                <Link to="/lost-found" className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '14px' }}>
                  + {t('lfTabLost')}
                </Link>
              </div>
              {lostItems.length === 0 ? (
                <div className="empty-state">
                  {lang === 'am' ? 'ምንም የጠፋ እቃ ሪፖርት አልተደረገም።' : 'No lost items reported.'}
                </div>
              ) : (
                <div className="dash-grid">
                  {lostItems.map((l) => (
                    <div key={l._id} className="card dash-ticket-card">
                      <div className="ticket-top">
                        <b>{l.itemName}</b>
                        <span className={`st ${l.status.replace(' ', '-')}`}>{l.status}</span>
                      </div>
                      <p><b>{t('colTicket')}:</b> {l.bookingId}</p>
                      <p><b>{t('lfCategory')}:</b> {l.category}</p>
                      <p><b>{lang === 'am' ? 'ቦታ' : 'Location'}:</b> {l.lostLocation}</p>
                      {l.adminNote && (
                        <div className="admin-reply">
                          <b>{lang === 'am' ? 'የአስተዳዳሪ ማስታወሻ፡' : 'Admin Note:'}</b> {l.adminNote}
                        </div>
                      )}
                      <div className="ticket-footer">{l.lostDate}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}

          {activeTab === 'messages' && (
            <div>
              <div className="tab-header">
                <h2>{lang === 'am' ? 'የእርስዎ መልእክቶች እና የአስተዳዳሪ ምላሾች' : 'Your Contact Messages & Admin Replies'}</h2>
                <Link to="/contact" className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '14px' }}>
                  + {t('contact')}
                </Link>
              </div>
              {messages.length === 0 ? (
                <div className="empty-state">
                  {lang === 'am' ? 'እስካሁን ምንም መልእክት አልላኩም።' : 'No contact messages sent yet.'}
                </div>
              ) : (
                <div className="dash-grid">
                  {messages.map((m) => (
                    <div key={m._id} className="card dash-ticket-card">
                      <div className="ticket-top">
                        <b>{m.subject || 'Contact Message'}</b>
                        <span className={`st ${m.status === 'Replied' ? 'Confirmed' : 'Pending'}`}>{m.status || 'Unread'}</span>
                      </div>
                      <p style={{ color: 'var(--fg)', marginBottom: 6 }}>{m.message}</p>
                      {m.adminResponse ? (
                        <div className="admin-reply">
                          <b>{lang === 'am' ? 'የአስተዳዳሪ ምላሽ፡' : 'Admin Response:'}</b> {m.adminResponse}
                        </div>
                      ) : (
                        <p className="muted" style={{ fontSize: 12 }}>
                          {lang === 'am' ? 'የአስተዳዳሪ ምላሽ በመጠባበቅ ላይ...' : 'Waiting for Admin reply...'}
                        </p>
                      )}
                      <div className="ticket-footer">
                        {new Date(m.createdAt).toLocaleDateString()}
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
