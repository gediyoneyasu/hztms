import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL, resolveImageUrl } from '../../utils/constants.js';
import { uploadImage } from '../../services/uploadService.js';
import ProfileSettingsPanel from '../../components/dashboard/ProfileSettingsPanel.jsx';
import './RoleDashboards.css';

const ITEM_STATUSES = ['Reported', 'Found', 'Under Verification', 'Matched', 'Claim Pending', 'Returned', 'Closed', 'Rejected'];
const EMPLOYEE_ROLES = ['Admin', 'Driver', 'TicketOfficer', 'LostFoundOfficer', 'ComplaintOfficer'];
const PLACEHOLDER_IDS = ['ADMIN-OFFICE', 'ADMIN-ADDED', 'DIRECT-REPORT', 'DRIVER-REPORT', 'STAFF-REPORT', 'N/A', ''];

function resolveReportCategory(item, roleField) {
  if (item.reportCategory && ['Passenger', 'Guest', 'Employee'].includes(item.reportCategory)) {
    return item.reportCategory;
  }
  if (EMPLOYEE_ROLES.includes(item[roleField])) return 'Employee';
  const ref = String(item.transactionId || item.bookingId || '').trim().toUpperCase();
  if (ref && !PLACEHOLDER_IDS.includes(ref)) return 'Passenger';
  return 'Guest';
}

