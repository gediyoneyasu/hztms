import { useState, useEffect } from 'react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { useNavigate, Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import Modal from '../../components/ui/Modal/Modal.jsx';
import ProfileSettingsPanel from '../../components/dashboard/ProfileSettingsPanel.jsx';
import { API_URL } from '../../utils/constants.js';
import { initializeChapaPayment, verifyChapaPayment } from '../../services/bookingService.js';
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
  const [selectedTicket, setSelectedTicket] = useState(null);
  const [loading, setLoading] = useState(true);
  const [bookingFilter, setBookingFilter] = useState('ALL');
  const [paymentActionId, setPaymentActionId] = useState(null);
  const [paymentMessage, setPaymentMessage] = useState('');

  useEffect(() => {
    if (!user) {
      navigate('/auth');
      return;
    }

    setLoading(true);
    const headers = user.token ? { Authorization: `Bearer ${user.token}` } : {};

    Promise.all([
      fetch(`${API_URL}/bookings/my/${encodeURIComponent(user.email)}`, { headers }).then((res) => (res.ok ? res.json() : [])).catch(() => []),
      fetch(`${API_URL}/complaints/my/${encodeURIComponent(user.email)}`, { headers }).then((res) => (res.ok ? res.json() : [])).catch(() => []),
      fetch(`${API_URL}/lost-found/lost/my/${encodeURIComponent(user.email)}`, { headers }).then((res) => (res.ok ? res.json() : [])).catch(() => []),
      fetch(`${API_URL}/messages/my/${encodeURIComponent(user.email)}`, { headers }).then((res) => (res.ok ? res.json() : [])).catch(() => []),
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

  const refreshBookings = async () => {
    if (!user?.email) return;
    const headers = user.token ? { Authorization: `Bearer ${user.token}` } : {};
    const res = await fetch(`${API_URL}/bookings/my/${encodeURIComponent(user.email)}`, { headers });
    if (res.ok) {
      const data = await res.json();
      setBookings(Array.isArray(data) ? data : []);
    }
  };

  const handleVerifyChapa = async (booking) => {
    const ref = booking.paymentReference || booking.chapaReference;
    if (!ref) return;
    setPaymentActionId(booking._id);
    setPaymentMessage('');
    try {
      const res = await verifyChapaPayment(ref);
      setPaymentMessage(res?.message || (res?.verified ? 'Payment verified! Ticket generated.' : 'Payment still pending.'));
      await refreshBookings();
      if (res?.verified && res?.booking?.ticketCode) {
        setSelectedTicket(res.booking);
      }
    } catch (err) {
      setPaymentMessage(err.message || 'Verification failed.');
    } finally {
      setPaymentActionId(null);
    }
  };

  const handlePayWithChapa = async (booking) => {
    setPaymentActionId(booking._id);
    setPaymentMessage('');
    try {
      const res = await initializeChapaPayment({
        existingBookingId: booking._id,
      });
      const checkoutUrl = res?.data?.checkout_url || res?.checkout_url;
      if (!checkoutUrl) throw new Error('Chapa checkout URL missing.');
      window.location.href = checkoutUrl;
    } catch (err) {
      setPaymentMessage(err.message || 'Could not start Chapa payment.');
      setPaymentActionId(null);
    }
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
        <button type="button" className={activeTab === 'profile' ? 'active' : ''} onClick={() => setActiveTab('profile')}>
          👤 {lang === 'am' ? 'መገለጫ እና ታሪክ' : 'Profile & History'}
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
                <h2>{lang === 'am' ? 'የእርስዎ ቦታ ማስያዣዎች እና ታሪክ' : 'Your Bookings & Ticket History'}</h2>
                <Link to="/booking" className="btn btn-primary" style={{ padding: '8px 16px', fontSize: '14px' }}>
                  + {t('book')}
                </Link>
              </div>
              {bookings.length > 0 && (
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10, marginBottom: 14 }}>
                  <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', fontSize: 12.5 }}>
                    <span className="chip">Total: <b>{bookings.length}</b></span>
                    <span className="chip" style={{ background: '#dcfce7', color: '#166534' }}>
                      Paid &amp; Confirmed: <b>{bookings.filter((b) => b.paymentStatus === 'Paid' && b.status === 'Confirmed').length}</b>
                    </span>
                    <span className="chip" style={{ background: '#fef3c7', color: '#92400e' }}>
                      Pending: <b>{bookings.filter((b) => b.paymentStatus === 'Pending' && b.status !== 'Cancelled').length}</b>
                    </span>
                    <span className="chip" style={{ background: '#fee2e2', color: '#991b1b' }}>
                      Cancelled / Failed: <b>{bookings.filter((b) => b.status === 'Cancelled' || b.paymentStatus === 'Failed' || b.paymentStatus === 'Cancelled').length}</b>
                    </span>
                  </div>
                  <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                    {[
                      { id: 'ALL', label: lang === 'am' ? 'ሁሉም' : 'All' },
                      { id: 'PAID', label: lang === 'am' ? 'የተከፈሉ' : 'Paid Tickets' },
                      { id: 'PENDING', label: lang === 'am' ? 'በመጠባበቅ ላይ' : 'Pending' },
                      { id: 'CANCELLED', label: lang === 'am' ? 'የተሰረዙ / ያልተሳኩ' : 'Failed / Cancelled' },
                    ].map((f) => (
                      <button
                        key={f.id}
                        type="button"
                        className={bookingFilter === f.id ? 'btn btn-primary' : 'btn btn-outline'}
                        style={{ padding: '5px 10px', fontSize: 12 }}
                        onClick={() => setBookingFilter(f.id)}
                      >
                        {f.label}
                      </button>
                    ))}
                  </div>
                </div>
              )}
              {paymentMessage && (
                <div className="card" style={{ padding: '10px 14px', marginBottom: 14, background: '#eff6ff', borderColor: '#bfdbfe', fontSize: 13 }}>
                  {paymentMessage}
                </div>
              )}
              {bookings.length === 0 ? (
                <div className="empty-state">
                  {lang === 'am' ? 'እስካሁን ምንም ቦታ ማስያዣ የለም።' : 'No bookings found. Go book a trip!'}
                </div>
              ) : (
                <div className="dash-grid">
                  {bookings
                    .filter((b) => {
                      if (bookingFilter === 'PAID') return b.paymentStatus === 'Paid' && b.ticketCode;
                      if (bookingFilter === 'PENDING') return b.paymentStatus === 'Pending' && b.status !== 'Cancelled';
                      if (bookingFilter === 'CANCELLED') return b.status === 'Cancelled' || b.paymentStatus === 'Failed' || b.paymentStatus === 'Cancelled';
                      return true;
                    })
                    .map((b) => {
                    const hasTicket = Boolean(b.ticketCode);
                    const isPaid = b.paymentStatus === 'Paid';
                    const canPayChapa = !isPaid && b.status !== 'Cancelled';
                    const isUnverifiedChapa = b.paymentMethod === 'Chapa' && !isPaid;
                    const isWalkInCounter = b.bookingType === 'Walk-in';
                    return (
                    <div
                      key={b._id}
                      className="card dash-ticket-card"
                      style={{ borderLeft: b.status === 'Confirmed' && isPaid ? '4px solid #22c55e' : b.status === 'Cancelled' || b.paymentStatus === 'Failed' ? '4px solid #ef4444' : '4px solid #f59e0b' }}
                    >
                      <div className="ticket-top">
                        <div>
                          <b>{hasTicket ? b.ticketCode : (b.paymentReference || 'Payment Pending')}</b>
                          <div style={{ fontSize: 11.5, color: 'var(--mfg)' }}>
                            Booking ID: <code>{String(b._id).slice(-8).toUpperCase()}</code>
                            {hasTicket ? (
                              <>
                                {' · '}{lang === 'am' ? 'የግብይት መለያ:' : 'Txn:'}{' '}
                                <code>{b.transactionId || `TXN-${String(b.ticketCode || '').replace(/^HZ-/i, '')}`}</code>
                              </>
                            ) : b.paymentReference ? (
                              <>
                                {' · '}Ref: <code>{b.paymentReference}</code>
                              </>
                            ) : null}
                          </div>
                        </div>
                        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4 }}>
                          <span className={`st ${b.status}`}>{b.status}</span>
                          <span
                            className={`st ${isPaid ? 'Confirmed' : b.paymentStatus === 'Failed' || b.paymentStatus === 'Cancelled' ? 'Cancelled' : 'Pending'}`}
                            style={{ fontSize: 10.5 }}
                          >
                            {isPaid ? 'PAID' : String(b.paymentStatus || 'PENDING').toUpperCase()}
                          </span>
                        </div>
                      </div>
                      <p><b>{t('routeLabel')}:</b> {b.scheduleId?.from || 'Hossana'} → {b.scheduleId?.to}</p>
                      <p><b>{t('colBus')}:</b> {b.scheduleId?.busId} ({b.scheduleId?.departure})</p>
                      <p><b>{t('date')}:</b> {b.travelDate || new Date(b.createdAt).toISOString().slice(0, 10)}</p>
                      <p>
                        <b>{lang === 'am' ? 'መቀመጫዎች' : 'Seats'}:</b>{' '}
                        {b.seatLabels?.length ? b.seatLabels.join(', ') : b.seats} | <b>{t('colPassenger')}:</b> {b.passengerName}
                      </p>
                      <p>
                        <b>{isPaid ? (lang === 'am' ? 'የተከፈለ ጠቅላላ' : 'Total Paid') : (lang === 'am' ? 'የሚከፈል ገንዘብ' : 'Amount Due')}:</b>{' '}
                        ETB {b.totalPrice || (Number(b.scheduleId?.price || 0) * Number(b.seats || 1))} ({b.paymentMethod || 'Chapa'})
                      </p>
                      <div className="ticket-footer" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                        <span>{new Date(b.createdAt).toLocaleDateString()} · {b.bookingType || 'Online'}</span>
                        <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {hasTicket && (isPaid || isWalkInCounter) && (
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ padding: '6px 12px', fontSize: 12 }}
                              onClick={() => setSelectedTicket(b)}
                            >
                              🎫 {lang === 'am' ? 'ቲኬት እይ / አትም' : 'View / Print Ticket'}
                            </button>
                          )}
                          {isUnverifiedChapa && b.paymentReference && (
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ padding: '6px 12px', fontSize: 12 }}
                              disabled={paymentActionId === b._id}
                              onClick={() => handleVerifyChapa(b)}
                            >
                              {paymentActionId === b._id ? '...' : (lang === 'am' ? '🔄 ክፍያ አረጋግጥ' : '🔄 Verify Chapa')}
                            </button>
                          )}
                          {(canPayChapa || b.paymentStatus === 'Failed' || b.paymentStatus === 'Cancelled') && (!b.travelDate || b.travelDate >= new Date().toISOString().slice(0, 10)) && (
                            <button
                              type="button"
                              className="btn btn-primary"
                              style={{ padding: '6px 12px', fontSize: 12 }}
                              disabled={paymentActionId === b._id}
                              onClick={() => handlePayWithChapa(b)}
                            >
                              {paymentActionId === b._id
                                ? '...'
                                : (lang === 'am' ? '💳 በቻፓ ይክፈሉ' : (b.paymentStatus === 'Failed' || b.paymentStatus === 'Cancelled' ? '💳 Retry Chapa' : '💳 Pay with Chapa'))}
                            </button>
                          )}
                        </div>
                      </div>
                    </div>
                    );
                  })}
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
          {activeTab === 'profile' && (
            <ProfileSettingsPanel />
          )}
        </div>
      )}

      <Modal open={!!selectedTicket} onClose={() => setSelectedTicket(null)}>
        {selectedTicket && (
          <div style={{ textAlign: 'left' }}>
            <div
              style={{
                padding: '9px 12px',
                borderRadius: 10,
                textAlign: 'center',
                fontWeight: 900,
                fontSize: 17,
                letterSpacing: '0.08em',
                marginBottom: 12,
                background: selectedTicket.paymentStatus === 'Paid' ? '#16a34a' : '#dc2626',
                color: '#ffffff',
              }}
            >
              {selectedTicket.paymentStatus === 'Paid' ? '✅ PAID' : '⚠️ UNPAID'}
            </div>
            <h3 style={{ marginBottom: 8 }}>🎫 {lang === 'am' ? 'የተዘጋጀ ኢ-ቲኬት' : 'Generated E-Ticket'}</h3>
            <div style={{ border: '2px dashed var(--border)', borderRadius: 12, padding: 16, marginBottom: 14, lineHeight: 1.7 }}>
              <div><b>{lang === 'am' ? 'የተፈጠረበት ቀን እና ሰዓት:' : 'Generated Date & Time:'}</b> {new Date(selectedTicket.paidAt || selectedTicket.createdAt).toLocaleString()}</div>
              <div><b>{lang === 'am' ? 'የቦታ ማስያዣ መለያ:' : 'Booking ID:'}</b> <code>{selectedTicket._id}</code></div>
              <div><b>{lang === 'am' ? 'የቲኬት ኮድ:' : 'Ticket ID:'}</b> <code>{selectedTicket.ticketCode}</code></div>
              <div><b>{lang === 'am' ? 'የግብይት መለያ:' : 'Transaction ID:'}</b> <code>{selectedTicket.transactionId || `TXN-${String(selectedTicket.ticketCode || '').replace(/^HZ-/i, '')}`}</code></div>
              {selectedTicket.paymentReference && (
                <div><b>{lang === 'am' ? 'የቻፓ ማጣቀሻ:' : 'Chapa Ref:'}</b> <code>{selectedTicket.paymentReference}</code></div>
              )}
              <div><b>{t('colPassenger')}:</b> {selectedTicket.passengerName} ({selectedTicket.phone})</div>
              <div><b>{t('routeLabel')}:</b> {selectedTicket.scheduleId?.from || 'Hossana'} → {selectedTicket.scheduleId?.to}</div>
              <div><b>{t('colBus')}:</b> {selectedTicket.scheduleId?.busId} · {selectedTicket.scheduleId?.departure}</div>
              <div><b>{t('date')}:</b> {selectedTicket.travelDate || new Date(selectedTicket.createdAt).toISOString().slice(0, 10)}</div>
              <div><b>{lang === 'am' ? 'መቀመጫዎች:' : 'Seats:'}</b> {selectedTicket.seatLabels?.length ? selectedTicket.seatLabels.join(', ') : selectedTicket.seats}</div>
              <div><b>{lang === 'am' ? 'ክፍያ:' : 'Payment:'}</b> {selectedTicket.paymentMethod || 'Telebirr'} ({selectedTicket.paymentStatus || 'Pending'})</div>
              <div><b>{lang === 'am' ? 'ጠቅላላ:' : 'Total:'}</b> ETB {selectedTicket.totalPrice || (Number(selectedTicket.scheduleId?.price || 0) * Number(selectedTicket.seats || 1))}</div>
              <div><b>{t('colStatus')}:</b> {selectedTicket.status}</div>
              <div style={{ marginTop: 12, display: 'flex', justifyContent: 'center' }}>
                <QRCodeSVG
                  value={selectedTicket.qrCodeData || `HZTMS|${selectedTicket.ticketCode}|${selectedTicket.transactionId || ''}|${selectedTicket.passengerName}|${selectedTicket.travelDate}`}
                  size={150}
                />
              </div>
            </div>
            <div style={{ display: 'flex', gap: 10, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                🖨️ {lang === 'am' ? 'አትም / PDF አስቀምጥ' : 'Print / Save PDF'}
              </button>
              <button type="button" className="btn btn-outline" onClick={() => setSelectedTicket(null)}>
                {t('contactClose')}
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
