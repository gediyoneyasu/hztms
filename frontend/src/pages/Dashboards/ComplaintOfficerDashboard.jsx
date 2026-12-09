import { useState, useEffect, useCallback } from 'react';
import { useNavigate } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL, resolveImageUrl } from '../../utils/constants.js';
import ProfileSettingsPanel from '../../components/dashboard/ProfileSettingsPanel.jsx';
import Modal from '../../components/ui/Modal/Modal.jsx';
import './RoleDashboards.css';

const COMPLAINT_STATUSES = ['New', 'Pending', 'Under Review', 'In Progress', 'Resolved', 'Rejected', 'Escalated'];
const DEPARTMENTS = ['Operations', 'Driver Relations', 'Ticketing & Payments', 'Fleet Maintenance', 'Customer Care'];

export default function ComplaintOfficerDashboard() {
  const { user, logout } = useAuth();
  const { lang, setLang } = useLanguage();
  const am = lang === 'am';
  const navigate = useNavigate();

  const [tab, setTab] = useState('overview');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [stats, setStats] = useState({ total: 0, newCount: 0, pending: 0, underReview: 0, resolved: 0, rejected: 0, escalated: 0 });
  const [complaints, setComplaints] = useState([]);
  const [officers, setOfficers] = useState([]);
  const [notifications, setNotifications] = useState([]);

  const [searchQ, setSearchQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [categoryFilter, setCategoryFilter] = useState('ALL');
  const [reportPeriod, setReportPeriod] = useState('all');

  const [activeComplaint, setActiveComplaint] = useState(null);
  const [editModal, setEditModal] = useState({
    status: 'Under Review',
    assignedDepartment: '',
    assignedToId: '',
    assignedToName: '',
    investigationNotes: '',
    adminResponse: '',
    escalatedToAdmin: false,
    escalationReason: '',
  });

  const [toast, setToast] = useState('');
  const [saving, setSaving] = useState(false);

  const showToast = (msg) => {
    setToast(msg);
    setTimeout(() => setToast(''), 3200);
  };

  const authFetch = useCallback((path, options = {}) =>
    fetch(`${API_URL}${path}`, {
      ...options,
      headers: {
        'Content-Type': 'application/json',
        ...(options.headers || {}),
        Authorization: `Bearer ${user?.token}`,
      },
    }), [user?.token]);

  const loadData = useCallback(async () => {
    if (!user?.token) return;
    try {
      const [ovRes, nRes] = await Promise.all([
        authFetch(`/complaints/officer/overview?period=${reportPeriod}`),
        authFetch(`/notifications/user?email=${encodeURIComponent(user.email)}`),
      ]);
      const ov = await ovRes.json();
      if (ovRes.ok) {
        setStats(ov.stats || {});
        setComplaints(ov.complaints || []);
        setOfficers(ov.officers || []);
      }
      const nData = await nRes.json();
      if (nRes.ok) setNotifications(nData.notifications || []);
    } catch (e) {
      console.error(e);
    }
  }, [authFetch, user, reportPeriod]);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const openComplaint = (c) => {
    setActiveComplaint(c);
    setEditModal({
      status: c.status || 'Under Review',
      assignedDepartment: c.assignedDepartment || '',
      assignedToId: c.assignedToId || '',
      assignedToName: c.assignedToName || '',
      investigationNotes: c.investigationNotes || '',
      adminResponse: c.adminResponse || '',
      escalatedToAdmin: Boolean(c.escalatedToAdmin),
      escalationReason: c.escalationReason || '',
    });
  };

  const saveComplaintUpdate = async (e) => {
    e.preventDefault();
    if (!activeComplaint) return;
    setSaving(true);
    try {
      const chosenOfficer = officers.find((o) => o._id === editModal.assignedToId);
      const res = await authFetch(`/complaints/${activeComplaint._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          ...editModal,
          assignedToName: chosenOfficer ? chosenOfficer.name : editModal.assignedToName,
        }),
      });
      if (!res.ok) throw new Error(am ? 'ማዘመን አልተሳካም' : 'Update failed');
      setActiveComplaint(null);
      showToast(
        editModal.escalatedToAdmin
          ? (am ? 'ቅሬታው ለአስተዳዳሪው ተላልፏል!' : 'Complaint escalated to Admin!')
          : (am ? 'ቅሬታው ተዘምኗል እና አቅራቢው ተሳውቋል!' : 'Complaint updated & complainant notified!')
      );
      loadData();
    } finally {
      setSaving(false);
    }
  };

  const exportCsv = () => {
    const rows = [
      ['Complaint ID', 'Reporter', 'Role', 'Phone', 'Category', 'Subject', 'Status', 'Department', 'Date'],
      ...complaints.map((c) => [
        c.complaintId,
        c.reporterName || c.userEmail,
        c.reporterRole,
        c.contactPhone,
        c.category,
        c.subject,
        c.status,
        c.assignedDepartment,
        new Date(c.createdAt).toLocaleDateString(),
      ]),
    ];
    const csv = rows.map((r) => r.map((v) => `"${String(v || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `complaints-report-${reportPeriod}.csv`;
    a.click();
  };

  const categories = ['ALL', ...new Set(complaints.map((c) => c.category).filter(Boolean))];
  const filteredComplaints = complaints.filter((c) => {
    const matchStatus = statusFilter === 'ALL' || c.status === statusFilter;
    const matchCat = categoryFilter === 'ALL' || c.category === categoryFilter;
    const q = searchQ.trim().toLowerCase();
    const matchQ = !q || [c.complaintId, c.reporterName, c.userEmail, c.contactPhone, c.category, c.subject]
      .filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
    return matchStatus && matchCat && matchQ;
  });

  return (
    <div className="role-shell">
      <div className="role-mobile-bar no-print">
        <b>📝 {am ? 'የቅሬታ ኦፊሰር' : 'Complaint Officer'}</b>
        <button type="button" className="admin-menu-toggle" onClick={() => setMobileOpen((v) => !v)}>
          {mobileOpen ? '✕' : '☰'}
        </button>
      </div>

      <aside className={`role-sidebar no-print ${mobileOpen ? 'open' : ''}`}>
        <div className="role-side-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <b>📝 {am ? 'የቅሬታ ቢሮ' : 'Complaint Office'}</b>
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
        <button type="button" className={tab === 'overview' ? 'active' : ''} onClick={() => { setTab('overview'); setMobileOpen(false); }}>📊 {am ? 'ዳሽቦርድ እይታ' : 'Dashboard Overview'}</button>
        <button type="button" className={tab === 'complaints' ? 'active' : ''} onClick={() => { setTab('complaints'); setMobileOpen(false); }}>📋 {am ? `ሁሉም ቅሬታዎች (${complaints.length})` : `All Complaints (${complaints.length})`}</button>
        <button type="button" className={tab === 'notifications' ? 'active' : ''} onClick={() => { setTab('notifications'); setMobileOpen(false); }}>🔔 {am ? 'ማሳወቂያዎች' : 'Notifications'}</button>
        <button type="button" className={tab === 'reports' ? 'active' : ''} onClick={() => { setTab('reports'); setMobileOpen(false); }}>📑 {am ? 'የቅሬታ ሪፖርቶች' : 'Complaint Reports'}</button>
        <button type="button" className={tab === 'profile' ? 'active' : ''} onClick={() => { setTab('profile'); setMobileOpen(false); }}>👤 {am ? 'መገለጫ አስተዳደር' : 'Profile Management'}</button>
        <button type="button" className="role-logout" onClick={() => { logout(); navigate('/'); }}>🚪 {am ? 'ውጣ' : 'Logout'}</button>
      </aside>

      <main className="role-main">
        <div className="role-header no-print">
          <h1>{am ? 'የቅሬታ ኦፊሰር ዳሽቦርድ' : 'Complaint Officer Dashboard'}</h1>
        </div>

        {toast && <div className="role-success no-print">✅ {toast}</div>}

        {tab === 'overview' && (
          <>
            <div className="role-kpi-grid">
              <div className="card role-kpi"><span>📋</span><div><b>{stats.total}</b><small>{am ? 'ጠቅላላ ቅሬታዎች' : 'Total Complaints'}</small></div></div>
              <div className="card role-kpi"><span>🆕</span><div><b>{stats.newCount}</b><small>{am ? 'አዲስ' : 'New'}</small></div></div>
              <div className="card role-kpi"><span>⏳</span><div><b>{stats.pending}</b><small>{am ? 'በመጠባበቅ ላይ' : 'Pending'}</small></div></div>
              <div className="card role-kpi"><span>🔎</span><div><b>{stats.underReview}</b><small>{am ? 'በምርመራ ላይ' : 'Under Review'}</small></div></div>
              <div className="card role-kpi"><span>✅</span><div><b>{stats.resolved}</b><small>{am ? 'የተፈቱ' : 'Resolved'}</small></div></div>
              <div className="card role-kpi"><span>❌</span><div><b>{stats.rejected}</b><small>{am ? 'ውድቅ የተደረጉ' : 'Rejected'}</small></div></div>
              <div className="card role-kpi"><span>🚨</span><div><b>{stats.escalated}</b><small>{am ? 'ወደ አስተዳዳሪ የተላኩ' : 'Escalated'}</small></div></div>
            </div>
            <div className="card role-card">
              <h3>{am ? 'ፈጣን ማጠቃለያ' : 'Quick Summary'}</h3>
              <p className="muted">
                {am
                  ? 'ዝርዝሮችን ለማየት፣ ክፍል ወይም ሰራተኛ ለመመደብ፣ የምርመራ ማስታወሻ ለመጨመር፣ ምላሽ ለመስጠት ወይም ወደ አስተዳዳሪ ለማሳደግ ወደ "ሁሉም ቅሬታዎች" ይሂዱ።'
                  : 'Go to All Complaints to view details, assign departments/staff, add investigation notes, respond to complainants, or escalate cases to Admin.'}
              </p>
            </div>
          </>
        )}

        {tab === 'complaints' && (
          <div className="card role-card">
            <div className="role-toolbar">
              <h3 style={{ margin: 0 }}>{am ? 'የቅሬታዎች ዝርዝር' : 'Complaints Queue'}</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  className="field"
                  style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid var(--border)', width: 210 }}
                  placeholder={am ? 'መለያ፣ ስም፣ ስልክ ፈልግ...' : 'Search ID, name, phone...'}
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                />
                <select className="field" style={{ padding: '8px 10px', borderRadius: 10, border: '1px solid var(--border)' }} value={categoryFilter} onChange={(e) => setCategoryFilter(e.target.value)}>
                  {categories.map((c) => <option key={c} value={c}>{c === 'ALL' ? (am ? 'ሁሉም ምድቦች' : 'All Categories') : c}</option>)}
                </select>
                <select className="field" style={{ padding: '8px 10px', borderRadius: 10, border: '1px solid var(--border)' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="ALL">{am ? 'ሁሉም ሁኔታዎች' : 'All Statuses'}</option>
                  {COMPLAINT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
                </select>
              </div>
            </div>

            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>{am ? 'መለያ / ቀን' : 'ID / Date'}</th>
                    <th>{am ? 'ቅሬታ አቅራቢ' : 'Complainant'}</th>
                    <th>{am ? 'ምድብ እና ርዕስ' : 'Category & Subject'}</th>
                    <th>{am ? 'የተመደበ' : 'Assigned'}</th>
                    <th>{am ? 'ሁኔታ' : 'Status'}</th>
                    <th>{am ? 'ተግባር' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredComplaints.map((c) => (
                    <tr key={c._id}>
                      <td><b>{c.complaintId}</b><br /><small className="muted">{new Date(c.createdAt).toLocaleDateString()}</small></td>
                      <td>
                        <b>{c.reporterName || c.userEmail}</b> ({c.reporterRole})<br />
                        <small className="muted">{c.contactPhone} · {am ? 'ቲኬት:' : 'Ticket:'} {c.bookingId}</small>
                      </td>
                      <td>
                        <b>{c.category}</b><br />
                        <span>{c.subject}</span>
                      </td>
                      <td>{c.assignedDepartment || (am ? 'ያልተመደበ' : 'Unassigned')}<br /><small className="muted">{c.assignedToName}</small></td>
                      <td><span className={`st ${c.status.replace(' ', '-')}`}>{c.status}</span></td>
                      <td>
                        <button type="button" className="btn btn-primary" style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => openComplaint(c)}>
                          {am ? 'ገምግም / አስተዳድር' : 'Review / Manage'}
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
            {notifications.length === 0 ? <p className="muted">{am ? 'ምንም ማሳወቂያ የለም።' : 'No notifications.'}</p> : notifications.map((n) => (
              <div key={n._id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                <b>{(am && n.title_am) ? n.title_am : n.title_en}</b>
                <p className="muted" style={{ fontSize: 13 }}>{(am && n.message_am) ? n.message_am : n.message_en}</p>
                <small className="muted">{new Date(n.createdAt).toLocaleString()}</small>
              </div>
            ))}
          </div>
        )}

        {tab === 'reports' && (
          <div className="card role-card">
            <div className="role-toolbar no-print">
              <h3 style={{ margin: 0 }}>📑 {am ? 'የቅሬታ መፍትሄ ሪፖርቶች' : 'Complaint Resolution Reports'}</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {['all', 'daily', 'weekly', 'monthly'].map((p) => (
                  <button key={p} type="button" className={`btn ${reportPeriod === p ? 'btn-primary' : 'btn-outline'}`} onClick={() => setReportPeriod(p)}>
                    {p.toUpperCase()}
                  </button>
                ))}
                <button type="button" className="btn btn-outline" onClick={exportCsv}>⬇ {am ? 'CSV አውርድ' : 'Export CSV'}</button>
                <button type="button" className="btn btn-primary" onClick={() => window.print()}>🖨️ {am ? 'አትም' : 'Print'}</button>
              </div>
            </div>
            <p className="muted" style={{ marginBottom: 14 }}>
              {am ? 'ጠቅላላ:' : 'Total:'} <b>{stats.total}</b> · {am ? 'የተፈቱ:' : 'Resolved:'} <b>{stats.resolved}</b> · {am ? 'ውድቅ:' : 'Rejected:'} <b>{stats.rejected}</b> · {am ? 'የተላኩ:' : 'Escalated:'} <b>{stats.escalated}</b>
            </p>
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>{am ? 'መለያ' : 'ID'}</th>
                    <th>{am ? 'ምድብ' : 'Category'}</th>
                    <th>{am ? 'ርዕስ' : 'Subject'}</th>
                    <th>{am ? 'ክፍል' : 'Department'}</th>
                    <th>{am ? 'ሁኔታ' : 'Status'}</th>
                    <th>{am ? 'ቀን' : 'Date'}</th>
                  </tr>
                </thead>
                <tbody>
                  {complaints.map((c) => (
                    <tr key={c._id}>
                      <td>{c.complaintId}</td>
                      <td>{c.category}</td>
                      <td>{c.subject}</td>
                      <td>{c.assignedDepartment || '—'}</td>
                      <td>{c.status}</td>
                      <td>{new Date(c.createdAt).toLocaleDateString()}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {tab === 'profile' && <ProfileSettingsPanel />}
      </main>

      {/* Complaint Review, Investigation, Assignment, Communication & Escalation Modal */}
      <Modal open={!!activeComplaint} onClose={() => setActiveComplaint(null)}>
        {activeComplaint && (
          <form onSubmit={saveComplaintUpdate} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3>{am ? `ቅሬታ አስተዳድር ${activeComplaint.complaintId}` : `Manage Complaint ${activeComplaint.complaintId}`}</h3>
            <div style={{ background: '#f8fafc', padding: 12, borderRadius: 10, fontSize: 13 }}>
              <p><b>{am ? 'ከ:' : 'From:'}</b> {activeComplaint.reporterName || activeComplaint.userEmail} ({activeComplaint.reporterRole}) · {activeComplaint.contactPhone}</p>
              <p><b>{am ? 'ምድብ:' : 'Category:'}</b> {activeComplaint.category} · <b>{am ? 'ቲኬት:' : 'Ticket:'}</b> {activeComplaint.bookingId}</p>
              <p><b>{am ? 'ርዕስ:' : 'Subject:'}</b> {activeComplaint.subject}</p>
              <p><b>{am ? 'መግለጫ:' : 'Description:'}</b> {activeComplaint.description}</p>
              {activeComplaint.imageUrl && (
                <img src={resolveImageUrl(activeComplaint.imageUrl)} alt="Evidence" style={{ maxHeight: 140, marginTop: 8, borderRadius: 8 }} />
              )}
            </div>

            <label style={{ fontSize: 12, fontWeight: 700 }}>{am ? 'ሁኔታ' : 'Status'}</label>
            <select className="field" value={editModal.status} onChange={(e) => setEditModal({ ...editModal, status: e.target.value })}>
              {COMPLAINT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>

            <label style={{ fontSize: 12, fontWeight: 700 }}>{am ? 'ክፍል መድብ' : 'Assign Department'}</label>
            <select className="field" value={editModal.assignedDepartment} onChange={(e) => setEditModal({ ...editModal, assignedDepartment: e.target.value })}>
              <option value="">{am ? '-- ክፍል ይምረጡ --' : '-- Select Department --'}</option>
              {DEPARTMENTS.map((d) => <option key={d} value={d}>{d}</option>)}
            </select>

            <label style={{ fontSize: 12, fontWeight: 700 }}>{am ? 'ሰራተኛ / ኦፊሰር መድብ' : 'Assign Staff / Officer'}</label>
            <select className="field" value={editModal.assignedToId} onChange={(e) => setEditModal({ ...editModal, assignedToId: e.target.value })}>
              <option value="">{am ? '-- ያልተመደበ --' : '-- Unassigned --'}</option>
              {officers.map((o) => <option key={o._id} value={o._id}>{o.name} ({o.email})</option>)}
            </select>

            <label style={{ fontSize: 12, fontWeight: 700 }}>{am ? 'የምርመራ ማስታወሻ' : 'Investigation Notes'}</label>
            <textarea className="field" rows="2" value={editModal.investigationNotes} onChange={(e) => setEditModal({ ...editModal, investigationNotes: e.target.value })} />

            <label style={{ fontSize: 12, fontWeight: 700 }}>{am ? 'ለቅሬታ አቅራቢው ምላሽ' : 'Response to Complainant'}</label>
            <textarea className="field" rows="2" value={editModal.adminResponse} onChange={(e) => setEditModal({ ...editModal, adminResponse: e.target.value })} placeholder={am ? 'ለተሳፋሪ/ሹፌር የሚላክ መልእክት...' : 'Message sent to passenger/driver...'} />

            <label style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
              <input type="checkbox" checked={editModal.escalatedToAdmin} onChange={(e) => setEditModal({ ...editModal, escalatedToAdmin: e.target.checked })} />
              {am ? 'ለተጨማሪ እርምጃ ወደ አስተዳዳሪ አሳድግ' : 'Escalate to Admin for further action'}
            </label>
            {editModal.escalatedToAdmin && (
              <input className="field" placeholder={am ? 'ወደ አስተዳዳሪ የማሳደግ ምክንያት...' : 'Escalation reason...'} value={editModal.escalationReason} onChange={(e) => setEditModal({ ...editModal, escalationReason: e.target.value })} required />
            )}

            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (am ? 'በማስቀመጥ ላይ...' : 'Saving...') : (am ? 'አስቀምጥ እና አሳውቅ' : 'Save & Notify')}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