export default function LostFoundOfficerDashboard() {
  const { user, logout } = useAuth();
  const { lang, setLang } = useLanguage();
  const am = lang === 'am';
  const navigate = useNavigate();

  const [tab, setTab] = useState('overview');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [stats, setStats] = useState({ totalLost: 0, totalFound: 0, pendingReports: 0, matchedItems: 0, returnedItems: 0 });
  const [lostItems, setLostItems] = useState([]);
  const [foundItems, setFoundItems] = useState([]);
  const [suggestedMatches, setSuggestedMatches] = useState([]);
  const [notifications, setNotifications] = useState([]);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [reportSection, setReportSection] = useState('ALL'); // 'ALL' | 'Passenger' | 'Guest' | 'Employee'

  // Add Lost / Found forms
  const [newLost, setNewLost] = useState({
    itemName: '', category: '', description: '', lostDate: '', lostLocation: '', contactPhone: '', userEmail: '',
  });
  const [newFound, setNewFound] = useState({
    itemName: '', category: '', description: '', foundDate: '', foundLocation: '', foundBy: user?.name || 'Lost & Found Office', contactPhone: '+251 46 000 0000',
  });
  const [foundImgFile, setFoundImgFile] = useState(null);

  // Communication form
  const [commForm, setCommForm] = useState({ target: 'user', recipientEmail: '', subject: '', message: '' });

  const [toast, setToast] = useState('');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const loadOverview = useCallback(async () => {
    if (!user?.token) return;
    try {
      const [ovRes, notifRes] = await Promise.all([
        fetch(`${API_URL}/lost-found/officer/overview`, { headers: { Authorization: `Bearer ${user.token}` } }),
        fetch(`${API_URL}/notifications/user?email=${encodeURIComponent(user.email)}`, {
          headers: { Authorization: `Bearer ${user.token}` },
        }),
      ]);
      const ov = await ovRes.json();
      if (ovRes.ok) {
        setStats(ov.stats || {});
        setLostItems(ov.lostItems || []);
        setFoundItems(ov.foundItems || []);
        setSuggestedMatches(ov.suggestedMatches || []);
      }
      const nData = await notifRes.json();
      if (notifRes.ok) setNotifications(nData.notifications || []);
    } catch (e) {
      console.error(e);
    }
  }, [user]);

  useEffect(() => {
    loadOverview();
  }, [loadOverview]);

  const authFetch = (path, options = {}) =>
    fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
        Authorization: `Bearer ${user.token}`,
      },
    });

  const addLostItem = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      const res = await authFetch('/lost-found/lost', {
        method: 'POST',
        body: JSON.stringify({
          ...newLost,
          bookingId: 'DIRECT-REPORT',
          userEmail: newLost.userEmail || 'office@hztms.et',
        }),
      });
      if (!res.ok) throw new Error(am ? 'የጠፋ እቃ መጨመር አልተቻለም' : 'Failed to add lost item');
      setNewLost({ itemName: '', category: '', description: '', lostDate: '', lostLocation: '', contactPhone: '', userEmail: '' });
      showToast(am ? 'የጠፋ እቃ መዝገብ ታክሏል።' : 'Lost item record added.');
      loadOverview();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const addFoundItem = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      let imageUrl = '';
      if (foundImgFile) imageUrl = await uploadImage(foundImgFile);
      const res = await authFetch('/lost-found/admin/found', {
        method: 'POST',
        body: JSON.stringify({
          ...newFound,
          imageUrl,
          postedByRole: 'LostFoundOfficer',
          isPublished: true,
          status: 'Published',
        }),
      });
      if (!res.ok) throw new Error(am ? 'የተገኘ እቃ መጨመር አልተቻለም' : 'Failed to add found item');
      setNewFound({ itemName: '', category: '', description: '', foundDate: '', foundLocation: '', foundBy: user?.name || 'Lost & Found Office', contactPhone: '+251 46 000 0000' });
      setFoundImgFile(null);
      e.target.reset();
      showToast(am ? 'የተገኘ እቃ ታክሏል እና ይፋ ተደርጓል!' : 'Found item added & published!');
      loadOverview();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const updateLostStatus = async (id, status) => {
    await authFetch(`/lost-found/admin/lost/${id}`, { method: 'PUT', body: JSON.stringify({ status }) });
    showToast(am ? `የጠፋ እቃ ሁኔታ ወደ ${status} ተቀይሯል` : `Lost item status updated to ${status}`);
    loadOverview();
  };

  const updateFoundItem = async (id, body) => {
    await authFetch(`/lost-found/admin/found/${id}`, { method: 'PUT', body: JSON.stringify(body) });
    showToast(am ? 'የተገኘ እቃ መረጃ ተዘምኗል።' : 'Found item updated.');
    loadOverview();
  };

  const matchPair = async (lostItemId, foundItemId) => {
    const res = await authFetch('/lost-found/officer/match', {
      method: 'POST',
      body: JSON.stringify({ lostItemId, foundItemId }),
    });
    if (res.ok) {
      showToast(am ? 'እቃዎቹ ተዛምደዋል ተብሎ ምልክት ተደርጓል፤ ተሳፋሪውም እንዲያውቀው ተደርጓል!' : 'Items marked as Matched & passenger notified!');
      loadOverview();
    }
  };

  const sendComm = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      const res = await authFetch('/lost-found/officer/communicate', {
        method: 'POST',
        body: JSON.stringify(commForm),
      });
      if (!res.ok) throw new Error(am ? 'መልእክት መላክ አልተቻለም' : 'Failed to send message');
      showToast(am ? 'መልእክት ተልኳል!' : 'Communication sent!');
      setCommForm({ target: 'user', recipientEmail: '', subject: '', message: '' });
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const exportCsv = () => {
    const rows = [
      ['Type', 'Item Name', 'Category', 'Date', 'Location', 'Status', 'Contact'],
      ...lostItems.map((l) => ['Lost', l.itemName, l.category, l.lostDate, l.lostLocation, l.status, l.contactPhone]),
      ...foundItems.map((f) => ['Found', f.itemName, f.category, f.foundDate, f.foundLocation, f.status, f.contactPhone]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `lost-found-report-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const categories = ['ALL', ...new Set([...lostItems, ...foundItems].map((i) => i.category).filter(Boolean))];
  const filterItem = (item, locField, dateField) => {
    const q = searchTerm.trim().toLowerCase();
    const matchesQ = !q || [item.itemName, item.category, item[locField], item[dateField], item.description]
      .filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
    const matchesStatus = statusFilter === 'ALL' || item.status === statusFilter;
    const matchesCat = categoryFilter === 'ALL' || item.category === categoryFilter;
    return matchesQ && matchesStatus && matchesCat;
  };

  const filteredLost = lostItems
    .filter((l) => filterItem(l, 'lostLocation', 'lostDate'))
    .filter((l) => reportSection === 'ALL' || resolveReportCategory(l, 'reporterRole') === reportSection);
  const filteredFound = foundItems
    .filter((f) => filterItem(f, 'foundLocation', 'foundDate'))
    .filter((f) => reportSection === 'ALL' || resolveReportCategory(f, 'postedByRole') === reportSection);

  return (
    <div className="role-shell">
      <div className="role-mobile-bar">
        <b>🔍 {am ? 'የጠፋ እና የተገኘ እቃ ኦፊሰር' : 'Lost & Found Officer'}</b>
        <button type="button" className="admin-menu-toggle" onClick={() => setMobileOpen((v) => !v)}>
          {mobileOpen ? '✕' : '☰'}
        </button>
      </div>

      <aside className={`role-sidebar ${mobileOpen ? 'open' : ''}`}>
        <div className="role-side-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <b>🔍 {am ? 'የጠፋ/ተገኘ ቢሮ' : 'Lost & Found Office'}</b>
            <small>{user?.name}</small>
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
        <button type="button" className={tab === 'overview' ? 'active' : ''} onClick={() => { setTab('overview'); setMobileOpen(false); }}>📊 {am ? 'አጠቃላይ እይታ' : 'Dashboard Overview'}</button>
        <button type="button" className={tab === 'lost' ? 'active' : ''} onClick={() => { setTab('lost'); setMobileOpen(false); }}>🔍 {am ? `የጠፉ እቃዎች (${lostItems.length})` : `Lost Items (${lostItems.length})`}</button>
        <button type="button" className={tab === 'found' ? 'active' : ''} onClick={() => { setTab('found'); setMobileOpen(false); }}>📦 {am ? `የተገኙ እቃዎች (${foundItems.length})` : `Found Items (${foundItems.length})`}</button>
        <button type="button" className={tab === 'matching' ? 'active' : ''} onClick={() => { setTab('matching'); setMobileOpen(false); }}>🔗 {am ? `እቃ ማዛመድ (${suggestedMatches.length})` : `Item Matching (${suggestedMatches.length})`}</button>
        <button type="button" className={tab === 'claims' ? 'active' : ''} onClick={() => { setTab('claims'); setMobileOpen(false); }}>✅ {am ? 'የባለቤትነት ማረጋገጫ' : 'Claim Verification'}</button>
        <button type="button" className={tab === 'notifications' ? 'active' : ''} onClick={() => { setTab('notifications'); setMobileOpen(false); }}>🔔 {am ? 'ማሳወቂያዎች' : 'Notifications'}</button>
        <button type="button" className={tab === 'communicate' ? 'active' : ''} onClick={() => { setTab('communicate'); setMobileOpen(false); }}>✉️ {am ? 'መልእክት ልውውጥ' : 'Communication'}</button>
        <button type="button" className={tab === 'reports' ? 'active' : ''} onClick={() => { setTab('reports'); setMobileOpen(false); }}>📑 {am ? 'ሪፖርቶች' : 'Reports'}</button>
        <button type="button" className={tab === 'profile' ? 'active' : ''} onClick={() => { setTab('profile'); setMobileOpen(false); }}>👤 {am ? 'መገለጫ' : 'Profile'}</button>
        <button type="button" className="role-logout" onClick={() => { logout(); navigate('/'); }}>🚪 {am ? 'ውጣ' : 'Logout'}</button>
      </aside>

      <main className="role-main">
        <div className="role-header">
          <h1>{am ? 'የጠፋ እና የተገኘ እቃ ኦፊሰር ዳሽቦርድ' : 'Lost & Found Officer Dashboard'}</h1>
          <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
            <input
              className="field"
              style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid var(--border)', width: 200 }}
              placeholder={am ? 'ስም፣ ቦታ፣ ቀን ፈልግ...' : 'Search name, location, date...'}
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
            />
            <select className="field" style={{ padding: '8px 10px', borderRadius: 10, border: '1px solid var(--border)' }} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
              {categories.map((c) => <option key={c} value={c}>{c === 'ALL' ? (am ? 'ሁሉም ምድቦች' : 'All Categories') : c}</option>)}
            </select>
            <select className="field" style={{ padding: '8px 10px', borderRadius: 10, border: '1px solid var(--border)' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
              <option value="ALL">{am ? 'ሁሉም ሁኔታዎች' : 'All Statuses'}</option>
              {ITEM_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </div>
        </div>

        {toast && <div className="role-success">✅ {toast}</div>}
        {err && <div className="booking-error">{err}</div>}

        {tab === 'overview' && (
          <>
            <div className="role-kpi-grid">
              <div className="card role-kpi"><span>🔍</span><div><b>{stats.totalLost}</b><small>{am ? 'ጠቅላላ የጠፉ እቃዎች' : 'Total Lost Items'}</small></div></div>
              <div className="card role-kpi"><span>📦</span><div><b>{stats.totalFound}</b><small>{am ? 'ጠቅላላ የተገኙ እቃዎች' : 'Total Found Items'}</small></div></div>
              <div className="card role-kpi"><span>⏳</span><div><b>{stats.pendingReports}</b><small>{am ? 'በመጠባበቅ ላይ ያሉ' : 'Pending Reports'}</small></div></div>
              <div className="card role-kpi"><span>🔗</span><div><b>{stats.matchedItems}</b><small>{am ? 'የተዛመዱ እቃዎች' : 'Matched Items'}</small></div></div>
              <div className="card role-kpi"><span>🤝</span><div><b>{stats.returnedItems}</b><small>{am ? 'የተመለሱ እቃዎች' : 'Returned Items'}</small></div></div>
            </div>

            <div className="card role-card">
              <h3>{am ? 'የቅርብ ጊዜ የጠፉ እና የተገኙ እቃዎች ማጠቃለያ' : 'Recent Pending Lost & Found Reports'}</h3>
              <p className="muted">
                {am
                  ? 'የጠፉ እቃዎችን እና የተገኙ እቃዎችን ለማስተዳደር፣ ለማዛመድ፣ የባለቤትነት ጥያቄዎችን ለማረጋገጥ ወይም ሪፖርት ለማውጣት የጎን ማውጫውን ይጠቀሙ።'
                  : 'Use the sidebar to manage Lost Items, Found Items, run Item Matching, verify ownership claims, or generate reports.'}
              </p>
            </div>
          </>
        )}

        {tab === 'lost' && (
          <>
            <form className="card role-card" onSubmit={addLostItem}>
              <h3>{am ? 'የጠፋ እቃ መዝገብ ጨምር' : 'Add Lost Item Record'}</h3>
              <div className="role-form-grid">
                <input className="field" placeholder={am ? 'የእቃው ስም' : 'Item Name'} value={newLost.itemName} onChange={(e) => setNewLost({ ...newLost, itemName: e.target.value })} required />
                <input className="field" placeholder={am ? 'ምድብ' : 'Category'} value={newLost.category} onChange={(e) => setNewLost({ ...newLost, category: e.target.value })} required />
                <input className="field" type="date" value={newLost.lostDate} onChange={(e) => setNewLost({ ...newLost, lostDate: e.target.value })} required />
                <input className="field" placeholder={am ? 'የጠፋበት ቦታ' : 'Location Lost'} value={newLost.lostLocation} onChange={(e) => setNewLost({ ...newLost, lostLocation: e.target.value })} required />
                <input className="field" placeholder={am ? 'የመገኛ ስልክ' : 'Contact Phone'} value={newLost.contactPhone} onChange={(e) => setNewLost({ ...newLost, contactPhone: e.target.value })} required />
                <input className="field" type="email" placeholder={am ? 'የሪፖርተሩ ኢሜይል (አማራጭ)' : 'Reporter Email (optional)'} value={newLost.userEmail} onChange={(e) => setNewLost({ ...newLost, userEmail: e.target.value })} />
                <textarea className="field" style={{ gridColumn: '1 / -1' }} rows="2" placeholder={am ? 'መግለጫ' : 'Description'} value={newLost.description} onChange={(e) => setNewLost({ ...newLost, description: e.target.value })} required />
              </div>
              <button type="submit" className="btn btn-primary" style={{ marginTop: 12 }} disabled={saving}>{am ? '+ የጠፋ እቃ ጨምር' : '+ Add Lost Item'}</button>
            </form>

            <div className="role-toolbar" style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[
                  { id: 'ALL', label: am ? `ሁሉም (${lostItems.length})` : `All (${lostItems.length})` },
                  { id: 'Passenger', label: am ? `የተሳፋሪዎች ሪፖርት (${lostItems.filter((l) => resolveReportCategory(l, 'reporterRole') === 'Passenger').length})` : `Passengers Report (${lostItems.filter((l) => resolveReportCategory(l, 'reporterRole') === 'Passenger').length})` },
                  { id: 'Guest', label: am ? `የእንግዶች ሪፖርት (${lostItems.filter((l) => resolveReportCategory(l, 'reporterRole') === 'Guest').length})` : `Guests Report (${lostItems.filter((l) => resolveReportCategory(l, 'reporterRole') === 'Guest').length})` },
                  { id: 'Employee', label: am ? `የሰራተኞች ሪፖርት (${lostItems.filter((l) => resolveReportCategory(l, 'reporterRole') === 'Employee').length})` : `Employees Report (${lostItems.filter((l) => resolveReportCategory(l, 'reporterRole') === 'Employee').length})` },
                ].map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    className={`btn ${reportSection === sec.id ? 'btn-primary' : 'btn-outline'}`}
                    style={{ padding: '6px 12px', fontSize: 12 }}
                    onClick={() => setReportSection(sec.id)}
                  >
                    {sec.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="tw card">
              <table>
                <thead>
                  <tr>
                    <th>{am ? 'እቃ' : 'Item'}</th>
                    <th>{am ? 'ቦታ እና ቀን' : 'Location & Date'}</th>
                    <th>{am ? 'ምድብ / ሪፖርተር' : 'Section / Reporter'}</th>
                    <th>{am ? 'ሁኔታ' : 'Status'}</th>
                    <th>{am ? 'ተግባር' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredLost.map((l) => {
                    const sec = resolveReportCategory(l, 'reporterRole');
                    return (
                    <tr key={l._id}>
                      <td><b>{l.itemName}</b><br /><small className="muted">{l.category} · {l.description}</small></td>
                      <td>{l.lostLocation}<br /><small className="muted">{l.lostDate}</small></td>
                      <td>
                        <span className={`st ${sec === 'Passenger' ? 'Confirmed' : sec === 'Employee' ? 'Available' : 'Pending'}`} style={{ marginRight: 6 }}>
                          {sec === 'Passenger' ? (am ? 'ተሳፋሪ' : 'Passengers') : sec === 'Employee' ? (am ? 'ሰራተኛ' : 'Employees') : (am ? 'እንግዳ' : 'Guests')}
                        </span>
                        <code>{l.transactionId || l.bookingId}</code><br />
                        <small className="muted">{l.userEmail} · {l.contactPhone}</small>
                      </td>
                      <td>
                        <select className="field" style={{ padding: 6, fontSize: 12 }} value={l.status} onChange={(e) => updateLostStatus(l._id, e.target.value)}>
                          {['Reported', 'Under Review', 'Under Verification', 'Found', 'Matched', 'Returned', 'Closed', 'Rejected'].map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => authFetch(`/lost-found/admin/lost/${l._id}`, { method: 'DELETE' }).then(loadOverview)}>
                          {am ? 'ሰርዝ' : 'Delete'}
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'found' && (
          <>
            <form className="card role-card" onSubmit={addFoundItem}>
              <h3>{am ? 'የተገኘ እቃ ጨምር እና ይፋ አድርግ' : 'Add & Publish Found Item'}</h3>
              <div className="role-form-grid">
                <input className="field" placeholder={am ? 'የእቃው ስም' : 'Item Name'} value={newFound.itemName} onChange={(e) => setNewFound({ ...newFound, itemName: e.target.value })} required />
                <input className="field" placeholder={am ? 'ምድብ' : 'Category'} value={newFound.category} onChange={(e) => setNewFound({ ...newFound, category: e.target.value })} required />
                <input className="field" type="date" value={newFound.foundDate} onChange={(e) => setNewFound({ ...newFound, foundDate: e.target.value })} required />
                <input className="field" placeholder={am ? 'የተገኘበት ቦታ' : 'Location Found'} value={newFound.foundLocation} onChange={(e) => setNewFound({ ...newFound, foundLocation: e.target.value })} required />
                <input className="field" placeholder={am ? 'የመገኛ ስልክ' : 'Contact Phone'} value={newFound.contactPhone} onChange={(e) => setNewFound({ ...newFound, contactPhone: e.target.value })} required />
                <input className="field" type="file" accept="image/*" onChange={(e) => setFoundImgFile(e.target.files?.[0] || null)} />
                <textarea className="field" style={{ gridColumn: '1 / -1' }} rows="2" placeholder={am ? 'መግለጫ' : 'Description'} value={newFound.description} onChange={(e) => setNewFound({ ...newFound, description: e.target.value })} required />
              </div>
              <button type="submit" className="btn btn-primary" style={{ marginTop: 12 }} disabled={saving}>{am ? '+ የተገኘ እቃ ጨምር' : '+ Add Found Item'}</button>
            </form>

            <div className="role-toolbar" style={{ marginBottom: 12 }}>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {[
                  { id: 'ALL', label: am ? `ሁሉም (${foundItems.length})` : `All (${foundItems.length})` },
                  { id: 'Passenger', label: am ? `የተሳፋሪዎች ሪፖርት (${foundItems.filter((f) => resolveReportCategory(f, 'postedByRole') === 'Passenger').length})` : `Passengers Report (${foundItems.filter((f) => resolveReportCategory(f, 'postedByRole') === 'Passenger').length})` },
                  { id: 'Guest', label: am ? `የእንግዶች ሪፖርት (${foundItems.filter((f) => resolveReportCategory(f, 'postedByRole') === 'Guest').length})` : `Guests Report (${foundItems.filter((f) => resolveReportCategory(f, 'postedByRole') === 'Guest').length})` },
                  { id: 'Employee', label: am ? `የሰራተኞች ሪፖርት (${foundItems.filter((f) => resolveReportCategory(f, 'postedByRole') === 'Employee').length})` : `Employees Report (${foundItems.filter((f) => resolveReportCategory(f, 'postedByRole') === 'Employee').length})` },
                ].map((sec) => (
                  <button
                    key={sec.id}
                    type="button"
                    className={`btn ${reportSection === sec.id ? 'btn-primary' : 'btn-outline'}`}
                    style={{ padding: '6px 12px', fontSize: 12 }}
                    onClick={() => setReportSection(sec.id)}
                  >
                    {sec.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="tw card">
              <table>
                <thead>
                  <tr>
                    <th>{am ? 'እቃ' : 'Item'}</th>
                    <th>{am ? 'ምድብ / ቦታ እና ቀን' : 'Section / Location & Date'}</th>
                    <th>{am ? 'ሁኔታ' : 'Status'}</th>
                    <th>{am ? 'ታይነት' : 'Visibility'}</th>
                    <th>{am ? 'ተግባር' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredFound.map((f) => {
                    const sec = resolveReportCategory(f, 'postedByRole');
                    return (
                    <tr key={f._id}>
                      <td>
                        {f.imageUrl && <img src={resolveImageUrl(f.imageUrl)} alt="" className="admin-thumb" style={{ marginBottom: 4 }} />}
                        <b>{f.itemName}</b><br /><small className="muted">{f.category} · {f.description}</small>
                      </td>
                      <td>
                        <span className={`st ${sec === 'Passenger' ? 'Confirmed' : sec === 'Employee' ? 'Available' : 'Pending'}`} style={{ marginRight: 6 }}>
                          {sec === 'Passenger' ? (am ? 'ተሳፋሪ' : 'Passengers') : sec === 'Employee' ? (am ? 'ሰራተኛ' : 'Employees') : (am ? 'እንግዳ' : 'Guests')}
                        </span>
                        {(f.transactionId || f.bookingId) && <code>{f.transactionId || f.bookingId}</code>}
                        <div>{f.foundLocation}</div>
                        <small className="muted">{f.foundDate}</small>
                      </td>
                      <td>
                        <select className="field" style={{ padding: 6, fontSize: 12 }} value={f.status} onChange={(e) => updateFoundItem(f._id, { status: e.target.value })}>
                          {['Reported', 'Published', 'Under Verification', 'Matched', 'Claim Pending', 'Returned', 'Closed', 'Rejected'].map((st) => (
                            <option key={st} value={st}>{st}</option>
                          ))}
                        </select>
                      </td>
                      <td>
                        <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => updateFoundItem(f._id, { isPublished: !f.isPublished })}>
                          {f.isPublished ? (am ? 'ደብቅ' : 'Unpublish') : (am ? 'ይፋ አድርግ' : 'Publish')}
                        </button>
                      </td>
                      <td>
                        <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => authFetch(`/lost-found/admin/found/${f._id}`, { method: 'DELETE' }).then(loadOverview)}>
                          {am ? 'ሰርዝ' : 'Delete'}
                        </button>
                      </td>
                    </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </>
        )}

        {tab === 'matching' && (
          <div className="card role-card">
            <h3>🔗 {am ? 'እቃ ማዛመድ (የጠፉ እና የተገኙ መዝገቦች)' : 'Item Matching (Lost Reports vs Found Records)'}</h3>
            {suggestedMatches.length === 0 ? (
              <p className="muted">{am ? 'በአሁኑ ጊዜ አውቶማቲክ የሚዛመዱ እቃዎች የሉም።' : 'No automatic match suggestions right now.'}</p>
            ) : (
              <div className="tw">
                <table>
                  <thead>
                    <tr>
                      <th>{am ? 'የተዛማጅነት ነጥብ' : 'Match Score'}</th>
                      <th>{am ? 'የጠፋ እቃ ሪፖርት' : 'Lost Item Report'}</th>
                      <th>{am ? 'የተገኘ እቃ መዝገብ' : 'Found Item Record'}</th>
                      <th>{am ? 'ተግባር' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {suggestedMatches.map((m, idx) => (
                      <tr key={idx}>
                        <td><span className="st Confirmed">{m.score}% {am ? 'ተዛማጅ' : 'Match'}</span></td>
                        <td><b>{m.lost.itemName}</b> ({m.lost.category})<br /><small className="muted">{m.lost.lostLocation} · {m.lost.lostDate}</small></td>
                        <td><b>{m.found.itemName}</b> ({m.found.category})<br /><small className="muted">{m.found.foundLocation} · {m.found.foundDate}</small></td>
                        <td>
                          <button type="button" className="btn btn-primary" style={{ padding: '6px 14px', fontSize: 12 }} onClick={() => matchPair(m.lost._id, m.found._id)}>
                            {am ? 'ማዛመድ አረጋግጥ እና አሳውቅ' : 'Confirm Match & Notify'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        )}

        {tab === 'claims' && (
          <div className="card role-card">
            <h3>✅ {am ? 'የባለቤትነት ጥያቄ ማረጋገጫ' : 'Ownership Claim Verification'}</h3>
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>{am ? 'የተገኘ እቃ' : 'Found Item'}</th>
                    <th>{am ? 'የጠያቂው መረጃ' : 'Claimant Info'}</th>
                    <th>{am ? 'ማስረጃ / ማስታወሻ' : 'Proof / Note'}</th>
                    <th>{am ? 'ሁኔታ' : 'Status'}</th>
                    <th>{am ? 'አረጋግጥ' : 'Verify'}</th>
                  </tr>
                </thead>
                <tbody>
                  {foundItems.filter((f) => f.claimedBy || f.status === 'Claim Pending' || f.status === 'Under Verification').map((f) => (
                    <tr key={f._id}>
                      <td><b>{f.itemName}</b><br /><small className="muted">{f.foundLocation}</small></td>
                      <td>
                        <b>{f.claimedBy || (am ? 'በመጠባበቅ ላይ' : 'Pending')}</b><br />
                        <small className="muted">{f.claimPhone}</small>
                        {f.claimTransactionId && <div><small>{am ? 'ግብይት:' : 'Txn:'} <code>{f.claimTransactionId}</code></small></div>}
                      </td>
                      <td>{f.claimNote}</td>
                      <td><span className={`st ${f.status.replace(' ', '-')}`}>{f.status}</span></td>
                      <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button type="button" className="btn btn-primary" style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => updateFoundItem(f._id, { status: 'Returned', verificationNote: `Verified by ${user.name}` })}>
                          {am ? 'አጽድቅ እና መልስ' : 'Approve & Return'}
                        </button>
                        <button type="button" className="btn btn-outline" style={{ padding: '6px 10px', fontSize: 12 }} onClick={() => updateFoundItem(f._id, { status: 'Published', claimedBy: '', claimPhone: '', claimNote: '' })}>
                          {am ? 'ጥያቄ ውድቅ አድርግ' : 'Reject Claim'}
                        </button>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'notifications' && (
          <div className="card role-card">
            <h3>🔔 {am ? 'ማሳወቂያዎች እና የአስተዳዳሪ መመሪያዎች' : 'Notifications & Admin Instructions'}</h3>
            {notifications.length === 0 ? <p className="muted">{am ? 'እስካሁን ማሳወቂያ የለም።' : 'No notifications yet.'}</p> : notifications.map((n) => (
              <div key={n._id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                <b>{(am && n.title_am) ? n.title_am : n.title_en}</b>
                <p className="muted" style={{ fontSize: 13 }}>{(am && n.message_am) ? n.message_am : n.message_en}</p>
                <small className="muted">{new Date(n.createdAt).toLocaleString()}</small>
              </div>
            ))}
          </div>
        )}

        {tab === 'communicate' && (
          <form className="card role-card" style={{ maxWidth: 640 }} onSubmit={sendComm}>
            <h3>✉️ {am ? 'ከተሳፋሪ፣ ከሹፌር ወይም ከአስተዳዳሪ ጋር ይገናኙ' : 'Communicate with Passenger, Driver, or Admin'}</h3>
            <div className="role-form-stack">
              <select className="field" value={commForm.target} onChange={(e) => setCommForm({ ...commForm, target: e.target.value })}>
                <option value="user">{am ? 'ተሳፋሪ ወይም ሹፌር (በኢሜይል)' : 'Passenger or Driver (by Email)'}</option>
                <option value="admin">{am ? 'የስርዓት አስተዳዳሪ' : 'System Administrator'}</option>
              </select>
              {commForm.target === 'user' && (
                <input className="field" type="email" placeholder={am ? 'የተቀባዩ ኢሜይል' : 'Recipient Email'} value={commForm.recipientEmail} onChange={(e) => setCommForm({ ...commForm, recipientEmail: e.target.value })} required />
              )}
              <input className="field" placeholder={am ? 'ርዕስ' : 'Subject'} value={commForm.subject} onChange={(e) => setCommForm({ ...commForm, subject: e.target.value })} required />
              <textarea className="field" rows="4" placeholder={am ? 'መልእክት...' : 'Message...'} value={commForm.message} onChange={(e) => setCommForm({ ...commForm, message: e.target.value })} required />
              <button type="submit" className="btn btn-primary" disabled={saving}>{am ? 'ማሳወቂያ ላክ' : 'Send Notification'}</button>
            </div>
          </form>
        )}

        {tab === 'reports' && (
          <div className="card role-card">
            <div className="role-toolbar">
              <h3 style={{ margin: 0 }}>📑 {am ? 'የጠፋ እና የተገኘ እቃ እንቅስቃሴ ሪፖርት' : 'Lost & Found Activity Report'}</h3>
              <div style={{ display: 'flex', gap: 8 }}>
                <button type="button" className="btn btn-outline" onClick={exportCsv}>⬇ {am ? 'CSV አውርድ' : 'Export CSV'}</button>
                <button type="button" className="btn btn-primary" onClick={() => window.print()}>🖨️ {am ? 'አትም' : 'Print Report'}</button>
              </div>
            </div>
            <p className="muted" style={{ marginBottom: 16 }}>
              {am ? 'የጠፉ:' : 'Lost:'} <b>{stats.totalLost}</b> · {am ? 'የተገኙ:' : 'Found:'} <b>{stats.totalFound}</b> · {am ? 'በመጠባበቅ ላይ:' : 'Pending:'} <b>{stats.pendingReports}</b> · {am ? 'የተዛመዱ:' : 'Matched:'} <b>{stats.matchedItems}</b> · {am ? 'የተመለሱ:' : 'Returned:'} <b>{stats.returnedItems}</b>
            </p>
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>{am ? 'ዓይነት' : 'Type'}</th>
                    <th>{am ? 'እቃ' : 'Item'}</th>
                    <th>{am ? 'ምድብ' : 'Category'}</th>
                    <th>{am ? 'ቀን' : 'Date'}</th>
                    <th>{am ? 'ሁኔታ' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody>
                  {lostItems.map((l) => (
                    <tr key={`l-${l._id}`}><td>{am ? 'የጠፋ' : 'Lost'}</td><td>{l.itemName}</td><td>{l.category}</td><td>{l.lostDate}</td><td>{l.status}</td></tr>
                  ))}
                  {foundItems.map((f) => (
                    <tr key={`f-${f._id}`}><td>{am ? 'የተገኘ' : 'Found'}</td><td>{f.itemName}</td><td>{f.category}</td><td>{f.foundDate}</td><td>{f.status}</td></tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'profile' && <ProfileSettingsPanel />}
      </main>
    </div>
  );
}
