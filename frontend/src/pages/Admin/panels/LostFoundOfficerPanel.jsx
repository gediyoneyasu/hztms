import { useState, useEffect, useCallback } from 'react';
import { API_URL, resolveImageUrl } from '../../../utils/constants.js';
import { uploadImage } from '../../../services/uploadService.js';
import { isValidLettersName } from '../../../utils/validators.js';
import { useLanguage } from '../../../context/LanguageContext.jsx';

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

export default function LostFoundOfficerPanel({ token, lostItems = [], foundItems = [], onRefresh, onNotify }) {
  const { lang } = useLanguage();
  const am = lang === 'am';
  const [subTab, setSubTab] = useState('lost'); // 'lost' | 'found' | 'officers'
  const [reportCatFilter, setReportCatFilter] = useState('ALL'); // 'ALL' | 'Passenger' | 'Guest' | 'Employee'
  const [officers, setOfficers] = useState([]);

  const [officerForm, setOfficerForm] = useState({ name: '', email: '' });
  const [createdInfo, setCreatedInfo] = useState(null);

  const [newLost, setNewLost] = useState({
    itemName: '', itemName_am: '', category: '', description: '', lostDate: '', lostLocation: '', contactPhone: '', assignedOfficerName: '',
  });
  const [newFound, setNewFound] = useState({
    itemName: '', itemName_am: '', category: '', description: '', description_am: '',
    foundDate: '', foundLocation: '', foundLocation_am: '', foundBy: 'Station Office', contactPhone: '+251 46 000 0000', assignedOfficerName: '',
  });
  const [foundImg, setFoundImg] = useState(null);

  const [err, setErr] = useState('');
  const [saving, setSaving] = useState(false);

  const loadOfficers = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/admin/officers?role=LostFoundOfficer`, {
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
        body: JSON.stringify({ ...officerForm, role: 'LostFoundOfficer' }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to create officer');
      setCreatedInfo(data);
      setOfficerForm({ name: '', email: '' });
      if (data.emailStatus?.sent) {
        onNotify?.(`Lost & Found Officer invited! Verification link delivered to ${data.officer?.email || 'Gmail'}.`);
      } else {
        onNotify?.(`Officer created, but Gmail failed: ${data.emailStatus?.error || 'Configure Gmail Settings'}`);
      }
      loadOfficers();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const updateOfficer = async (id, patch) => {
    const res = await authFetch(`/admin/officers/${id}`, { method: 'PUT', body: JSON.stringify(patch) });
    if (res.ok) {
      onNotify?.('Officer updated.');
      loadOfficers();
    }
  };

  const resendVerify = async (id) => {
    const res = await authFetch(`/admin/officers/${id}/resend-verification`, { method: 'POST' });
    const data = await res.json();
    if (res.ok) {
      setCreatedInfo({
        officer: { email: data.emailStatus?.to || 'Officer' },
        verificationLink: data.verificationLink,
        emailStatus: data.emailStatus,
      });
      if (data.emailStatus?.sent) {
        onNotify?.('Verification email resent to Gmail!');
      } else {
        onNotify?.(`Link regenerated, but Gmail failed: ${data.emailStatus?.error || 'SMTP not configured'}`);
      }
    }
  };

  const addLostItem = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      await authFetch('/lost-found/lost', {
        method: 'POST',
        body: JSON.stringify({ ...newLost, bookingId: 'ADMIN-ADDED', userEmail: 'admin@hztms.com' }),
      });
      setNewLost({ itemName: '', itemName_am: '', category: '', description: '', lostDate: '', lostLocation: '', contactPhone: '', assignedOfficerName: '' });
      onNotify?.('Lost item added.');
      onRefresh?.();
    } finally {
      setSaving(false);
    }
  };

  const addFoundItem = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      let imageUrl = '';
      if (foundImg) imageUrl = await uploadImage(foundImg);
      await authFetch('/lost-found/admin/found', {
        method: 'POST',
        body: JSON.stringify({ ...newFound, imageUrl, postedByRole: 'Admin', isPublished: true, status: 'Published' }),
      });
      setNewFound({
        itemName: '', itemName_am: '', category: '', description: '', description_am: '',
        foundDate: '', foundLocation: '', foundLocation_am: '', foundBy: 'Station Office', contactPhone: '+251 46 000 0000', assignedOfficerName: '',
      });
      setFoundImg(null);
      e.target.reset();
      onNotify?.('Found item posted & published.');
      onRefresh?.();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="admin-section">
      <h1>🔍 {am ? 'የጠፋ እና የተገኘ እቃ ኦፊሰር አስተዳደር ፓነል' : 'Lost & Found Officer Management Panel'}</h1>

      <div className="admin-filter-row">
        <button type="button" className={`btn ${subTab === 'lost' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setSubTab('lost')}>
          {am ? `1. የጠፉ እቃዎች አስተዳደር (${lostItems.length})` : `1. Lost Items Management (${lostItems.length})`}
        </button>
        <button type="button" className={`btn ${subTab === 'found' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setSubTab('found')}>
          {am ? `2. የተገኙ እቃዎች አስተዳደር (${foundItems.length})` : `2. Found Items Management (${foundItems.length})`}
        </button>
        <button type="button" className={`btn ${subTab === 'officers' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setSubTab('officers')}>
          👤 {am ? `የኦፊሰሮች መለያ (${officers.length})` : `Officer Accounts (${officers.length})`}
        </button>
      </div>

      {err && <div className="booking-error">{err}</div>}

      {/* SECTION 1: LOST ITEMS MANAGEMENT PAGE */}
      {subTab === 'lost' && (
        <>
          <form className="admin-form register-form" onSubmit={addLostItem}>
            <h3 className="form-section-title">{am ? 'የጠፋ እቃ መዝገብ ጨምር (EN & አማርኛ)' : 'Add Lost Item Record (English & አማርኛ)'}</h3>
            <div className="form-grid">
              <div className="input-group"><label>{am ? 'የእቃው ስም (EN)' : 'Item Name (EN)'}</label><input className="field" value={newLost.itemName} onChange={(e) => setNewLost({ ...newLost, itemName: e.target.value })} required /></div>
              <div className="input-group"><label>{am ? 'የእቃው ስም (AM)' : 'Item Name (AM)'}</label><input className="field" value={newLost.itemName_am} onChange={(e) => setNewLost({ ...newLost, itemName_am: e.target.value })} /></div>
              <div className="input-group"><label>{am ? 'ምድብ' : 'Category'}</label><input className="field" value={newLost.category} onChange={(e) => setNewLost({ ...newLost, category: e.target.value })} required /></div>
              <div className="input-group"><label>{am ? 'የመገኛ ስልክ' : 'Contact Phone'}</label><input className="field" value={newLost.contactPhone} onChange={(e) => setNewLost({ ...newLost, contactPhone: e.target.value })} required /></div>
              <div className="input-group"><label>{am ? 'የጠፋበት ቀን' : 'Date Lost'}</label><input type="date" className="field" value={newLost.lostDate} onChange={(e) => setNewLost({ ...newLost, lostDate: e.target.value })} required /></div>
              <div className="input-group"><label>{am ? 'ቦታ' : 'Location'}</label><input className="field" value={newLost.lostLocation} onChange={(e) => setNewLost({ ...newLost, lostLocation: e.target.value })} required /></div>
              <div className="input-group">
                <label>{am ? 'ኦፊሰር መድብ' : 'Assign Officer'}</label>
                <select className="field" value={newLost.assignedOfficerName} onChange={(e) => setNewLost({ ...newLost, assignedOfficerName: e.target.value })}>
                  <option value="">{am ? '-- አማራጭ ኦፊሰር --' : '-- Optional Officer --'}</option>
                  {officers.map((o) => <option key={o._id} value={o.name}>{o.name}</option>)}
                </select>
              </div>
              <div className="input-group" style={{ gridColumn: '1 / -1' }}><label>{am ? 'መግለጫ' : 'Description'}</label><textarea className="field" rows="2" value={newLost.description} onChange={(e) => setNewLost({ ...newLost, description: e.target.value })} required /></div>
            </div>
            <button type="submit" className="btn btn-primary submit-btn" disabled={saving}>{am ? '+ የጠፋ እቃ ጨምር' : '+ Add Lost Item'}</button>
          </form>

          <div className="admin-filter-row" style={{ marginBottom: 12 }}>
            {[
              { id: 'ALL', label: am ? `ሁሉም (${lostItems.length})` : `All Reports (${lostItems.length})` },
              { id: 'Passenger', label: am ? `የተሳፋሪዎች ሪፖርት (${lostItems.filter((l) => resolveReportCategory(l, 'reporterRole') === 'Passenger').length})` : `Passengers Report (${lostItems.filter((l) => resolveReportCategory(l, 'reporterRole') === 'Passenger').length})` },
              { id: 'Guest', label: am ? `የእንግዶች ሪፖርት (${lostItems.filter((l) => resolveReportCategory(l, 'reporterRole') === 'Guest').length})` : `Guests Report (${lostItems.filter((l) => resolveReportCategory(l, 'reporterRole') === 'Guest').length})` },
              { id: 'Employee', label: am ? `የሰራተኞች ሪፖርት (${lostItems.filter((l) => resolveReportCategory(l, 'reporterRole') === 'Employee').length})` : `Employees Report (${lostItems.filter((l, ) => resolveReportCategory(l, 'reporterRole') === 'Employee').length})` },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`btn ${reportCatFilter === cat.id ? 'btn-primary' : 'btn-outline'}`}
                style={{ padding: '6px 12px', fontSize: 12 }}
                onClick={() => setReportCatFilter(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="tw card" style={{ padding: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>{am ? 'እቃ' : 'Item'}</th>
                  <th>{am ? 'ምድብ / ቲኬት / ሪፖርተር' : 'Category / Ticket / Reporter'}</th>
                  <th>{am ? 'የተመደበ ኦፊሰር' : 'Assigned Officer'}</th>
                  <th>{am ? 'ሁኔታ' : 'Status'}</th>
                  <th>{am ? 'ተግባር' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {lostItems
                  .filter((l) => reportCatFilter === 'ALL' || resolveReportCategory(l, 'reporterRole') === reportCatFilter)
                  .map((l) => {
                    const cat = resolveReportCategory(l, 'reporterRole');
                    return (
                  <tr key={l._id}>
                    <td>
                      {l.imageUrl && <img src={resolveImageUrl(l.imageUrl)} alt="" className="admin-thumb" style={{ marginBottom: 4 }} />}
                      <b>{l.itemName}</b><br /><small className="muted">{l.category} · {l.lostLocation} ({l.lostDate})</small>
                    </td>
                    <td>
                      <span className={`st ${cat === 'Passenger' ? 'Confirmed' : cat === 'Employee' ? 'Available' : 'Pending'}`} style={{ marginRight: 6 }}>
                        {cat === 'Passenger' ? (am ? 'ተሳፋሪ' : 'Passengers') : cat === 'Employee' ? (am ? 'ሰራተኛ' : 'Employees') : (am ? 'እንግዳ' : 'Guests')}
                      </span>
                      <code>{l.transactionId || l.bookingId}</code><br />
                      <small className="muted">{l.userEmail} · {l.contactPhone}</small>
                    </td>
                    <td>
                      <select
                        className="field"
                        style={{ padding: 5, fontSize: 12 }}
                        value={l.assignedOfficerName || ''}
                        onChange={(e) => authFetch(`/lost-found/admin/lost/${l._id}`, { method: 'PUT', body: JSON.stringify({ assignedOfficerName: e.target.value }) }).then(onRefresh)}
                      >
                        <option value="">Unassigned</option>
                        {officers.map((o) => <option key={o._id} value={o.name}>{o.name}</option>)}
                      </select>
                    </td>
                    <td>
                      <select
                        className="field"
                        style={{ padding: 5, fontSize: 12 }}
                        value={l.status}
                        onChange={(e) => authFetch(`/lost-found/admin/lost/${l._id}`, { method: 'PUT', body: JSON.stringify({ status: e.target.value }) }).then(onRefresh)}
                      >
                        {['Reported', 'Under Review', 'Under Verification', 'Found', 'Matched', 'Returned', 'Closed', 'Rejected'].map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </td>
                    <td>
                      <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => authFetch(`/lost-found/admin/lost/${l._id}`, { method: 'DELETE' }).then(onRefresh)}>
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

      {/* SECTION 2: FOUND ITEMS MANAGEMENT PAGE */}
      {subTab === 'found' && (
        <>
          <form className="admin-form register-form" onSubmit={addFoundItem}>
            <h3 className="form-section-title">{am ? 'የተገኘ እቃ ልጥፍ (ምስል እና በሁለት ቋንቋ)' : 'Post Found Item (Image & Bilingual Details)'}</h3>
            <div className="form-grid">
              <div className="input-group"><label>{am ? 'የእቃው ስም (EN)' : 'Item Name (EN)'}</label><input className="field" value={newFound.itemName} onChange={(e) => setNewFound({ ...newFound, itemName: e.target.value })} required /></div>
              <div className="input-group"><label>{am ? 'የእቃው ስም (AM)' : 'Item Name (AM)'}</label><input className="field" value={newFound.itemName_am} onChange={(e) => setNewFound({ ...newFound, itemName_am: e.target.value })} /></div>
              <div className="input-group"><label>{am ? 'ምድብ' : 'Category'}</label><input className="field" value={newFound.category} onChange={(e) => setNewFound({ ...newFound, category: e.target.value })} required /></div>
              <div className="input-group"><label>{am ? 'የተገኘበት ቀን' : 'Found Date'}</label><input type="date" className="field" value={newFound.foundDate} onChange={(e) => setNewFound({ ...newFound, foundDate: e.target.value })} required /></div>
              <div className="input-group"><label>{am ? 'የተገኘበት ቦታ (EN)' : 'Found Location (EN)'}</label><input className="field" value={newFound.foundLocation} onChange={(e) => setNewFound({ ...newFound, foundLocation: e.target.value })} required /></div>
              <div className="input-group"><label>{am ? 'የተገኘበት ቦታ (AM)' : 'Found Location (AM)'}</label><input className="field" value={newFound.foundLocation_am} onChange={(e) => setNewFound({ ...newFound, foundLocation_am: e.target.value })} /></div>
              <div className="input-group"><label>{am ? 'ስልክ ቁጥር' : 'Contact Phone'}</label><input className="field" value={newFound.contactPhone} onChange={(e) => setNewFound({ ...newFound, contactPhone: e.target.value })} required /></div>
              <div className="input-group"><label>{am ? 'ምስል ይጫኑ' : 'Upload Photo'}</label><input type="file" className="field" accept="image/*" onChange={(e) => setFoundImg(e.target.files?.[0] || null)} /></div>
              <div className="input-group" style={{ gridColumn: '1 / -1' }}><label>{am ? 'መግለጫ (EN)' : 'Description (EN)'}</label><textarea className="field" rows="2" value={newFound.description} onChange={(e) => setNewFound({ ...newFound, description: e.target.value })} required /></div>
              <div className="input-group" style={{ gridColumn: '1 / -1' }}><label>{am ? 'መግለጫ (AM)' : 'Description (AM)'}</label><textarea className="field" rows="2" value={newFound.description_am} onChange={(e) => setNewFound({ ...newFound, description_am: e.target.value })} /></div>
            </div>
            <button type="submit" className="btn btn-primary submit-btn" disabled={saving}>{am ? '+ የተገኘ እቃ ለጥፍ' : '+ Post & Publish Found Item'}</button>
          </form>

          <div className="admin-filter-row" style={{ marginBottom: 12 }}>
            {[
              { id: 'ALL', label: am ? `ሁሉም (${foundItems.length})` : `All Reports (${foundItems.length})` },
              { id: 'Passenger', label: am ? `የተሳፋሪዎች ሪፖርት (${foundItems.filter((f) => resolveReportCategory(f, 'postedByRole') === 'Passenger').length})` : `Passengers Report (${foundItems.filter((f) => resolveReportCategory(f, 'postedByRole') === 'Passenger').length})` },
              { id: 'Guest', label: am ? `የእንግዶች ሪፖርት (${foundItems.filter((f) => resolveReportCategory(f, 'postedByRole') === 'Guest').length})` : `Guests Report (${foundItems.filter((f) => resolveReportCategory(f, 'postedByRole') === 'Guest').length})` },
              { id: 'Employee', label: am ? `የሰራተኞች ሪፖርት (${foundItems.filter((f) => resolveReportCategory(f, 'postedByRole') === 'Employee').length})` : `Employees Report (${foundItems.filter((f) => resolveReportCategory(f, 'postedByRole') === 'Employee').length})` },
            ].map((cat) => (
              <button
                key={cat.id}
                type="button"
                className={`btn ${reportCatFilter === cat.id ? 'btn-primary' : 'btn-outline'}`}
                style={{ padding: '6px 12px', fontSize: 12 }}
                onClick={() => setReportCatFilter(cat.id)}
              >
                {cat.label}
              </button>
            ))}
          </div>

          <div className="tw card" style={{ padding: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>{am ? 'ምስል / እቃ' : 'Photo / Item'}</th>
                  <th>{am ? 'ምድብ / ቦታ እና ጥያቄ' : 'Category / Location & Claim'}</th>
                  <th>{am ? 'የተመደበ ኦፊሰር' : 'Assigned Officer'}</th>
                  <th>{am ? 'ሁኔታ' : 'Status'}</th>
                  <th>{am ? 'ተግባር' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {foundItems
                  .filter((f) => reportCatFilter === 'ALL' || resolveReportCategory(f, 'postedByRole') === reportCatFilter)
                  .map((f) => {
                    const cat = resolveReportCategory(f, 'postedByRole');
                    return (
                  <tr key={f._id}>
                    <td>
                      {f.imageUrl && <img src={resolveImageUrl(f.imageUrl)} alt="" className="admin-thumb" style={{ marginBottom: 4 }} />}
                      <b>{f.itemName}</b><br /><small className="muted">{f.category} · {f.description}</small>
                    </td>
                    <td>
                      <span className={`st ${cat === 'Passenger' ? 'Confirmed' : cat === 'Employee' ? 'Available' : 'Pending'}`} style={{ marginRight: 6 }}>
                        {cat === 'Passenger' ? (am ? 'ተሳፋሪ' : 'Passengers') : cat === 'Employee' ? (am ? 'ሰራተኛ' : 'Employees') : (am ? 'እንግዳ' : 'Guests')}
                      </span>
                      {(f.transactionId || f.bookingId) && <code>{f.transactionId || f.bookingId}</code>}
                      <div>{f.foundLocation} ({f.foundDate})</div>
                      {f.claimedBy && (
                        <div className="admin-reply" style={{ marginTop: 4 }}>
                          {am ? 'ጠያቂ:' : 'Claim:'} {f.claimedBy} ({f.claimPhone})
                          {f.claimTransactionId && <> · Txn: <code>{f.claimTransactionId}</code></>}
                        </div>
                      )}
                    </td>
                    <td>
                      <select
                        className="field"
                        style={{ padding: 5, fontSize: 12 }}
                        value={f.assignedOfficerName || ''}
                        onChange={(e) => authFetch(`/lost-found/admin/found/${f._id}`, { method: 'PUT', body: JSON.stringify({ assignedOfficerName: e.target.value }) }).then(onRefresh)}
                      >
                        <option value="">Unassigned</option>
                        {officers.map((o) => <option key={o._id} value={o.name}>{o.name}</option>)}
                      </select>
                    </td>
                    <td>
                      <select
                        className="field"
                        style={{ padding: 5, fontSize: 12 }}
                        value={f.status}
                        onChange={(e) => authFetch(`/lost-found/admin/found/${f._id}`, { method: 'PUT', body: JSON.stringify({ status: e.target.value }) }).then(onRefresh)}
                      >
                        {['Reported', 'Published', 'Under Verification', 'Matched', 'Claim Pending', 'Returned', 'Closed', 'Rejected'].map((st) => (
                          <option key={st} value={st}>{st}</option>
                        ))}
                      </select>
                    </td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        className={`btn ${f.isPublished ? 'btn-outline' : 'btn-primary'}`}
                        style={{ padding: '5px 10px', fontSize: 12 }}
                        onClick={() => authFetch(`/lost-found/admin/found/${f._id}`, { method: 'PUT', body: JSON.stringify({ isPublished: !f.isPublished, status: !f.isPublished ? 'Published' : f.status }) }).then(onRefresh)}
                      >
                        {f.isPublished ? 'Unpublish' : 'Publish'}
                      </button>
                      <button
                        type="button"
                        className="btn btn-outline"
                        style={{ padding: '5px 10px', fontSize: 12 }}
                        onClick={() => authFetch(`/lost-found/admin/found/${f._id}`, { method: 'DELETE' }).then(onRefresh)}
                      >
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

      {/* SECTION 3: OFFICER ACCOUNTS */}
      {subTab === 'officers' && (
        <>
          <form className="admin-form register-form" onSubmit={createOfficer}>
            <h3 className="form-section-title">{am ? 'የጠፋ/የተገኘ እቃ ኦፊሰር መለያ ፍጠር (ኢሜይል ማረጋገጫ ብቻ)' : 'Create Lost & Found Officer Account (Email Verification Only)'}</h3>
            <p className="muted" style={{ fontSize: 13 }}>
              {am
                ? 'የኦፊሰሩን ስም እና ኢሜይል ያስገቡ። የማረጋገጫ ሊንክ ወደ Gmail ይላካል፤ ኦፊሰሩ የራሱን የተጠቃሚ ስም እና የይለፍ ቃል ይፈጥራል፤ ከዚያ እርስዎ አረጋግጠው ያነቁታል።'
                : "Enter the officer's name and email. The system automatically generates the account and sends a verification link — no registration form is required."}
            </p>
            <div className="form-grid">
              <div className="input-group">
                <label>{am ? 'የኦፊሰሩ ሙሉ ስም *' : 'Officer Full Name *'}</label>
                <input className="field" value={officerForm.name} onChange={(e) => setOfficerForm({ ...officerForm, name: e.target.value })} required />
              </div>
              <div className="input-group">
                <label>{am ? 'የኦፊሰሩ ኢሜይል *' : 'Officer Email Address *'}</label>
                <input type="email" className="field" value={officerForm.email} onChange={(e) => setOfficerForm({ ...officerForm, email: e.target.value })} required />
              </div>
            </div>
            <button type="submit" className="btn btn-primary submit-btn" disabled={saving}>
              {saving ? (am ? 'በመፍጠር ላይ...' : 'Creating...') : (am ? '+ ኦፊሰር ፍጠር እና የማረጋገጫ ኢሜይል ላክ' : '+ Create Officer & Send Verification Email')}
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
                  <th>{am ? 'ማረጋገጫ / ሁኔታ' : 'Verified / Status'}</th>
                  <th>{am ? 'ተግባር' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {officers.length === 0 ? (
                  <tr><td colSpan="4">{am ? 'እስካሁን የተፈጠረ ኦፊሰር የለም።' : 'No Lost & Found Officers created yet.'}</td></tr>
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
                          <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => resendVerify(o._id)}>{am ? 'ሊንክ በድጋሚ ላክ' : 'Resend Link'}</button>
                        )}
                        {o.status === 'PendingReview' ? (
                          <button type="button" className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => updateOfficer(o._id, { status: 'Active' })}>
                            {am ? 'አረጋግጥ እና አንቃ' : 'Cross-Check & Activate'}
                          </button>
                        ) : (
                          <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => updateOfficer(o._id, { status: o.status === 'Active' ? 'Suspended' : 'Active' })}>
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
    </div>
  );
}
