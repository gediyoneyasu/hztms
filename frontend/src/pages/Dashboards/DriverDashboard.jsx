import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL, resolveImageUrl } from '../../utils/constants.js';
import { uploadImage, uploadDocument } from '../../services/uploadService.js';
import ProfileSettingsPanel from '../../components/dashboard/ProfileSettingsPanel.jsx';
import TicketScannerPanel from './components/TicketScannerPanel.jsx';
import Modal from '../../components/ui/Modal/Modal.jsx';
import './RoleDashboards.css';

const INCIDENT_CATEGORIES = [
  { value: 'Bus / Vehicle Problem', en: 'Vehicle Problem', am: 'የተሽከርካሪ / የአውቶቡስ ችግር' },
  { value: 'Accident / Emergency', en: 'Accident / Emergency', am: 'አደጋ / አስቸኳይ ሁኔታ' },
  { value: 'Trip Delay', en: 'Trip Delay', am: 'የጉዞ መዘግየት' },
  { value: 'Passenger-Related Problem', en: 'Passenger-Related Problem', am: 'ከተሳፋሪ ጋር የተያያዘ ችግር' },
  { value: 'Other Operational Incident', en: 'Other Operational Incident', am: 'ሌላ የስራ ሂደት ክስተት' },
];

export default function DriverDashboard() {
  const { user, logout } = useAuth();
  const { lang, setLang } = useLanguage();
  const am = lang === 'am';
  const navigate = useNavigate();

  // Navigation: 'dashboard' | 'assignedTrips' | 'lostFound' | 'incidents' | 'support' | 'profile'
  // (Find a Trip removed as requested)
  const [navTab, setNavTab] = useState('dashboard');
  const [tripGroupFilter, setTripGroupFilter] = useState('Pending Acceptance'); // 'Pending Acceptance' | 'Accepted' | 'Active' | 'Completed' | 'ALL'
  const [mobileOpen, setMobileOpen] = useState(false);

  const [data, setData] = useState({
    summary: { totalAssigned: 0, pendingAcceptance: 0, accepted: 0, active: 0, completed: 0, declined: 0 },
    assignedTrips: [],
    allRoutes: [],
    myReports: [],
    myLostItems: [],
    myFoundItems: [],
    myIncidents: [],
    myScans: [],
    announcements: [],
  });
  const [notifications, setNotifications] = useState([]);

  // Trip Modals
  const [detailsTrip, setDetailsTrip] = useState(null);
  const [declineTrip, setDeclineTrip] = useState(null);
  const [declineReason, setDeclineReason] = useState('');

  // Lost & Found
  const [lfType, setLfType] = useState('found'); // 'found' | 'lost'
  const [lfForm, setLfForm] = useState({
    itemName: '',
    category: '',
    tripInfo: '',
    description: '',
    date: new Date().toISOString().slice(0, 10),
    location: '',
    busPlate: user?.assignedBusId || '',
    contactPhone: user?.phone || '',
  });
  const [lfImage, setLfImage] = useState(null);

  // Incident Reporting Form
  const [incForm, setIncForm] = useState({
    tripAssignmentId: '',
    category: 'Bus / Vehicle Problem',
    severity: 'Medium',
    incidentDate: new Date().toISOString().slice(0, 10),
    location: '',
    description: '',
  });
  const [incEvidenceFile, setIncEvidenceFile] = useState(null);

  // Help & Support / Admin Communication
  const [reportForm, setReportForm] = useState({
    category: 'Bus condition',
    subject: '',
    description: '',
    busPlate: user?.assignedBusId || '',
    priority: 'Normal',
  });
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
      if (dashRes.ok) {
        setData(dashJson);
        const trips = dashJson.assignedTrips || [];
        if (trips.length > 0) {
          setIncForm((prev) => ({
            ...prev,
            tripAssignmentId: prev.tripAssignmentId || trips[0]._id,
          }));
        }
      }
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
    setTimeout(() => setToast(''), 3400);
  };

  // Accept or Decline Assigned Trip
  const handleRespondTrip = async (tripId, response, reason = '') => {
    setErr('');
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/driver/trip-assignments/${tripId}/respond`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({ response, declineReason: reason }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || (am ? 'ምላሽ መላክ አልተቻለም' : 'Failed to respond to trip'));
      setDeclineTrip(null);
      setDeclineReason('');
      showToast(
        response === 'Accepted'
          ? (am ? `ጉዞ ${json.tripId} ተቀብለዋል!` : `Trip ${json.tripId} accepted! Admin updated.`)
          : (am ? `ጉዞ ${json.tripId} አልተቀበሉም፤ አስተዳዳሪው ተሳውቋል።` : `Trip ${json.tripId} declined; Admin notified.`)
      );
      await loadData();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  // Confirm Departure (Accepted -> Active) or Confirm Arrival (Active -> Completed)
  const handleTripProgress = async (tripId, action) => {
    setErr('');
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/driver/trip-assignments/${tripId}/status`, {
        method: 'PUT',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({ action }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || (am ? 'ሁኔታ ማዘመን አልተቻለም' : 'Failed to update trip status'));
      showToast(
        json.status === 'Active'
          ? (am ? `መነሻ ተረጋግጧል — ጉዞ ${json.tripId} አሁን ንቁ ነው!` : `Departure confirmed — Trip ${json.tripId} is now Active!`)
          : (am ? `መድረሻ ተረጋግጧል — ጉዞ ${json.tripId} ተጠናቋል!` : `Arrival confirmed — Trip ${json.tripId} is Completed!`)
      );
      await loadData();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  // Lost & Found Submission
  const handleLostFoundSubmit = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      let imageUrl = '';
      if (lfImage) imageUrl = await uploadImage(lfImage);
      const selectedTrip = data.assignedTrips.find((t) => t._id === lfForm.tripInfo || t.tripId === lfForm.tripInfo);
      const tripTag = selectedTrip
        ? `${selectedTrip.tripId} (${selectedTrip.departureLocation} → ${selectedTrip.destination}, Bus ${selectedTrip.busNumber})`
        : lfForm.tripInfo;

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
            description: tripTag ? `[Trip: ${tripTag}] ${lfForm.description}` : lfForm.description,
            foundDate: lfForm.date,
            foundLocation: lfForm.location,
            busPlate: selectedTrip?.busNumber || lfForm.busPlate,
            foundBy: `${user.name} (Driver)`,
            userEmail: user.email,
            contactPhone: lfForm.contactPhone || user.phone || 'N/A',
            postedByRole: 'Driver',
            imageUrl,
          }),
        });
        if (!res.ok) throw new Error(am ? 'የተገኘ እቃ መላክ አልተቻለም' : 'Failed to submit found item');
        showToast(am ? 'የተገኘ እቃ ወደ ጠፋ/ተገኘ ኦፊሰር ተልኳል!' : 'Found item submitted to Lost & Found Office!');
      } else {
        const res = await fetch(`${API_URL}/lost-found/lost`, {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${user.token}`,
          },
          body: JSON.stringify({
            bookingId: selectedTrip?.tripId || 'DRIVER-REPORT',
            reporterName: user.name,
            reporterRole: 'Driver',
            itemName: lfForm.itemName,
            category: lfForm.category,
            description: tripTag ? `[Trip: ${tripTag}] ${lfForm.description}` : lfForm.description,
            lostDate: lfForm.date,
            lostLocation: lfForm.location,
            busPlate: selectedTrip?.busNumber || lfForm.busPlate,
            userEmail: user.email,
            contactPhone: lfForm.contactPhone || user.phone || 'N/A',
            imageUrl,
          }),
        });
        if (!res.ok) throw new Error(am ? 'የጠፋ እቃ ሪፖርት መላክ አልተቻለም' : 'Failed to submit lost item');
        showToast(am ? 'የጠፋ እቃ ሪፖርት ተልኳል!' : 'Lost item report submitted to Lost & Found Office!');
      }
      setLfForm({ ...lfForm, itemName: '', category: '', tripInfo: '', description: '', location: '' });
      setLfImage(null);
      e.target.reset();
      loadData();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  // Incident Report Submission
  const handleIncidentSubmit = async (e) => {
    e.preventDefault();
    setErr('');
    if (!incForm.tripAssignmentId) {
      setErr(am ? 'እባክዎ ጉዞ ይምረጡ።' : 'Please select an assigned trip.');
      return;
    }
    setSaving(true);
    try {
      let evidenceUrl = '';
      if (incEvidenceFile) {
        if (incEvidenceFile.type?.startsWith('image/')) {
          evidenceUrl = await uploadImage(incEvidenceFile);
        } else {
          const uploaded = await uploadDocument(incEvidenceFile);
          evidenceUrl = uploaded.url || '';
        }
      }
      const res = await fetch(`${API_URL}/driver/incidents`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({
          ...incForm,
          evidenceUrl,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.message || (am ? 'የክስተት ሪፖርት መላክ አልተቻለም' : 'Failed to submit incident report'));
      setIncForm({
        tripAssignmentId: data.assignedTrips[0]?._id || '',
        category: 'Bus / Vehicle Problem',
        severity: 'Medium',
        incidentDate: new Date().toISOString().slice(0, 10),
        location: '',
        description: '',
      });
      setIncEvidenceFile(null);
      e.target.reset();
      showToast(am ? `የክስተት ሪፖርት (${json.incidentCode}) ተልኳል፤ አስተዳዳሪው ተሳውቋል!` : `Incident report (${json.incidentCode}) submitted & Admin notified!`);
      await loadData();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  // Support / General Admin Report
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
      showToast(am ? 'ሪፖርቱ በቀጥታ ለአስተዳዳሪው ተልኳል!' : 'Report submitted directly to Admin!');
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

  const handleLogout = () => {
    logout();
    navigate('/');
  };

  const statusBadgeClass = (st) => {
    if (st === 'Completed' || st === 'Accepted') return 'Confirmed';
    if (st === 'Active' || st === 'Pending Acceptance') return 'Pending';
    if (st === 'Declined' || st === 'Cancelled') return 'Cancelled';
    return 'Available';
  };

  const summary = data.summary || {
    totalAssigned: data.assignedTrips.length,
    pendingAcceptance: data.assignedTrips.filter((t) => t.status === 'Pending Acceptance').length,
    accepted: data.assignedTrips.filter((t) => t.status === 'Accepted').length,
    active: data.assignedTrips.filter((t) => t.status === 'Active').length,
    completed: data.assignedTrips.filter((t) => t.status === 'Completed').length,
  };

  const filteredTrips = data.assignedTrips.filter((t) =>
    tripGroupFilter === 'ALL' ? true : t.status === tripGroupFilter
  );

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

        <button type="button" className={navTab === 'dashboard' ? 'active' : ''} onClick={() => { setNavTab('dashboard'); setMobileOpen(false); }}>
          📊 {am ? 'ዳሽቦርድ' : 'Dashboard'}
        </button>
        <button type="button" className={navTab === 'assignedTrips' ? 'active' : ''} onClick={() => { setNavTab('assignedTrips'); setMobileOpen(false); }}>
          <span>🚌 {am ? 'የተመደቡ ጉዞዎች' : 'Assigned Trips'}</span>
          {summary.pendingAcceptance > 0 && <span className="side-badge">{summary.pendingAcceptance}</span>}
        </button>
        <button type="button" className={navTab === 'scanner' ? 'active' : ''} onClick={() => { setNavTab('scanner'); setMobileOpen(false); }}>
          📷 {am ? 'የቲኬት ስካነር' : 'Ticket Scanner'}
        </button>
        <button type="button" className={navTab === 'lostFound' ? 'active' : ''} onClick={() => { setNavTab('lostFound'); setMobileOpen(false); }}>
          🔍 {am ? 'የጠፋ እና የተገኘ እቃ' : 'Lost & Found'}
        </button>
        <button type="button" className={navTab === 'incidents' ? 'active' : ''} onClick={() => { setNavTab('incidents'); setMobileOpen(false); }}>
          ⚠️ {am ? 'የክስተት ሪፖርቶች' : 'Incident Reports'} ({data.myIncidents?.length || 0})
        </button>
        <button type="button" className={navTab === 'support' ? 'active' : ''} onClick={() => { setNavTab('support'); setMobileOpen(false); }}>
          🛟 {am ? 'እርዳታ እና ድጋፍ' : 'Help & Support'}
        </button>
        <button type="button" className={navTab === 'profile' ? 'active' : ''} onClick={() => { setNavTab('profile'); setMobileOpen(false); }}>
          👤 {am ? 'የእኔ መገለጫ' : 'My Profile'}
        </button>
        <button type="button" className="role-logout" onClick={handleLogout}>
          🚪 {am ? 'ውጣ (Sign Out)' : 'Sign Out'}
        </button>
      </aside>

      <main className="role-main">
        <div className="role-header">
          <div>
            <h1>{am ? `እንኳን ደህና መጡ፣ ${user?.name}` : `Welcome, ${user?.name}`}</h1>
            <small className="muted">
              {am ? 'የመንጃ ፈቃድ:' : 'License:'} <b>{user?.licenseNumber || '—'}</b> · {user?.email}
            </small>
          </div>
          {summary.pendingAcceptance > 0 && (
            <button
              type="button"
              className="btn btn-primary"
              style={{ padding: '8px 14px', fontSize: 13 }}
              onClick={() => { setNavTab('assignedTrips'); setTripGroupFilter('Pending Acceptance'); }}
            >
              ⏳ {summary.pendingAcceptance} {am ? 'ምላሽ የሚጠብቅ ጉዞ' : 'Pending Trip Acceptance'}
            </button>
          )}
        </div>

        {toast && <div className="role-success">✅ {toast}</div>}
        {err && <div className="booking-error">{err}</div>}

        {/* 1. DASHBOARD SUMMARY */}
        {navTab === 'dashboard' && (
          <>
            <div className="role-kpi-grid">
              <div className="card role-kpi" style={{ cursor: 'pointer' }} onClick={() => { setNavTab('assignedTrips'); setTripGroupFilter('ALL'); }}>
                <span>📋</span><div><b>{summary.totalAssigned}</b><small>{am ? 'ጠቅላላ የተመደቡ ጉዞዎች' : 'Total Assigned Trips'}</small></div>
              </div>
              <div className="card role-kpi" style={{ cursor: 'pointer' }} onClick={() => { setNavTab('assignedTrips'); setTripGroupFilter('Pending Acceptance'); }}>
                <span>⏳</span><div><b>{summary.pendingAcceptance}</b><small>{am ? 'ምላሽ የሚጠብቁ' : 'Pending Acceptance'}</small></div>
              </div>
              <div className="card role-kpi" style={{ cursor: 'pointer' }} onClick={() => { setNavTab('assignedTrips'); setTripGroupFilter('Accepted'); }}>
                <span>👍</span><div><b>{summary.accepted}</b><small>{am ? 'የተቀበሏቸው ጉዞዎች' : 'Accepted Trips'}</small></div>
              </div>
              <div className="card role-kpi" style={{ cursor: 'pointer' }} onClick={() => { setNavTab('assignedTrips'); setTripGroupFilter('Active'); }}>
                <span>🚦</span><div><b>{summary.active}</b><small>{am ? 'በሂደት ላይ (ንቁ)' : 'Active Trips'}</small></div>
              </div>
              <div className="card role-kpi" style={{ cursor: 'pointer' }} onClick={() => { setNavTab('assignedTrips'); setTripGroupFilter('Completed'); }}>
                <span>✅</span><div><b>{summary.completed}</b><small>{am ? 'የተጠናቀቁ ጉዞዎች' : 'Completed Trips'}</small></div>
              </div>
            </div>

            <div className="card role-card">
              <div className="role-toolbar">
                <h3 style={{ margin: 0 }}>🚌 {am ? 'የቅርብ ጊዜ የጉዞ ምደባዎች' : 'Recent Trip Assignments'}</h3>
                <button type="button" className="btn btn-primary" style={{ padding: '7px 14px', fontSize: 13 }} onClick={() => setNavTab('assignedTrips')}>
                  {am ? 'ሁሉንም የተመደቡ ጉዞዎች እይ →' : 'Manage All Assigned Trips →'}
                </button>
              </div>
              {data.assignedTrips.length === 0 ? (
                <p className="muted">
                  {am ? 'እስካሁን በአስተዳዳሪ የተመደበልዎ ጉዞ የለም።' : 'No trips have been assigned to you by Admin yet.'}
                </p>
              ) : (
                <div className="tw">
                  <table>
                    <thead>
                      <tr>
                        <th>{am ? 'የጉዞ መለያ' : 'Trip ID'}</th>
                        <th>{am ? 'መነሻ → መድረሻ' : 'Route'}</th>
                        <th>{am ? 'ቀን እና ሰዓት' : 'Date & Time'}</th>
                        <th>{am ? 'አውቶቡስ / ተሳፋሪ' : 'Bus / Passengers'}</th>
                        <th>{am ? 'ሁኔታ' : 'Status'}</th>
                        <th>{am ? 'ተግባር' : 'Action'}</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data.assignedTrips.slice(0, 5).map((t) => (
                        <tr key={t._id}>
                          <td><b>{t.tripId}</b></td>
                          <td>{t.departureLocation} → {t.destination}</td>
                          <td>{t.travelDate} · {t.departureTime}</td>
                          <td>{t.busNumber} ({t.busType}) · {t.passengerCount} {am ? 'ሰዎች' : 'pax'}</td>
                          <td><span className={`st ${statusBadgeClass(t.status)}`}>{t.status}</span></td>
                          <td>
                            <button
                              type="button"
                              className="btn btn-outline"
                              style={{ padding: '5px 10px', fontSize: 12 }}
                              onClick={() => { setNavTab('assignedTrips'); setTripGroupFilter(t.status); setDetailsTrip(t); }}
                            >
                              {am ? 'ዝርዝር እይ' : 'View Details'}
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>

            <div className="role-two-col">
              <div className="card role-card">
                <h3>🔔 {am ? 'አስፈላጊ ማሳወቂያዎች' : 'Notifications & Important Updates'}</h3>
                {notifications.length === 0 ? <p className="muted">{am ? 'ምንም ማሳወቂያ የለም።' : 'No notifications.'}</p> : notifications.slice(0, 8).map((n) => (
                  <div key={n._id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                    <b>{(am && n.title_am) ? n.title_am : n.title_en}</b>
                    <p className="muted" style={{ fontSize: 13 }}>{(am && n.message_am) ? n.message_am : n.message_en}</p>
                    <small className="muted">{new Date(n.createdAt).toLocaleString()}</small>
                  </div>
                ))}
              </div>
              <div className="card role-card">
                <h3>📢 {am ? 'የጣቢያ ማስታወቂያዎች' : 'Station Announcements'}</h3>
                {data.announcements.length === 0 ? <p className="muted">{am ? 'ምንም ማስታወቂያ የለም።' : 'No announcements.'}</p> : data.announcements.map((a) => (
                  <div key={a._id} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                    <b>{(am && a.title_am) ? a.title_am : (a.title_en || a.title)}</b> <small className="muted">({a.date})</small>
                    <p className="muted" style={{ fontSize: 13 }}>{(am && a.body_am) ? a.body_am : (a.body_en || a.body)}</p>
                  </div>
                ))}
              </div>
            </div>
          </>
        )}

        {/* 2. ASSIGNED TRIPS */}
        {navTab === 'assignedTrips' && (
          <div className="card role-card">
            <div className="role-toolbar">
              <h3 style={{ margin: 0 }}>🚌 {am ? 'በአስተዳዳሪ የተመደቡ ጉዞዎች' : 'Assigned Trips (Assigned by Admin)'}</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[
                  { id: 'Pending Acceptance', label: am ? `ምላሽ የሚጠብቁ (${summary.pendingAcceptance})` : `Pending Acceptance (${summary.pendingAcceptance})` },
                  { id: 'Accepted', label: am ? `የተቀበሉ (${summary.accepted})` : `Accepted (${summary.accepted})` },
                  { id: 'Active', label: am ? `ንቁ ጉዞዎች (${summary.active})` : `Active (${summary.active})` },
                  { id: 'Completed', label: am ? `የተጠናቀቁ (${summary.completed})` : `Completed (${summary.completed})` },
                  { id: 'ALL', label: am ? `ሁሉም (${summary.totalAssigned})` : `All (${summary.totalAssigned})` },
                ].map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    className={`btn ${tripGroupFilter === f.id ? 'btn-primary' : 'btn-outline'}`}
                    style={{ padding: '6px 12px', fontSize: 12 }}
                    onClick={() => setTripGroupFilter(f.id)}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredTrips.length === 0 ? (
              <p className="muted">
                {am ? 'በዚህ ምድብ ውስጥ የተመደበ ጉዞ የለም።' : `No assigned trips under "${tripGroupFilter}".`}
              </p>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: 16 }}>
                {filteredTrips.map((t) => (
                  <article
                    key={t._id}
                    className="card"
                    style={{
                      padding: 18,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 10,
                      borderLeft:
                        t.status === 'Completed'
                          ? '4px solid #16a34a'
                          : t.status === 'Active'
                            ? '4px solid #d97706'
                            : t.status === 'Declined' || t.status === 'Cancelled'
                              ? '4px solid #ef4444'
                              : '4px solid var(--primary)',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
                      <b>🆔 {t.tripId}</b>
                      <span className={`st ${statusBadgeClass(t.status)}`}>{t.status}</span>
                    </div>

                    <div style={{ fontSize: 16.5, fontWeight: 700 }}>
                      {t.departureLocation} → {t.destination}
                    </div>

                    <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 6, fontSize: 13, lineHeight: 1.55 }}>
                      <div><b>1. {am ? 'መለያ:' : 'Trip ID:'}</b> {t.tripId}</div>
                      <div><b>2. {am ? 'መነሻ:' : 'From:'}</b> {t.departureLocation}</div>
                      <div><b>3. {am ? 'መድረሻ:' : 'To:'}</b> {t.destination}</div>
                      <div><b>4. {am ? 'የጉዞ ቀን:' : 'Travel Date:'}</b> {t.travelDate}</div>
                      <div><b>5. {am ? 'መነሻ ሰዓት:' : 'Departure:'}</b> {t.departureTime}</div>
                      <div><b>6. {am ? 'አውቶቡስ ቁጥር:' : 'Bus No:'}</b> {t.busNumber}</div>
                      <div><b>7. {am ? 'የአውቶቡስ ዓይነት:' : 'Bus Type:'}</b> {t.busType}</div>
                      <div><b>8. {am ? 'ተሳፋሪ ብዛት:' : 'Passengers:'}</b> {t.passengerCount}</div>
                    </div>

                    {t.instructions && (
                      <div style={{ fontSize: 12.5, padding: '8px 10px', borderRadius: 8, background: 'var(--bg-soft, #f8fafc)', border: '1px solid var(--border, #e2e8f0)' }}>
                        <b>{am ? 'የአስተዳዳሪ መመሪያ:' : 'Instructions:'}</b> {t.instructions}
                      </div>
                    )}
                    {t.declineReason && (
                      <div style={{ fontSize: 12.5, padding: '8px 10px', borderRadius: 8, background: '#fef2f2', color: '#991b1b' }}>
                        <b>{am ? 'ያልተቀበሉበት ምክንያት:' : 'Decline Reason:'}</b> {t.declineReason}
                      </div>
                    )}

                    <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', marginTop: 4 }}>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ padding: '6px 12px', fontSize: 12 }}
                        onClick={() => setDetailsTrip(t)}
                      >
                        👁️ {am ? 'ዝርዝር እይ' : 'View Details'}
                      </button>

                      {t.status === 'Pending Acceptance' && (
                        <>
                          <button
                            type="button"
                            className="btn btn-primary"
                            style={{ padding: '6px 12px', fontSize: 12 }}
                            disabled={saving}
                            onClick={() => handleRespondTrip(t._id, 'Accepted')}
                          >
                            ✅ {am ? 'ጉዞ ተቀበል' : 'Accept Trip'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: '6px 12px', fontSize: 12, borderColor: '#ef4444', color: '#b91c1c' }}
                            disabled={saving}
                            onClick={() => { setDeclineReason(''); setDeclineTrip(t); }}
                          >
                            ❌ {am ? 'አትቀበል' : 'Decline Trip'}
                          </button>
                        </>
                      )}

                      {t.status === 'Accepted' && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ padding: '6px 12px', fontSize: 12 }}
                          disabled={saving}
                          onClick={() => handleTripProgress(t._id, 'confirm_departure')}
                        >
                          🚦 {am ? 'መነሻ አረጋግጥ' : 'Confirm Departure'}
                        </button>
                      )}

                      {t.status === 'Active' && (
                        <button
                          type="button"
                          className="btn btn-primary"
                          style={{ padding: '6px 12px', fontSize: 12, background: '#16a34a', borderColor: '#16a34a' }}
                          disabled={saving}
                          onClick={() => handleTripProgress(t._id, 'confirm_arrival')}
                        >
                          🏁 {am ? 'መድረሻ አረጋግጥ' : 'Confirm Arrival'}
                        </button>
                      )}

                      {['Accepted', 'Active'].includes(t.status) && (
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ padding: '6px 12px', fontSize: 12, borderColor: '#f59e0b', color: '#b45309' }}
                          onClick={() => {
                            setIncForm((prev) => ({ ...prev, tripAssignmentId: t._id }));
                            setNavTab('incidents');
                          }}
                        >
                          ⚠️ {am ? 'ክስተት ሪፖርት' : 'Report Incident'}
                        </button>
                      )}
                    </div>
                  </article>
                ))}
              </div>
            )}
          </div>
        )}

        {/* 3. LOST & FOUND */}
        {navTab === 'lostFound' && (
          <div className="role-two-col">
            <form className="card role-card" onSubmit={handleLostFoundSubmit}>
              <h3>🔍 {am ? 'በጉዞ ወቅት የጠፋ ወይም የተገኘ እቃ ሪፖርት ያድርጉ' : 'Report Lost or Found Item During Trip'}</h3>
              <div style={{ display: 'flex', gap: 8, marginBottom: 14 }}>
                <button type="button" className={`btn ${lfType === 'found' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setLfType('found')}>
                  {am ? 'የተገኘ እቃ አስገባ' : 'Report Found Item'}
                </button>
                <button type="button" className={`btn ${lfType === 'lost' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setLfType('lost')}>
                  {am ? 'የጠፋ እቃ ሪፖርት አድርግ' : 'Report Lost Item'}
                </button>
              </div>
              <div className="role-form-stack">
                <select className="field" value={lfForm.tripInfo} onChange={(e) => setLfForm({ ...lfForm, tripInfo: e.target.value })}>
                  <option value="">{am ? '-- የተመደበ ጉዞ ይምረጡ (አማራጭ) --' : '-- Link Assigned Trip (Optional) --'}</option>
                  {data.assignedTrips.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.tripId} | {t.departureLocation} → {t.destination} ({t.travelDate})
                    </option>
                  ))}
                </select>
                <input className="field" placeholder={am ? 'የእቃው ስም *' : 'Item Name *'} value={lfForm.itemName} onChange={(e) => setLfForm({ ...lfForm, itemName: e.target.value })} required />
                <input className="field" placeholder={am ? 'ምድብ (ቦርሳ፣ ስልክ፣ መታወቂያ...) *' : 'Category (Bag, Phone, ID...) *'} value={lfForm.category} onChange={(e) => setLfForm({ ...lfForm, category: e.target.value })} required />
                <input className="field" type="date" value={lfForm.date} onChange={(e) => setLfForm({ ...lfForm, date: e.target.value })} required />
                <input className="field" placeholder={am ? 'ቦታ / መቆሚያ *' : 'Location Found / Lost *'} value={lfForm.location} onChange={(e) => setLfForm({ ...lfForm, location: e.target.value })} required />
                <input className="field" placeholder={am ? 'የአውቶቡስ ቁጥር' : 'Bus Number'} value={lfForm.busPlate} onChange={(e) => setLfForm({ ...lfForm, busPlate: e.target.value })} />
                <textarea className="field" rows="3" placeholder={am ? 'ዝርዝር መግለጫ...' : 'Item description & details...'} value={lfForm.description} onChange={(e) => setLfForm({ ...lfForm, description: e.target.value })} required />
                <input className="field" type="file" accept="image/*" onChange={(e) => setLfImage(e.target.files?.[0] || null)} />
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? (am ? 'በመላክ ላይ...' : 'Submitting...') : lfType === 'found' ? (am ? 'ለጠፋ/ተገኘ ኦፊሰር አስገባ' : 'Submit Found Item Report') : (am ? 'የጠፋ እቃ ሪፖርት ላክ' : 'Submit Lost Item Report')}
                </button>
              </div>
            </form>

            <div className="card role-card">
              <h3>{am ? 'ያስገቧቸው የጠፉ እና የተገኙ እቃዎች ሪፖርቶች' : 'Your Submitted Lost & Found Reports'}</h3>
              {data.myLostItems.length === 0 && (!data.myFoundItems || data.myFoundItems.length === 0) ? (
                <p className="muted">{am ? 'እስካሁን የተላከ እቃ የለም።' : 'No lost or found reports submitted yet.'}</p>
              ) : (
                <>
                  {(data.myFoundItems || []).map((f) => (
                    <div key={`f-${f._id}`} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <b>[Found] {f.itemName}</b>
                        <span className={`st ${f.status.replace(' ', '-')}`}>{f.status}</span>
                      </div>
                      <small className="muted">{f.foundLocation} · {f.foundDate}</small>
                    </div>
                  ))}
                  {data.myLostItems.map((l) => (
                    <div key={`l-${l._id}`} style={{ padding: '10px 0', borderBottom: '1px solid var(--border)' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                        <b>[Lost] {l.itemName}</b>
                        <span className={`st ${l.status.replace(' ', '-')}`}>{l.status}</span>
                      </div>
                      <small className="muted">{l.lostLocation} · {l.lostDate} · {l.bookingId}</small>
                    </div>
                  ))}
                </>
              )}
            </div>
          </div>
        )}

        {/* 4. INCIDENT REPORTS */}
        {navTab === 'incidents' && (
          <div className="role-two-col">
            <form className="card role-card" onSubmit={handleIncidentSubmit}>
              <h3>⚠️ {am ? 'የጉዞ ክስተት ሪፖርት ያስገቡ' : 'Report a Trip Incident'}</h3>
              <div className="role-form-stack">
                <label style={{ fontSize: 12.5, fontWeight: 700 }}>{am ? 'ጉዞ ይምረጡ (Trip ID) *' : 'Select Assigned Trip (Trip ID) *'}</label>
                <select
                  className="field"
                  value={incForm.tripAssignmentId}
                  onChange={(e) => setIncForm({ ...incForm, tripAssignmentId: e.target.value })}
                  required
                >
                  <option value="">{am ? '-- ጉዞ ይምረጡ --' : '-- Select Assigned Trip --'}</option>
                  {data.assignedTrips.map((t) => (
                    <option key={t._id} value={t._id}>
                      {t.tripId} · {t.departureLocation} → {t.destination} ({t.travelDate} · Bus {t.busNumber})
                    </option>
                  ))}
                </select>

                <label style={{ fontSize: 12.5, fontWeight: 700 }}>{am ? 'የክስተት ምድብ *' : 'Incident Category *'}</label>
                <select
                  className="field"
                  value={incForm.category}
                  onChange={(e) => setIncForm({ ...incForm, category: e.target.value })}
                >
                  {INCIDENT_CATEGORIES.map((c) => (
                    <option key={c.value} value={c.value}>{am ? c.am : c.en}</option>
                  ))}
                </select>

                <label style={{ fontSize: 12.5, fontWeight: 700 }}>{am ? 'ክብደት' : 'Severity'}</label>
                <select className="field" value={incForm.severity} onChange={(e) => setIncForm({ ...incForm, severity: e.target.value })}>
                  <option value="Low">{am ? 'ዝቅተኛ' : 'Low'}</option>
                  <option value="Medium">{am ? 'መካከለኛ' : 'Medium'}</option>
                  <option value="High">{am ? 'ከፍተኛ' : 'High'}</option>
                  <option value="Critical">{am ? 'አስቸኳይ / አደገኛ' : 'Critical'}</option>
                </select>

                <label style={{ fontSize: 12.5, fontWeight: 700 }}>{am ? 'ቀን *' : 'Date *'}</label>
                <input type="date" className="field" value={incForm.incidentDate} onChange={(e) => setIncForm({ ...incForm, incidentDate: e.target.value })} required />

                <input className="field" placeholder={am ? 'ቦታ (አማራጭ)' : 'Location where incident occurred (optional)'} value={incForm.location} onChange={(e) => setIncForm({ ...incForm, location: e.target.value })} />
                <textarea className="field" rows="3" placeholder={am ? 'የክስተቱን ዝርዝር ይግለጹ... *' : 'Describe the incident details... *'} value={incForm.description} onChange={(e) => setIncForm({ ...incForm, description: e.target.value })} required />

                <label style={{ fontSize: 12.5, fontWeight: 700 }}>{am ? 'ማስረጃ (ምስል ወይም ሰነድ - አማራጭ)' : 'Supporting Evidence (Photo/PDF - optional)'}</label>
                <input className="field" type="file" accept="image/*,.pdf,.doc,.docx" onChange={(e) => setIncEvidenceFile(e.target.files?.[0] || null)} />

                <button type="submit" className="btn btn-primary" disabled={saving || data.assignedTrips.length === 0}>
                  {saving ? (am ? 'በመላክ ላይ...' : 'Submitting...') : (am ? 'የክስተት ሪፖርት ላክ' : 'Submit Incident Report')}
                </button>
              </div>
            </form>

            <div className="card role-card">
              <h3>{am ? 'የላኳቸው የክስተት ሪፖርቶች' : 'Submitted Incident Reports'}</h3>
              {(!data.myIncidents || data.myIncidents.length === 0) ? (
                <p className="muted">{am ? 'እስካሁን የተላከ የክስተት ሪፖርት የለም።' : 'No incident reports submitted yet.'}</p>
              ) : (
                data.myIncidents.map((inc) => (
                  <div key={inc._id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                    <div style={{ display: 'flex', justifyContent: 'space-between', gap: 8 }}>
                      <b>{inc.incidentCode} — {inc.category}</b>
                      <span className={`st ${inc.status === 'Resolved' ? 'Confirmed' : 'Pending'}`}>{inc.status}</span>
                    </div>
                    <small className="muted">{inc.tripNumber} · {inc.routeLabel} · {inc.incidentDate || new Date(inc.createdAt).toLocaleDateString()}</small>
                    <p style={{ fontSize: 13, margin: '6px 0' }}>{inc.description}</p>
                    {inc.evidenceUrl && (
                      <a href={resolveImageUrl(inc.evidenceUrl)} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>
                        📎 {am ? 'ማስረጃ ክፈት' : 'View Supporting Evidence'}
                      </a>
                    )}
                    {inc.adminNote && (
                      <div className="admin-reply" style={{ marginTop: 6 }}><b>{am ? 'የአስተዳዳሪ ማስታወሻ:' : 'Admin Note:'}</b> {inc.adminNote}</div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* 5. HELP & SUPPORT + ADMIN COMMUNICATION */}
        {navTab === 'support' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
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
                <h3>✉️ {am ? 'ለአስተዳዳሪ የድጋፍ መልእክት ላክ' : 'Contact Admin Support'}</h3>
                <div className="role-form-stack">
                  <input className="field" placeholder={am ? 'ርዕስ' : 'Subject'} value={supportMsg.subject} onChange={(e) => setSupportMsg({ ...supportMsg, subject: e.target.value })} required />
                  <textarea className="field" rows="4" placeholder={am ? 'እንዴት ልንረዳዎ እንችላለን?' : 'How can we help?'} value={supportMsg.message} onChange={(e) => setSupportMsg({ ...supportMsg, message: e.target.value })} required />
                  <button type="submit" className="btn btn-primary" disabled={saving}>{am ? 'መልእክት ላክ' : 'Send Support Message'}</button>
                </div>
              </form>
            </div>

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
                  <input className="field" placeholder={am ? 'የአውቶቡስ ቁጥር' : 'Bus Number'} value={reportForm.busPlate} onChange={(e) => setReportForm({ ...reportForm, busPlate: e.target.value })} />
                  <input className="field" placeholder={am ? 'ርዕስ' : 'Subject'} value={reportForm.subject} onChange={(e) => setReportForm({ ...reportForm, subject: e.target.value })} required />
                  <textarea className="field" rows="4" placeholder={am ? 'ችግሩን ወይም አስተያየቱን ይግለጹ...' : 'Describe the issue or suggestion...'} value={reportForm.description} onChange={(e) => setReportForm({ ...reportForm, description: e.target.value })} required />
                  <button type="submit" className="btn btn-primary" disabled={saving}>
                    {saving ? (am ? 'በመላክ ላይ...' : 'Sending...') : (am ? 'ሪፖርቱን ለአስተዳዳሪ ላክ' : 'Send Report to Admin')}
                  </button>
                </div>
              </form>

              <div className="card role-card">
                <h3>{am ? 'የላኳቸው ሪፖርቶች እና የአስተዳዳሪ ምላሾች' : 'Your Submitted Reports & Admin Responses'}</h3>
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
          </div>
        )}

        {/* 5.5 TICKET SCANNER */}
        {navTab === 'scanner' && (
          <TicketScannerPanel
            token={user?.token}
            myScans={data.myScans || []}
            onScanned={loadData}
          />
        )}

        {/* 6. MY PROFILE */}
        {navTab === 'profile' && <ProfileSettingsPanel showDriverFields />}
      </main>

      {/* VIEW DETAILS MODAL */}
      <Modal open={!!detailsTrip} onClose={() => setDetailsTrip(null)}>
        {detailsTrip && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, fontSize: 14 }}>
            <h3 style={{ marginBottom: 4 }}>🚌 {am ? 'የጉዞ ዝርዝር መረጃ' : 'Trip Assignment Details'} — {detailsTrip.tripId}</h3>
            <div><b>{am ? 'የጉዞ መለያ:' : 'Trip ID:'}</b> {detailsTrip.tripId}</div>
            <div><b>{am ? 'መነሻ ቦታ:' : 'Departure Location:'}</b> {detailsTrip.departureLocation}</div>
            <div><b>{am ? 'መድረሻ:' : 'Destination:'}</b> {detailsTrip.destination}</div>
            <div><b>{am ? 'የጉዞ ቀን:' : 'Travel Date:'}</b> {detailsTrip.travelDate}</div>
            <div><b>{am ? 'መነሻ ሰዓት:' : 'Departure Time:'}</b> {detailsTrip.departureTime}</div>
            <div><b>{am ? 'የአውቶቡስ ቁጥር:' : 'Bus Number:'}</b> {detailsTrip.busNumber}</div>
            <div><b>{am ? 'የአውቶቡስ ዓይነት:' : 'Bus Type:'}</b> {detailsTrip.busType}</div>
            <div><b>{am ? 'የተሳፋሪ ብዛት:' : 'Passenger Count:'}</b> {detailsTrip.passengerCount}</div>
            <div><b>{am ? 'የጉዞ ሁኔታ:' : 'Trip Status:'}</b> <span className={`st ${statusBadgeClass(detailsTrip.status)}`}>{detailsTrip.status}</span></div>
            {detailsTrip.instructions && (
              <div className="admin-reply"><b>{am ? 'ተጨማሪ መመሪያ:' : 'Additional Instructions:'}</b> {detailsTrip.instructions}</div>
            )}
            {detailsTrip.declineReason && (
              <div style={{ padding: 10, borderRadius: 8, background: '#fef2f2', color: '#991b1b' }}>
                <b>{am ? 'ያልተቀበሉበት ምክንያት:' : 'Decline Reason:'}</b> {detailsTrip.declineReason}
              </div>
            )}
            {detailsTrip.departureConfirmedAt && <div><b>{am ? 'መነሻ የተረጋገጠበት:' : 'Departure Confirmed:'}</b> {new Date(detailsTrip.departureConfirmedAt).toLocaleString()}</div>}
            {detailsTrip.arrivalConfirmedAt && <div><b>{am ? 'መድረሻ የተረጋገጠበት:' : 'Arrival Confirmed:'}</b> {new Date(detailsTrip.arrivalConfirmedAt).toLocaleString()}</div>}
            <button type="button" className="btn btn-outline" onClick={() => setDetailsTrip(null)}>{am ? 'ዝጋ' : 'Close'}</button>
          </div>
        )}
      </Modal>

      {/* DECLINE TRIP REASON MODAL */}
      <Modal open={!!declineTrip} onClose={() => setDeclineTrip(null)}>
        {declineTrip && (
          <form
            onSubmit={(e) => {
              e.preventDefault();
              handleRespondTrip(declineTrip._id, 'Declined', declineReason);
            }}
            style={{ display: 'flex', flexDirection: 'column', gap: 12 }}
          >
            <h3>❌ {am ? `ጉዞ ${declineTrip.tripId}ን አለመቀበል` : `Decline Trip ${declineTrip.tripId}`}</h3>
            <p className="muted" style={{ fontSize: 13 }}>
              {declineTrip.departureLocation} → {declineTrip.destination} ({declineTrip.travelDate} · {declineTrip.departureTime})
            </p>
            <textarea
              className="field"
              rows="3"
              placeholder={am ? 'ጉዞውን ያልተቀበሉበትን ምክንያት ይግለጹ... *' : 'Please enter your reason for declining this trip... *'}
              value={declineReason}
              onChange={(e) => setDeclineReason(e.target.value)}
              required
            />
            <div style={{ display: 'flex', gap: 8, justifyContent: 'flex-end' }}>
              <button type="button" className="btn btn-outline" onClick={() => setDeclineTrip(null)}>{am ? 'ተመለስ' : 'Cancel'}</button>
              <button type="submit" className="btn btn-primary" style={{ background: '#dc2626', borderColor: '#dc2626' }} disabled={saving}>
                {saving ? (am ? 'በመላክ ላይ...' : 'Submitting...') : (am ? 'ምክንያቱን ላክ' : 'Confirm Decline')}
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
