import { useState, useEffect, useCallback } from 'react';
import { API_URL } from '../../../utils/constants.js';
import { isValidLettersName } from '../../../utils/validators.js';
import Modal from '../../../components/ui/Modal/Modal.jsx';
import { useLanguage } from '../../../context/LanguageContext.jsx';

const COMPLAINT_STATUSES = ['New', 'Pending', 'Under Review', 'In Progress', 'Resolved', 'Rejected', 'Escalated'];

export default function ComplaintOfficerPanel({ token, complaints = [], onRefresh, onNotify }) {
  const { lang } = useLanguage();
  const am = lang === 'am';
  const [subTab, setSubTab] = useState('complaints'); // 'complaints' | 'officers'
  const [officers, setOfficers] = useState([]);
  const [officerForm, setOfficerForm] = useState({ name: '', email: '' });
  const [createdInfo, setCreatedInfo] = useState(null);

  const [newComplaint, setNewComplaint] = useState({
    bookingId: '', category: 'Ticket booking problems', subject: '', description: '', contactPhone: '', userEmail: '',
  });
  const [editing, setEditing] = useState(null);
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const loadOfficers = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/admin/officers?role=ComplaintOfficer`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) setOfficers(Array.isArray(data) ? data : []);
    } catch (e) {
      console.error(e);
    }
  }, [token]);

  useEffect(() => {
    loadOfficers();
  }, [loadOfficers]);

  const authFetch = (path, options = {}) =>
    fetch(`${API_URL}${path}`, {
      ...options,
      headers: { 'Content-Type': 'application/json', ...(options.headers || {}), Authorization: `Bearer ${token}` },
    });

  const createOfficer = async (e) => {
    e.preventDefault();
    setErr('');
    setCreatedInfo(null);
    if (!isValidLettersName(officerForm.name)) {
      setErr('Officer Name must contain letters only.');
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/admin/officers', {
        method: 'POST',
        body: JSON.stringify({ ...officerForm, role: 'ComplaintOfficer' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to create Complaint Officer');
      setCreatedInfo(data);
      setOfficerForm({ name: '', email: '' });
      if (data.emailStatus?.sent) {
        onNotify?.(`Complaint Officer invited! Verification link delivered to ${data.officer?.email || 'Gmail'}.`);
      } else {
        onNotify?.(`Complaint Officer created, but Gmail failed: ${data.emailStatus?.error || 'Configure Gmail Settings'}`);
      }
      loadOfficers();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const addComplaint = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const res = await authFetch('/complaints/admin', {
        method: 'POST',
        body: JSON.stringify(newComplaint),
      });
      if (!res.ok) throw new Error('Failed to add complaint');
      setNewComplaint({ bookingId: '', category: 'Ticket booking problems', subject: '', description: '', contactPhone: '', userEmail: '' });
      onNotify?.('Complaint record added.');
      onRefresh?.();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const saveEdit = async (e) => {
    e.preventDefault();
    if (!editing) return;
    setSaving(true);
    try {
      const chosenOfficer = officers.find((o) => o._id === editing.assignedToId);
      const res = await authFetch(`/complaints/${editing._id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: editing.status,
          assignedToId: editing.assignedToId,
          assignedToName: chosenOfficer ? chosenOfficer.name : editing.assignedToName,
          assignedDepartment: editing.assignedDepartment,
          adminResponse: editing.adminResponse,
          subject: editing.subject,
          description: editing.description,
        }),
      });
      if (res.ok) {
        setEditing(null);
        onNotify?.('Complaint updated & user notified.');
        onRefresh?.();
      }
    } finally {
      setSaving(false);
    }
  };

  const filtered = complaints.filter((c) => statusFilter === 'ALL' || c.status === statusFilter);

  return (
    <div className="admin-section">
      <h1>📝 {am ? 'የቅሬታ ኦፊሰር እና የቅሬታ አስተዳደር ፓነል' : 'Complaint Officer & Complaint Management Panel'}</h1>

      <div className="admin-filter-row">
        <button type="button" className={`btn ${subTab === 'complaints' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setSubTab('complaints')}>
          {am ? `ቅሬታዎች እና ማሳደጊያ (${complaints.length})` : `Complaints & Escalations (${complaints.length})`}
        </button>
        <button type="button" className={`btn ${subTab === 'officers' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setSubTab('officers')}>
          👤 {am ? `የቅሬታ ኦፊሰር መለያዎች (${officers.length})` : `Complaint Officer Accounts (${officers.length})`}
        </button>
      </div>

      {err && <div className="booking-error">{err}</div>}

      {subTab === 'complaints' && (
        <>
          <form className="admin-form register-form" onSubmit={addComplaint}>
            <h3 className="form-section-title">{am ? 'የቅሬታ መዝገብ ጨምር (አስተዳዳሪ)' : 'Add Complaint Record (Admin)'}</h3>
            <div className="form-grid">
              <div className="input-group"><label>{am ? 'የቲኬት መለያ (አማራጭ)' : 'Ticket ID (optional)'}</label><input className="field" placeholder="HZ-XXXXXX" value={newComplaint.bookingId} onChange={(e) => setNewComplaint({ ...newComplaint, bookingId: e.target.value })} /></div>
              <div className="input-group"><label>{am ? 'ምድብ' : 'Category'}</label><input className="field" value={newComplaint.category} onChange={(e) => setNewComplaint({ ...newComplaint, category: e.target.value })} required /></div>
              <div className="input-group"><label>{am ? 'የቅሬታ አቅራቢው ኢሜይል' : 'Complainant Email'}</label><input type="email" className="field" value={newComplaint.userEmail} onChange={(e) => setNewComplaint({ ...newComplaint, userEmail: e.target.value })} required /></div>
              <div className="input-group"><label>{am ? 'ስልክ ቁጥር' : 'Contact Phone'}</label><input className="field" value={newComplaint.contactPhone} onChange={(e) => setNewComplaint({ ...newComplaint, contactPhone: e.target.value })} required /></div>
              <div className="input-group" style={{ gridColumn: '1 / -1' }}><label>{am ? 'ርዕስ' : 'Subject'}</label><input className="field" value={newComplaint.subject} onChange={(e) => setNewComplaint({ ...newComplaint, subject: e.target.value })} required /></div>
              <div className="input-group" style={{ gridColumn: '1 / -1' }}><label>{am ? 'መግለጫ' : 'Description'}</label><textarea className="field" rows="2" value={newComplaint.description} onChange={(e) => setNewComplaint({ ...newComplaint, description: e.target.value })} required /></div>
            </div>
            <button type="submit" className="btn btn-primary submit-btn" disabled={saving}>{am ? '+ የቅሬታ መዝገብ ጨምር' : '+ Add Complaint Record'}</button>
          </form>

          <div className="admin-filter-row">
            {['ALL', ...COMPLAINT_STATUSES].map((st) => (
              <button key={st} type="button" className={`btn ${statusFilter === st ? 'btn-primary' : 'btn-outline'}`} style={{ padding: '6px 12px', fontSize: 12 }} onClick={() => setStatusFilter(st)}>
                {st}
              </button>
            ))}
          </div>

          <div className="tw card" style={{ padding: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>{am ? 'መለያ' : 'ID'}</th>
                  <th>{am ? 'አቅራቢ' : 'Reporter'}</th>
                  <th>{am ? 'ርዕስ / ዝርዝር' : 'Subject / Details'}</th>
                  <th>{am ? 'የተመደበ ኦፊሰር' : 'Assigned Officer'}</th>
                  <th>{am ? 'ሁኔታ' : 'Status'}</th>
                  <th>{am ? 'ተግባር' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {filtered.map((c) => (
                  <tr key={c._id}>
                    <td><b>{c.complaintId}</b><br /><small className="muted">{new Date(c.createdAt).toLocaleDateString()}</small></td>
                    <td>{c.reporterName || c.userEmail} ({c.reporterRole})<br /><small className="muted">{c.contactPhone}</small></td>
                    <td>
                      <b>{c.category}:</b> {c.subject}
                      <div style={{ fontSize: 12, color: 'var(--mfg)' }}>{c.description}</div>
                      {c.escalatedToAdmin && <div style={{ fontSize: 12, color: '#b91c1c', fontWeight: 700 }}>🚨 Escalated: {c.escalationReason}</div>}
                      {c.adminResponse && <div className="admin-reply" style={{ marginTop: 4 }}><b>Response:</b> {c.adminResponse}</div>}
                    </td>
                    <td>
                      <select
                        className="field"
                        style={{ padding: 5, fontSize: 12 }}
                        value={c.assignedToId || ''}
                        onChange={(e) => {
                          const off = officers.find((o) => o._id === e.target.value);
                          authFetch(`/complaints/${c._id}`, {
                            method: 'PUT',
                            body: JSON.stringify({ assignedToId: e.target.value, assignedToName: off?.name || '' }),
                          }).then(onRefresh);
                        }}
                      >
                        <option value="">Unassigned</option>
                        {officers.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
                      </select>
                    </td>
                    <td><span className={`st ${c.status.replace(' ', '-')}`}>{c.status}</span></td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => setEditing({ ...c })}>Edit / Reply</button>
                      <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => window.confirm('Delete complaint?') && authFetch(`/complaints/${c._id}`, { method: 'DELETE' }).then(onRefresh)}>
                        Delete
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {subTab === 'officers' && (
        <>
          <form className="admin-form register-form" onSubmit={createOfficer}>
            <h3 className="form-section-title">{am ? 'የቅሬታ ኦፊሰር መለያ ፍጠር (ኢሜይል ማረጋገጫ ብቻ)' : 'Create Complaint Officer Account (Email Verification Only)'}</h3>
            <p className="muted" style={{ fontSize: 13 }}>
              {am
                ? 'የኦፊሰሩን ሙሉ ስም እና ኢሜይል ያስገቡ። የማረጋገጫ ሊንክ ወደ Gmail ይላካል፤ ኦፊሰሩ የራሱን የተጠቃሚ ስምና የይለፍ ቃል ይፈጥራል፤ ከዚያ እርስዎ አረጋግጠው ያነቁታል።'
                : "Enter the officer's Full Name and Email Address. The system creates the account and sends a verification link directly to their email — no public registration form required."}
            </p>
            <div className="form-grid">
              <div className="input-group">
                <label>{am ? 'ሙሉ ስም *' : 'Full Name *'}</label>
                <input className="field" value={officerForm.name} onChange={(e) => setOfficerForm({ ...officerForm, name: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>{am ? 'ኢሜይል አድራሻ *' : 'Email Address *'}</label>
                <input type="email" className="field" value={officerForm.email} onChange={(e) => setOfficerForm({ ...officerForm, email: e.target.value })} required />
              </div>
            </div>
            <button type="submit" className="btn btn-primary submit-btn" disabled={saving}>
              {saving ? (am ? 'በመፍጠር ላይ...' : 'Creating...') : (am ? '+ ኦፊሰር ፍጠር እና ኢሜይል ላክ' : '+ Create Complaint Officer & Send Verification Email')}
            </button>

            {createdInfo && (
              <div className="admin-reply" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                <div style={{
                  padding: '8px 12px',
                  borderRadius: 6,
                  fontSize: 13,
                  fontWeight: 600,
                  background: createdInfo.emailStatus?.sent ? '#ecfdf5' : '#fef3c7',
                  color: createdInfo.emailStatus?.sent ? '#065f46' : '#92400e',
                  border: `1px solid ${createdInfo.emailStatus?.sent ? '#a7f3d0' : '#fde68a'}`,
                }}>
                  {createdInfo.emailStatus?.sent
                    ? (am ? `የGmail ግብዣ ወደ ${createdInfo.officer?.email || 'ተቀባይ'} ተልኳል።` : `Gmail invitation delivered to ${createdInfo.officer?.email || 'recipient'}.`)
                    : (am ? `Gmail መላክ አልተሳካም (${createdInfo.emailStatus?.error || 'የGmail ቅንብርን ያስተካክሉ'})። ከታች ያለውን ሊንክ ያጋሩ:` : `Gmail delivery failed (${createdInfo.emailStatus?.error || 'Gmail SMTP not configured in Gmail Settings tab'}). Share the link below or configure Gmail Settings first.`)}
                </div>
                <div><b>{am ? 'የግብዣ / ማረጋገጫ ሊንክ:' : 'Invitation / Verification Link:'}</b> <a href={createdInfo.verificationLink} target="_blank" rel="noreferrer">{createdInfo.verificationLink}</a></div>
                {createdInfo.initialPassword && <div><b>{am ? 'ጊዜያዊ የይለፍ ቃል:' : 'Temporary Initial Password:'}</b> <code>{createdInfo.initialPassword}</code></div>}
              </div>
            )}
          </form>

          <div className="tw card" style={{ padding: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>{am ? 'ስም' : 'Name'}</th>
                  <th>{am ? 'ኢሜይል' : 'Email'}</th>
                  <th>{am ? 'ሁኔታ' : 'Status'}</th>
                  <th>{am ? 'ተግባር' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {officers.length === 0 ? (
                  <tr><td colSpan="4">{am ? 'እስካሁን የተፈጠረ የቅሬታ ኦፊሰር የለም።' : 'No Complaint Officers created yet.'}</td></tr>
                ) : (
                  officers.map((o) => (
                    <tr key={o._id}>
                      <td>
                        <b>{o.name}</b>
                        <div style={{ fontSize: 12, color: 'var(--mfg)' }}>
                          {o.username ? <>{am ? 'መለያ:' : 'Username:'} <code>@{o.username}</code></> : (am ? 'መለያ: ገና አልተዘጋጀም' : 'Username: not set yet')}
                        </div>
                      </td>
                      <td>{o.email}</td>
                      <td>
                        <span className={`st ${o.status === 'Active' ? 'Confirmed' : (o.status === 'PendingVerification' || o.status === 'PendingReview') ? 'Pending' : 'Cancelled'}`}>
                          {o.status === 'PendingReview' ? (am ? 'ማረጋገጫ ይጠብቃል' : 'Pending Cross-Check') : o.status}
                        </span>
                        {o.status === 'PendingReview' && (
                          <div style={{ fontSize: 11, color: '#0369a1', marginTop: 4 }}>{am ? 'መለያ ተልኳል — አረጋግጠው ያንቁ' : 'Credentials submitted — verify & activate'}</div>
                        )}
                      </td>
                      <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {!o.isVerified && (
                          <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => authFetch(`/admin/officers/${o._id}/resend-verification`, { method: 'POST' }).then((r) => r.json()).then((d) => { setCreatedInfo({ officer: { email: o.email }, verificationLink: d.verificationLink, emailStatus: d.emailStatus }); onNotify?.(d.emailStatus?.sent ? (am ? `ማረጋገጫ ወደ ${o.email} ተልኳል` : `Verification resent to ${o.email}`) : `Gmail failed: ${d.emailStatus?.error || 'SMTP not configured'}`); })}>
                            {am ? 'ሊንክ በድጋሚ ላክ' : 'Resend Link'}
                          </button>
                        )}
                        {o.status === 'PendingReview' ? (
                          <button type="button" className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => authFetch(`/admin/officers/${o._id}`, { method: 'PUT', body: JSON.stringify({ status: 'Active' }) }).then(() => { onNotify?.(am ? 'ኦፊሰሩ ተረጋግጦ ነቅቷል!' : 'Officer cross-checked & activated!'); loadOfficers(); })}>
                            {am ? 'አረጋግጥ እና አንቃ' : 'Cross-Check & Activate'}
                          </button>
                        ) : (
                          <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => authFetch(`/admin/officers/${o._id}`, { method: 'PUT', body: JSON.stringify({ status: o.status === 'Active' ? 'Suspended' : 'Active' }) }).then(loadOfficers)}>
                            {o.status === 'Active' ? (am ? 'አግድ' : 'Suspend') : (am ? 'አንቃ' : 'Activate')}
                          </button>
                        )}
                        <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => authFetch(`/admin/officers/${o._id}`, { method: 'DELETE' }).then(loadOfficers)}>
                          {am ? 'ሰርዝ' : 'Delete'}
                        </button>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

      <Modal open={!!editing} onClose={() => setEditing(null)}>
        {editing && (
          <form onSubmit={saveEdit} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3>{am ? `ቅሬታ ${editing.complaintId} አርትዕ / መልስ ስጥ` : `Edit / Respond to ${editing.complaintId}`}</h3>
            <input className="field" value={editing.subject} onChange={(e) => setEditing({ ...editing, subject: e.target.value })} required />
            <textarea className="field" rows="2" value={editing.description} onChange={(e) => setEditing({ ...editing, description: e.target.value })} required />
            <select className="field" value={editing.status} onChange={(e) => setEditing({ ...editing, status: e.target.value })}>
              {COMPLAINT_STATUSES.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
            <select className="field" value={editing.assignedToId || ''} onChange={(e) => setEditing({ ...editing, assignedToId: e.target.value })}>
              <option value="">{am ? '-- የቅሬታ ኦፊሰር መድብ --' : '-- Assign Complaint Officer --'}</option>
              {officers.map((o) => <option key={o._id} value={o._id}>{o.name}</option>)}
            </select>
            <textarea className="field" rows="3" placeholder={am ? 'የአስተዳዳሪ የመጨረሻ ውሳኔ / መልስ...' : 'Admin Final Decision / Response...'} value={editing.adminResponse || ''} onChange={(e) => setEditing({ ...editing, adminResponse: e.target.value })} />
            <button type="submit" className="btn btn-primary" disabled={saving}>{am ? 'ለውጦችን አስቀምጥ እና አሳውቅ' : 'Save Changes & Notify'}</button>
          </form>
        )}
      </Modal>
    </div>
  );
}
