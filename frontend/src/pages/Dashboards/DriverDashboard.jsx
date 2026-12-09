import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL } from '../../utils/constants.js';
import { uploadImage } from '../../services/uploadService.js';
import ProfileSettingsPanel from '../../components/dashboard/ProfileSettingsPanel.jsx';
import './RoleDashboards.css';

export default function DriverDashboard() {
  const { user, logout } = useAuth();
  const { lang, setLang } = useLanguage();
  const am = lang === 'am';
  const navigate = useNavigate();

  const [tab, setTab] = useState('trips');
  const [mobileOpen, setMobileOpen] = useState(false);
  const [data, setData] = useState({
    assignedTrips: [],
    allSchedules: [],
    assignedRoutes: [],
    allRoutes: [],
    myReports: [],
    myLostItems: [],
    announcements: [],
  });
  const [notifications, setNotifications] = useState([]);
  const [tripSearch, setTripSearch] = useState('');

  // Lost & Found form
  const [lfType, setLfType] = useState('found'); // 'found' | 'lost'
  const [lfForm, setLfForm] = useState({
    itemName: '',
    category: '',
    description: '',
    date: new Date().toISOString().slice(0, 10),
    location: '',
    busPlate: user?.assignedBusId || '',
    contactPhone: user?.phone || '',
  });
  const [lfImage, setLfImage] = useState(null);

  // Report to Admin form
  const [reportForm, setReportForm] = useState({
    category: 'Bus condition',
    subject: '',
    description: '',
    busPlate: user?.assignedBusId || '',
    priority: 'Normal',
  });

  // Help & Support form
  const [supportMsg, setSupportMsg] = useState({ subject: '', message: '' });

  const [toast, setToast] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const loadData = useCallback(async () => {
    if (!user?.token) return;
    try {
      const [dashRes, notifRes] = await Promise.all([
        fetch(`${API_URL}/driver/dashboard`, { headers: { Authorization: `Bearer ${user.token}` } }),
        fetch(`${API_URL}/notifications/user?email=${encodeURIComponent(user.email)}`, {
          headers: { Authorization: `Bearer ${user.token}` },
        }),
      ]);
      const dashJson = await dashRes.json();
      if (dashRes.ok) setData(dashJson);
      const notifJson = await notifRes.json();
      if (notifRes.ok) setNotifications(notifJson.notifications || []);
    } catch (e) {
      console.error(e);
    }
  }, [user]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const handleLostFoundSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      let imageUrl = '';
      if (lfImage) imageUrl = await uploadImage(lfImage);

      if (lfType === 'found') {
        const res = await fetch(`${API_URL}/lost-found/found`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${user.token}`,
          },
          body: JSON.stringify({
            itemName: lfForm.itemName,
            category: lfForm.category,
            description: lfForm.description,
            foundDate: lfForm.date,
            foundLocation: lfForm.location,
            busPlate: lfForm.busPlate,
            foundBy: `${user.name} (Driver)`,
            userEmail: user.email,
            contactPhone: lfForm.contactPhone || user.phone || 'N/A',
            postedByRole: 'Driver',
            imageUrl,
          }),
        });
        if (!res.ok) throw new Error(am ? 'የተገኘ እቃ መላክ አልተቻለም' : 'Failed to submit found item');
        showToast(am ? 'የተገኘ እቃ ወደ ጠፋ/ተገኘ ቢሮ ተልኳል!' : 'Found item submitted to Lost & Found Office!');
      } else {
        const res = await fetch(`${API_URL}/lost-found/lost`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${user.token}`,
          },
          body: JSON.stringify({
            bookingId: 'DRIVER-REPORT',
            reporterName: user.name,
            reporterRole: 'Driver',
            itemName: lfForm.itemName,
            category: lfForm.category,
            description: lfForm.description,
            lostDate: lfForm.date,
            lostLocation: lfForm.location,
            busPlate: lfForm.busPlate,
            userEmail: user.email,
            contactPhone: lfForm.contactPhone || user.phone || 'N/A',
            imageUrl,
          }),
        });
        if (!res.ok) throw new Error(am ? 'የጠፋ እቃ ሪፖርት መላክ አልተቻለም' : 'Failed to submit lost item');
        showToast(am ? 'የጠፋ እቃ ሪፖርት ተልኳል!' : 'Lost item report submitted!');
      }
      setLfForm({ ...lfForm, itemName: '', category: '', description: '', location: '' });
      setLfImage(null);
      e.target.reset();
      loadData();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const submitAdminReport = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      const res = await fetch(`${API_URL}/complaints`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({
          bookingId: 'DRIVER-REPORT',
          reporterName: user.name,
          reporterRole: 'Driver',
          userEmail: user.email,
          contactPhone: user.phone || 'N/A',
          ...reportForm,
        }),
      });
      if (!res.ok) throw new Error(am ? 'ሪፖርት መላክ አልተቻለም' : 'Failed to submit report');
      showToast(am ? 'ሪፖርቱ በቀጥታ ለአስተዳዳሪው እና ለቅሬታ ቢሮ ተልኳል!' : 'Report submitted directly to Admin & Complaint Office!');
      setReportForm({ category: 'Bus condition', subject: '', description: '', busPlate: user?.assignedBusId || '', priority: 'Normal' });
      loadData();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const submitSupport = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      const res = await fetch(`${API_URL}/messages`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({
          name: `${user.name} (Driver)`,
          email: user.email,
          phone: user.phone || '',
          subject: supportMsg.subject,
          message: supportMsg.message,
        }),
      });
      if (!res.ok) throw new Error(am ? 'የድጋፍ መልእክት መላክ አልተቻለም' : 'Failed to send support message');
      showToast(am ? 'የድጋፍ መልእክት ለአስተዳዳሪው ተልኳል!' : 'Support message sent to Admin!');
      setSupportMsg({ subject: '', message: '' });
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const filteredTrips = (data.allSchedules || []).filter((s) => {
    const q = tripSearch.trim().toLowerCase();
    if (!q) return true;
    return [s.busId, s.from, s.from_am, s.to, s.to_am, s.departure, s.status, s.busType]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  return (
    <div className="role-shell">
      <div className="role-mobile-bar">
        <b>🚌 {am ? 'የሹፌር ዳሽቦርድ' : 'Driver Dashboard'}</b>
        <button type="button" className="admin-menu-toggle" onClick={() => setMobileOpen((v) => !v)}>
          {mobileOpen ? '✕' : '☰'}
        </button>
      </div>

      <aside className={`role-sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="role-side-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <b>🚌 {am ? 'የሹፌር መግቢያ' : 'Driver Portal'}</b>
            <small>{user?.name} · {user?.licenseNumber || (am ? 'ፈቃድ ያለው ሹፌር' : 'Licensed Driver')}</small>
          </div>
          <button
            type="button"
            onClick={() => setLang(am ? 'en' : 'am')}
            style={{ width: 'auto', padding: '5px 8px', fontSize: 11, background: 'rgba(255,255,255,0.14)', borderRadius: 6 }}
            title="Switch Language"
          >
            🌐 {am ? 'EN' : 'አማ'}
          </button>
        </div>
        <button type="button" className={tab === 'trips' ? 'active' : ''} onClick={() => { setTab('trips'); setMobileOpen(false); }}>🚌 {am ? 'የጉዞ መረጃ' : 'Trip Information'}</button>
        <button type="button" className={tab === 'search' ? 'active' : ''} onClick={() => { setTab('search'); setMobileOpen(false); }}>🔎 {am ? 'ጉዞዎችን ፈልግ' : 'Search Trips'}</button>
        <button type="button" className={tab === 'routes' ? 'active' : ''} onClick={() => { setTab('routes'); setMobileOpen(false); }}>🗺️ {am ? 'መስመሮች' : 'Routes'}</button>
        <button type="button" className={tab === 'notifications' ? 'active' : ''} onClick={() => { setTab('notifications'); setMobileOpen(false); }}>🔔 {am ? 'ማሳወቂያዎች' : 'Notifications'}</button>
        <button type="button" className={tab === 'lostFound' ? 'active' : ''} onClick={() => { setTab('lostFound'); setMobileOpen(false); }}>🔍 {am ? 'የጠፋ እና የተገኘ' : 'Lost & Found'}</button>
        <button type="button" className={tab === 'report' ? 'active' : ''} onClick={() => { setTab('report'); setMobileOpen(false); }}>📝 {am ? 'ለአስተዳዳሪ ሪፖርት አድርግ' : 'Report to Admin'}</button>
        <button type="button" className={tab === 'support' ? 'active' : ''} onClick={() => { setTab('support'); setMobileOpen(false); }}>🛟 {am ? 'እርዳታ እና ድጋፍ' : 'Help & Support'}</button>
        <button type="button" className={tab === 'profile' ? 'active' : ''} onClick={() => { setTab('profile'); setMobileOpen(false); }}>👤 {am ? 'መገለጫ አስተዳደር' : 'Profile Management'}</button>
        <button type="button" className="role-logout" onClick={handleLogout}>🚪 {am ? 'ውጣ' : 'Logout'}</button>
      </aside>

      <main className="role-main">
        <div className="role-header">
          <h1>{am ? `እንኳን ደህና መጡ፣ ${user?.name}` : `Welcome, ${user?.name}`}</h1>
          <span className="chip">
            {am ? 'አውቶቡስ:' : 'Bus:'} {user?.assignedBusId || (am ? 'ያልተመደበ' : 'Unassigned')} · {am ? 'መስመር:' : 'Route:'} {user?.assignedRoute || (am ? 'ሁሉም' : 'All')}
          </span>
        </div>

        {toast && <div className="role-success">✅ {toast}</div>}
        {err && <div className="booking-error">{err}</div>}

        {/* 1. TRIP INFORMATION */}
        {tab === 'trips' && (
          <>
            <div className="role-kpi-grid">
              <div className="card role-kpi"><span>🚌</span><div><b>{data.assignedTrips.length}</b><small>{am ? 'የተመደቡ ጉዞዎች' : 'Assigned Trips'}</small></div></div>
              <div className="card role-kpi"><span>🗺️</span><div><b>{data.allRoutes.length}</b><small>{am ? 'ንቁ መስመሮች' : 'Active Routes'}</small></div></div>
              <div className="card role-kpi"><span>🔔</span><div><b>{notifications.length}</b><small>{am ? 'ማሳወቂያዎች' : 'Notifications'}</small></div></div>
              <div className="card role-kpi"><span>📝</span><div><b>{data.myReports.length}</b><small>{am ? 'የአስተዳዳሪ ሪፖርቶች' : 'Admin Reports'}</small></div></div>
            </div>

            <div className="card role-card">
              <h3>{am ? 'የተመደቡልዎ ጉዞዎች እና መድረሻዎች' : 'Your Assigned Trips & Destinations'}</h3>
              {data.assignedTrips.length === 0 ? (
                <p className="muted">{am ? 'እስካሁን ለመለያዎ የተመደበ ልዩ ጉዞ የለም። ሁሉንም የጣቢያ መርሃ ግብሮች በ"ጉዞዎችን ፈልግ" ስር ይመልከቱ።' : 'No specific trips assigned to your ID/Bus yet. Check all station schedules under Search Trips.'}</p>
              ) : (
                <div className="tw">
                  <table>
                    <thead>
                      <tr>
                        <th>{am ? 'የአውቶቡስ መለያ' : 'Bus ID'}</th>
                        <th>{am ? 'መድረሻ መስመር' : 'Destination Route'}</th>
                        <th>{am ? 'መነሻ' : 'Departure'}</th>
                        <th>{am ? 'መድረሻ' : 'Arrival'}</th>
                        <th>{am ? 'ሁኔታ' : 'Status'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.assignedTrips.map((s) => (
                        <tr key={s._id}>
                          <td><b>{s.busId}</b> ({s.busType})</td>
                          <td>{(am && s.from_am) ? s.from_am : (s.from || 'Hossana')} → {(am && s.to_am) ? s.to_am : s.to}</td>
                          <td>{s.departure}</td>
                          <td>{s.arrival}</td>
                          <td><span className={`st ${s.status}`}>{s.status}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </>
        )}

        {/* 2. SEARCH TRIPS */}
        {tab === 'search' && (
          <div className="card role-card">
            <div className="role-toolbar">
              <h3 style={{ margin: 0 }}>{am ? 'ሁሉንም የጣቢያ ጉዞዎች ፈልግ' : 'Search All Station Trips'}</h3>
              <input
                className="field"
                style={{ maxWidth: 300, padding: '9px 12px', borderRadius: 10, border: '1px solid var(--border)' }}
                placeholder={am ? 'መድረሻ፣ የአውቶቡስ መለያ፣ ሰዓት ፈልግ...' : 'Search destination, bus ID, time...'}
                value={tripSearch}
                onChange={(e) => setTripSearch(e.target.value)}
              />
            </div>
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>{am ? 'አውቶቡስ' : 'Bus'}</th>
                    <th>{am ? 'መስመር' : 'Route'}</th>
                    <th>{am ? 'መነሻ' : 'Departure'}</th>
                    <th>{am ? 'መድረሻ' : 'Arrival'}</th>
                    <th>{am ? 'ታሪፍ' : 'Fare'}</th>
                    <th>{am ? 'ሁኔታ' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredTrips.map((s) => (
                    <tr key={s._id}>
                      <td><b>{s.busId}</b></td>
                      <td>{(am && s.from_am) ? s.from_am : (s.from || 'Hossana')} → {(am && s.to_am) ? s.to_am : s.to}</td>
                      <td>{s.departure}</td>
                      <td>{s.arrival}</td>
                      <td>ETB {s.price}</td>
                      <td><span className={`st ${s.status}`}>{s.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 3. ROUTES */}
        {tab === 'routes' && (
          <div className="card role-card">
            <h3>{am ? 'የተመደቡ እና ያሉ መስመሮች' : 'Assigned & Available Routes'}</h3>
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>{am ? 'መስመር' : 'Route'}</th>
                    <th>{am ? 'ርቀት' : 'Distance'}</th>
                    <th>{am ? 'ቆይታ' : 'Duration'}</th>
                    <th>{am ? 'ድግግሞሽ' : 'Frequency'}</th>
                    <th>{am ? 'ታሪፍ' : 'Tariff'}</th>
                  </tr>
                </thead>
                <tbody>
                  {data.allRoutes.map((r) => (
                    <tr key={r._id}>
                      <td><b>{(am && r.from_am) ? r.from_am : (r.from || 'Hossana')} → {(am && r.to_am) ? r.to_am : r.to}</b></td>
                      <td>{r.distance || '—'}</td>
                      <td>{r.duration}</td>
                      <td>{(am && r.frequency_am) ? r.frequency_am : r.frequency}</td>
                      <td>ETB {r.price}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* 4. NOTIFICATIONS & ANNOUNCEMENTS */}
        {tab === 'notifications' && (
          <div className="role-two-col">
            <div className="card role-card">
              <h3>🔔 {am ? 'የስርዓት እና የአስተዳዳሪ ማሳወቂያዎች' : 'System & Admin Notifications'}</h3>
              {notifications.length === 0 ? <p className="muted">{am ? 'ምንም ማሳወቂያ የለም።' : 'No notifications.'}</p> : notifications.map((n) => (
                <div key={n._id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                  <b>{(am && n.title_am) ? n.title_am : n.title_en}</b>
                  <p className="muted" style={{ fontSize: 13 }}>{(am && n.message_am) ? n.message_am : n.message_en}</p>
                  <small className="muted">{new Date(n.createdAt).toLocaleString()}</small>
                </div>
              ))}
            </div>
            <div className="card role-card">
              <h3>📢 {am ? 'የጣቢያ ማስታወቂያዎች' : 'Station Announcements'}</h3>
              {data.announcements.length === 0 ? <p className="muted">{am ? 'ምንም ማስታወቂያ የለም።' : 'No announcements.'}</p> : data.announcements.map((a) => (
                <div key={a._id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                  <b>{(am && a.title_am) ? a.title_am : (a.title_en || a.title)}</b> <small className="muted">({a.date})</small>
                  <p className="muted" style={{ fontSize: 13 }}>{(am && a.body_am) ? a.body_am : (a.body_en || a.body)}</p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 5. LOST AND FOUND */}
        {tab === 'lostFound' && (
          <div className="role-two-col">
            <form className="card role-card" onSubmit={handleLostFoundSubmit}>
              <h3>{am ? 'በጉዞ ወቅት የጠፋ ወይም የተገኘ እቃ ሪፖርት ያድርጉ' : 'Report Lost or Found Item During Trip'}</h3>
              <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                <button type="button" className={`btn ${lfType === 'found' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setLfType('found')}>
                  {am ? 'የተገኘ እቃ አስገባ' : 'Submit Found Item'}
                </button>
                <button type="button" className={`btn ${lfType === 'lost' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setLfType('lost')}>
                  {am ? 'የጠፋ እቃ ሪፖርት አድርግ' : 'Report Lost Item'}
                </button>
              </div>
              <div className="role-form-stack">
                <input className="field" placeholder={am ? 'የእቃው ስም' : 'Item Name'} value={lfForm.itemName} onChange={(e) => setLfForm({ ...lfForm, itemName: e.target.value })} required />
                <input className="field" placeholder={am ? 'ምድብ (ቦርሳ፣ ስልክ፣ ቦርሳ...)' : 'Category (Bag, Phone, Wallet...)'} value={lfForm.category} onChange={(e) => setLfForm({ ...lfForm, category: e.target.value })} required />
                <input className="field" type="date" value={lfForm.date} onChange={(e) => setLfForm({ ...lfForm, date: e.target.value })} required />
                <input className="field" placeholder={am ? 'ቦታ / የአውቶቡስ ማቆሚያ' : 'Location / Bus Stop'} value={lfForm.location} onChange={(e) => setLfForm({ ...lfForm, location: e.target.value })} required />
                <input className="field" placeholder={am ? 'የአውቶቡስ ታርጋ / መለያ' : 'Bus Plate / Bus ID'} value={lfForm.busPlate} onChange={(e) => setLfForm({ ...lfForm, busPlate: e.target.value })} />
                <textarea className="field" rows="3" placeholder={am ? 'መግለጫ...' : 'Description...'} value={lfForm.description} onChange={(e) => setLfForm({ ...lfForm, description: e.target.value })} required />
                <input className="field" type="file" accept="image/*" onChange={(e) => setLfImage(e.target.files?.[0] || null)} />
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? (am ? 'በመላክ ላይ...' : 'Submitting...') : lfType === 'found' ? (am ? 'የተገኘ እቃ አስገባ' : 'Submit Found Item') : (am ? 'የጠፋ እቃ ላክ' : 'Submit Lost Item')}
                </button>
              </div>
            </form>

            <div className="card role-card">
              <h3>{am ? 'ያስገቧቸው የጠፉ እቃዎች ሪፖርት' : 'Your Submitted Lost Item Reports'}</h3>
              {data.myLostItems.length === 0 ? <p className="muted">{am ? 'እስካሁን የተላከ እቃ የለም።' : 'No items submitted yet.'}</p> : data.myLostItems.map((l) => (
                <div key={l._id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <b>{l.itemName}</b>
                    <span className={`st ${l.status}`}>{l.status}</span>
                  </div>
                  <small className="muted">{l.lostLocation} · {l.lostDate}</small>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 6. REPORT TO ADMIN */}
        {tab === 'report' && (
          <div className="role-two-col">
            <form className="card role-card" onSubmit={submitAdminReport}>
              <h3>📝 {am ? 'ቅሬታ፣ ችግር ወይም አስተያየት ለአስተዳዳሪ ይላኩ' : 'Submit Complaint, Problem, or Suggestion to Admin'}</h3>
              <div className="role-form-stack">
                <select className="field" value={reportForm.category} onChange={(e) => setReportForm({ ...reportForm, category: e.target.value })}>
                  <option value="Bus condition">{am ? 'የተሽከርካሪ / የአውቶቡስ ሁኔታ' : 'Vehicle / Bus Condition'}</option>
                  <option value="Schedule issue">{am ? 'የመርሃ ግብር / ስምሪት ችግር' : 'Schedule / Dispatch Issue'}</option>
                  <option value="Passenger behavior">{am ? 'የተሳፋሪ ጉዳይ' : 'Passenger Issue'}</option>
                  <option value="Route hazard">{am ? 'የመንገድ / መስመር አደጋ' : 'Route / Road Hazard'}</option>
                  <option value="Suggestion">{am ? 'አስተያየት / ጥቆማ' : 'Suggestion / Feedback'}</option>
                  <option value="Other">{am ? 'ሌላ' : 'Other'}</option>
                </select>
                <select className="field" value={reportForm.priority} onChange={(e) => setReportForm({ ...reportForm, priority: e.target.value })}>
                  <option value="Normal">{am ? 'መደበኛ ቅድሚያ' : 'Normal Priority'}</option>
                  <option value="High">{am ? 'ከፍተኛ ቅድሚያ' : 'High Priority'}</option>
                  <option value="Urgent">{am ? 'አስቸኳይ' : 'Urgent'}</option>
                </select>
                <input className="field" placeholder={am ? 'የአውቶቡስ ታርጋ / መለያ' : 'Bus Plate / Bus ID'} value={reportForm.busPlate} onChange={(e) => setReportForm({ ...reportForm, busPlate: e.target.value })} />
                <input className="field" placeholder={am ? 'ርዕስ' : 'Subject'} value={reportForm.subject} onChange={(e) => setReportForm({ ...reportForm, subject: e.target.value })} required />
                <textarea className="field" rows="4" placeholder={am ? 'ችግሩን ወይም አስተያየቱን ይግለጹ...' : 'Describe the issue or suggestion...'} value={reportForm.description} onChange={(e) => setReportForm({ ...reportForm, description: e.target.value })} required />
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? (am ? 'በመላክ ላይ...' : 'Sending...') : (am ? 'ሪፖርቱን ለአስተዳዳሪ ላክ' : 'Send Report to Admin')}
                </button>
              </div>
            </form>

            <div className="card role-card">
              <h3>{am ? 'የላኳቸው ሪፖርቶች እና ምላሾች' : 'Your Submitted Reports & Responses'}</h3>
              {data.myReports.length === 0 ? <p className="muted">{am ? 'እስካሁን የተላከ ሪፖርት የለም።' : 'No reports submitted yet.'}</p> : data.myReports.map((r) => (
                <div key={r._id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between' }}>
                    <b>{r.complaintId} — {r.subject}</b>
                    <span className={`st ${r.status.replace(' ', '-')}`}>{r.status}</span>
                  </div>
                  <p className="muted" style={{ fontSize: 13 }}>{r.description}</p>
                  {r.adminResponse && (
                    <div className="admin-reply" style={{ marginTop: 6 }}><b>{am ? 'ምላሽ:' : 'Response:'}</b> {r.adminResponse}</div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}

        {/* 7. HELP & SUPPORT */}
        {tab === 'support' && (
          <div className="role-two-col">
            <div className="card role-card">
              <h3>🛟 {am ? 'የሹፌር እርዳታ እና የጣቢያ ስምሪት ድጋፍ' : 'Driver Help & Station Dispatch Support'}</h3>
              <p className="muted" style={{ marginBottom: 12 }}>
                {am
                  ? 'አስቸኳይ የመንገድ ድጋፍ፣ የመርሃ ግብር ለውጥ ወይም የተርሚናል እገዛ ይፈልጋሉ? ከHZTMS ኦፕሬሽን ጋር በቀጥታ ይገናኙ፡'
                  : 'Need urgent roadside assistance, schedule changes, or terminal dispatch help? Contact HZTMS Operations directly:'}
              </p>
              <p>📞 <b>{am ? 'አስቸኳይ ስምሪት:' : 'Emergency Dispatch:'}</b> +251 46 000 0000</p>
              <p>✉️ <b>{am ? 'የኦፕሬሽን ኢሜይል:' : 'Operations Email:'}</b> info@hztms.et</p>
              <p>📍 <b>{am ? 'ዋና ቢሮ:' : 'Main Office:'}</b> {am ? 'ሆሳና ዋና የአውቶቡስ መናኸሪያ፣ ቢሮ 101' : 'Hossana Central Bus Terminal, Room 101'}</p>
            </div>
            <form className="card role-card" onSubmit={submitSupport}>
              <h3>{am ? 'የድጋፍ ጥያቄ ላክ' : 'Send Support Request'}</h3>
              <div className="role-form-stack">
                <input className="field" placeholder={am ? 'ርዕስ' : 'Subject'} value={supportMsg.subject} onChange={(e) => setSupportMsg({ ...supportMsg, subject: e.target.value })} required />
                <textarea className="field" rows="4" placeholder={am ? 'እንዴት ልንረዳዎ እንችላለን?' : 'How can we help?'} value={supportMsg.message} onChange={(e) => setSupportMsg({ ...supportMsg, message: e.target.value })} required />
                <button type="submit" className="btn btn-primary" disabled={saving}>{am ? 'መልእክት ላክ' : 'Send Message'}</button>
              </div>
            </form>
          </div>
        )}

        {/* 8. PROFILE MANAGEMENT */}
        {tab === 'profile' && <ProfileSettingsPanel showDriverFields />}
      </main>
    </div>
  );
}
