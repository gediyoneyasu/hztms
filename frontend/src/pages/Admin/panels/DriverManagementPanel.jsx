import { useState, useEffect, useCallback } from 'react';
import { API_URL } from '../../../utils/constants.js';
import { isValidLettersName, isValidPhone } from '../../../utils/validators.js';
import { useLanguage } from '../../../context/LanguageContext.jsx';

export default function DriverManagementPanel({ token, schedules = [], routes = [], onNotify }) {
  const { lang } = useLanguage();
  const am = lang === 'am';

  const [drivers, setDrivers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [methodTab, setMethodTab] = useState('direct'); // 'direct' | 'excel' | 'list'
  const [directForm, setDirectForm] = useState({
    name: '', email: '', phone: '', licenseNumber: '', address: '', password: '', assignedBusId: '', assignedRoute: '',
  });
  const [excelFile, setExcelFile] = useState(null);
  const [excelResult, setExcelResult] = useState(null);
  const [directResult, setDirectResult] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadDrivers = useCallback(async () => {
    try {
      const res = await fetch(`${API_URL}/admin/drivers`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = await res.json();
      if (res.ok) {
        setDrivers(data.drivers || []);
        setInvitations(data.invitations || []);
      }
    } catch (e) {
      console.error(e);
    }
  }, [token]);

  useEffect(() => {
    loadDrivers();
  }, [loadDrivers]);

  const registerDirect = async (e) => {
    e.preventDefault();
    setError('');
    setDirectResult(null);
    if (!isValidLettersName(directForm.name)) {
      setError(am ? 'የሹፌሩ ሙሉ ስም ፊደላትን ብቻ መያዝ አለበት።' : 'Driver Full Name must contain letters only.');
      return;
    }
    if (directForm.phone && !isValidPhone(directForm.phone)) {
      setError(am ? 'ስልክ ቁጥር ትክክለኛ ቁጥር መሆን አለበት።' : 'Phone Number must be a valid numeric phone number.');
      return;
    }
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/admin/drivers/direct`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(directForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || (am ? 'ቀጥታ ምዝገባ አልተሳካም' : 'Direct registration failed'));
      setDirectResult(data);
      setDirectForm({ name: '', email: '', phone: '', licenseNumber: '', address: '', password: '', assignedBusId: '', assignedRoute: '' });
      if (data.emailStatus?.sent) {
        onNotify?.(am ? `ሹፌሩ ተመዝግቧል፤ የመግቢያ መረጃ ወደ ${data.driver?.email} ተልኳል!` : `Driver registered & credentials sent to ${data.driver?.email}!`);
      } else {
        onNotify?.(am ? `ሹፌሩ ተመዝግቧል፣ ነገር ግን Gmail አልተላከም (${data.emailStatus?.error || 'SMTP አልተዋቀረም'})` : `Driver registered, but Gmail failed: ${data.emailStatus?.error || 'SMTP not configured'}`);
      }
      loadDrivers();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const uploadExcel = async (e) => {
    e.preventDefault();
    setError('');
    setExcelResult(null);
    if (!excelFile) {
      setError(am ? 'እባክዎ የExcel (.xlsx, .xls) ወይም CSV ፋይል ይምረጡ።' : 'Please select an Excel (.xlsx, .xls) or CSV file.');
      return;
    }
    setSaving(true);
    try {
      const body = new FormData();
      body.append('file', excelFile);
      const res = await fetch(`${API_URL}/admin/drivers/upload-excel`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${token}` },
        body,
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || (am ? 'Excel መጫን አልተሳካም' : 'Excel upload failed'));
      setExcelResult(data);
      setExcelFile(null);
      e.target.reset();
      onNotify?.(am ? `${data.invitedCount} የሹፌር ግብዣ(ዎች) ተፈጥረዋል፤ ${data.emailsSentCount || 0} በGmail ተልከዋል።` : `Created ${data.invitedCount} driver invitation(s); ${data.emailsSentCount || 0} delivered via Gmail.`);
      loadDrivers();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const downloadSampleCsv = () => {
    const sample = [
      ['Full Name', 'Phone Number', 'Email Address', 'License Number', 'Address', 'Bus ID', 'Route'],
      ['Abebe Bikila', '0911223344', 'abebe.driver@example.com', 'DL-ETH-1001', 'Hossana', 'HZ-101', 'Addis Ababa'],
      ['Kebede Tadesse', '0922334455', 'kebede.driver@example.com', 'DL-ETH-1002', 'Hossana', 'HZ-201', 'Hawassa'],
    ];
    const csv = sample.map((r) => r.join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'drivers-template.csv';
    a.click();
  };

  const updateDriver = async (id, patch) => {
    const res = await fetch(`${API_URL}/admin/drivers/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      onNotify?.(am ? 'የሹፌር መረጃ ተዘምኗል።' : 'Driver updated.');
      loadDrivers();
    }
  };

  const deleteDriver = async (id) => {
    if (!window.confirm(am ? 'ይህን የሹፌር መለያ መሰረዝ ይፈልጋሉ?' : 'Delete this driver account?')) return;
    await fetch(`${API_URL}/admin/drivers/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    loadDrivers();
  };

  const reviewInvite = async (id, action) => {
    const res = await fetch(`${API_URL}/admin/drivers/invitations/${id}/review`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ action }),
    });
    const data = await res.json();
    if (!res.ok) {
      setError(data.message || (am ? 'ግምገማ አልተሳካም' : 'Review failed'));
      return;
    }
    onNotify?.(action === 'approve' ? (am ? 'ግብዣው ጸድቋል።' : 'Invitation approved.') : (am ? 'ግብዣው ውድቅ ተደርጓል።' : 'Invitation rejected.'));
    loadDrivers();
  };

  const mismatchCount = invitations.filter((i) => i.status === 'RejectedReview').length;

  return (
    <div className="admin-section">
      <h1>🚌 {am ? 'የሹፌሮች አስተዳደር ፓነል' : 'Driver Management Panel'}</h1>

      <div className="admin-filter-row">
        <button type="button" className={`btn ${methodTab === 'direct' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMethodTab('direct')}>
          {am ? 'ሀ. ቀጥታ ምዝገባ' : 'A. Direct Registration'}
        </button>
        <button type="button" className={`btn ${methodTab === 'excel' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMethodTab('excel')}>
          {am ? 'ለ. Excel መጫን እና ግብዣ' : 'B. Excel Upload & Invitation'} {mismatchCount > 0 && `(${mismatchCount} ${am ? 'ግምገማ' : 'Review'})`}
        </button>
        <button type="button" className={`btn ${methodTab === 'list' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMethodTab('list')}>
          {am ? 'ሁሉም ሹፌሮች' : 'All Drivers'} ({drivers.length})
        </button>
      </div>

      {error && <div className="booking-error">{error}</div>}

      {/* METHOD A: DIRECT REGISTRATION */}
      {methodTab === 'direct' && (
        <form onSubmit={registerDirect} className="admin-form register-form">
          <h3 className="form-section-title">{am ? 'ዘዴ ሀ፡ ቀጥታ የሹፌር ምዝገባ' : 'Method A: Direct Driver Registration'}</h3>
          <div className="form-grid">
            <div className="input-group">
              <label>{am ? 'ሙሉ ስም (ፊደላት ብቻ) *' : 'Full Name (Letters only) *'}</label>
              <input className="field" value={directForm.name} onChange={(e) => setDirectForm({ ...directForm, name: e.target.value })} required />
            </div>
            <div className="input-group">
              <label>{am ? 'ኢሜይል አድራሻ *' : 'Email Address *'}</label>
              <input type="email" className="field" value={directForm.email} onChange={(e) => setDirectForm({ ...directForm, email: e.target.value })} required />
            </div>
            <div className="input-group">
              <label>{am ? 'ስልክ ቁጥር *' : 'Phone Number *'}</label>
              <input className="field" placeholder="09xxxxxxxx" value={directForm.phone} onChange={(e) => setDirectForm({ ...directForm, phone: e.target.value })} required />
            </div>
            <div className="input-group">
              <label>{am ? 'የመንጃ ፈቃድ ቁጥር *' : "Driver's License Number *"}</label>
              <input className="field" value={directForm.licenseNumber} onChange={(e) => setDirectForm({ ...directForm, licenseNumber: e.target.value })} required />
            </div>
            <div className="input-group">
              <label>{am ? 'አድራሻ' : 'Address'}</label>
              <input className="field" value={directForm.address} onChange={(e) => setDirectForm({ ...directForm, address: e.target.value })} />
            </div>
            <div className="input-group">
              <label>{am ? 'የይለፍ ቃል (በራስ-ሰር እንዲፈጠር ባዶ ይተዉት)' : 'Password (leave blank to auto-generate)'}</label>
              <input type="text" className="field" value={directForm.password} onChange={(e) => setDirectForm({ ...directForm, password: e.target.value })} />
            </div>
            <div className="input-group">
              <label>{am ? 'አውቶቡስ መድብ' : 'Assign Bus ID'}</label>
              <select className="field" value={directForm.assignedBusId} onChange={(e) => setDirectForm({ ...directForm, assignedBusId: e.target.value })}>
                <option value="">{am ? '-- አማራጭ አውቶቡስ --' : '-- Optional Bus --'}</option>
                {schedules.map((s) => <option key={s._id} value={s.busId}>{s.busId} ({am && s.to_am ? s.to_am : s.to})</option>)}
              </select>
            </div>
            <div className="input-group">
              <label>{am ? 'መስመር መድብ' : 'Assign Route'}</label>
              <select className="field" value={directForm.assignedRoute} onChange={(e) => setDirectForm({ ...directForm, assignedRoute: e.target.value })}>
                <option value="">{am ? '-- አማራጭ መስመር --' : '-- Optional Route --'}</option>
                {routes.map((r) => <option key={r._id} value={r.to}>{am && r.from_am ? r.from_am : r.from || 'Hossana'} → {am && r.to_am ? r.to_am : r.to}</option>)}
              </select>
            </div>
          </div>
          <button type="submit" className="btn btn-primary submit-btn" disabled={saving}>
            {saving ? (am ? 'በመመዝገብ ላይ...' : 'Registering...') : (am ? '+ ሹፌሩን በቀጥታ መዝግብ' : '+ Register Driver Directly')}
          </button>

          {directResult && (
            <div className="admin-reply" style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
              <div style={{
                padding: '8px 12px',
                borderRadius: 6,
                fontSize: 13,
                fontWeight: 600,
                background: directResult.emailStatus?.sent ? '#ecfdf5' : '#fef3c7',
                color: directResult.emailStatus?.sent ? '#065f46' : '#92400e',
              }}>
                {directResult.emailStatus?.sent
                  ? (am ? `የGmail መግቢያ መረጃ ወደ ${directResult.driver?.email} ተልኳል።` : `Gmail credentials delivered to ${directResult.driver?.email}.`)
                  : (am ? `Gmail መላክ አልተሳካም (${directResult.emailStatus?.error || 'Gmail ቅንብርን ያስተካክሉ'})። መረጃውን በቀጥታ ያጋሩ:` : `Gmail delivery failed (${directResult.emailStatus?.error || 'Configure Gmail Settings tab'}). Share these credentials directly:`)}
              </div>
              <div><b>{am ? 'ሹፌሩ ተፈጥሯል!' : 'Driver Created!'}</b> {am ? 'ኢሜይል:' : 'Email:'} <code>{directResult.driver?.email}</code> · {am ? 'መነሻ የይለፍ ቃል:' : 'Initial Password:'} <code>{directResult.initialPassword}</code></div>
            </div>
          )}
        </form>
      )}

      {/* METHOD B: EXCEL UPLOAD & INVITATION */}
      {methodTab === 'excel' && (
        <>
          <form onSubmit={uploadExcel} className="admin-form register-form">
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <h3 className="form-section-title" style={{ marginBottom: 0, borderBottom: 0 }}>
                {am ? 'ዘዴ ለ፡ Excel ፋይል መጫን እና የግብዣ ሊንክ መላክ' : 'Method B: Upload Excel File & Send Invitation Links'}
              </h3>
              <button type="button" className="btn btn-outline" style={{ width: 'auto', padding: '7px 14px' }} onClick={downloadSampleCsv}>
                ⬇ {am ? 'የናሙና አብነት (.csv) አውርድ' : 'Download Sample Template (.csv)'}
              </button>
            </div>
            <p className="muted" style={{ fontSize: 13 }}>
              {am
                ? 'የሚደገፉ አምዶች: Full Name, Phone Number, Email Address, License Number, Address, Bus ID, Route. ሹፌሮች በኢሜይል የግብዣ ሊንክ ይደርሳቸዋል፤ ሙሉ ስም እና መንጃ ፈቃድ ከExcel ጋር በራስ-ሰር ይረጋገጣሉ።'
                : 'Columns supported: Full Name, Phone Number, Email Address, License Number, Address, Bus ID, Route. Drivers receive an invitation link; Full Name & License Number are automatically verified against the uploaded sheet.'}
            </p>
            <input
              type="file"
              className="field"
              accept=".xlsx,.xls,.csv"
              onChange={(e) => setExcelFile(e.target.files?.[0] || null)}
              required
            />
            <button type="submit" className="btn btn-primary submit-btn" disabled={saving}>
              {saving ? (am ? 'Excel በማዘጋጀት ላይ...' : 'Processing Excel & Sending Invitations...') : (am ? '📤 Excel ጫን እና የሹፌር ግብዣዎችን ላክ' : '📤 Upload Excel & Send Driver Invitations')}
            </button>

            {excelResult && (
              <div className="admin-reply">
                <b>{am ? 'የተጋበዙ:' : 'Invited:'} {excelResult.invitedCount}</b> · <b>{am ? 'በGmail የተላከ:' : 'Gmail Delivered:'} {excelResult.emailsSentCount || 0}</b> · {am ? 'የተዘለሉ:' : 'Skipped:'} {excelResult.skippedCount}
                {excelResult.invitations?.map((inv) => (
                  <div key={inv._id} style={{ marginTop: 6, fontSize: 12 }}>
                    <span style={{ fontWeight: 700, color: inv.emailStatus?.sent ? '#065f46' : '#b45309', marginRight: 6 }}>
                      {inv.emailStatus?.sent
                        ? (am ? '[Gmail ተልኳል]' : '[Gmail Sent]')
                        : `[${am ? 'አልተላከም' : 'Email Failed'}: ${inv.emailStatus?.error || 'SMTP'}]`}
                    </span>
                    <b>{inv.fullName}</b> ({inv.email}) → <a href={inv.inviteLink} target="_blank" rel="noreferrer">{inv.inviteLink}</a>
                  </div>
                ))}
              </div>
            )}
          </form>

          <div className="tw card" style={{ padding: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>{am ? 'የExcel ሹፌር መረጃ' : 'Excel Driver Info'}</th>
                  <th>{am ? 'ሁኔታ / ማረጋገጫ' : 'Status / Verification'}</th>
                  <th>{am ? 'የገባ መረጃ' : 'Submitted Details'}</th>
                  <th>{am ? 'ተግባር' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {invitations.length === 0 ? (
                  <tr><td colSpan="4">{am ? 'እስካሁን የሹፌር ግብዣ አልተላከም።' : 'No driver invitations sent yet.'}</td></tr>
                ) : (
                  invitations.map((inv) => (
                    <tr key={inv._id}>
                      <td>
                        <b>{inv.fullName}</b><br />
                        <small className="muted">{inv.email} · {am ? 'ፈቃድ:' : 'Lic:'} {inv.licenseNumber}</small>
                      </td>
                      <td>
                        <span className={`st ${inv.status === 'Approved' ? 'Confirmed' : inv.status === 'RejectedReview' ? 'Pending' : 'Available'}`}>
                          {inv.status}
                        </span>
                        {inv.mismatchReason && <div style={{ fontSize: 11.5, color: '#b91c1c', marginTop: 4 }}>{inv.mismatchReason}</div>}
                      </td>
                      <td>
                        {inv.submittedData?.fullName ? (
                          <small>
                            {am ? 'ስም:' : 'Name:'} {inv.submittedData.fullName}<br />
                            {inv.submittedData.username && <>{am ? 'መለያ:' : 'Username:'} <code>@{inv.submittedData.username}</code><br /></>}
                            {am ? 'ፈቃድ:' : 'Lic:'} {inv.submittedData.licenseNumber}<br />
                            {am ? 'ስልክ:' : 'Phone:'} {inv.submittedData.phone}
                          </small>
                        ) : (
                          <a href={`/driver-register/${inv.token}`} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>
                            {am ? 'የግብዣ ሊንክ ክፈት' : 'Open Invite Link'}
                          </a>
                        )}
                      </td>
                      <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {inv.status === 'RejectedReview' && (
                          <>
                            <button type="button" className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => reviewInvite(inv._id, 'approve')}>
                              {am ? 'አጽድቅ' : 'Approve'}
                            </button>
                            <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => reviewInvite(inv._id, 'reject')}>
                              {am ? 'ውድቅ አድርግ' : 'Reject'}
                            </button>
                          </>
                        )}
                        <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => fetch(`${API_URL}/admin/drivers/invitations/${inv._id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }).then(loadDrivers)}>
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

      {/* ALL DRIVERS LIST */}
      {methodTab === 'list' && (
        <div className="tw card" style={{ padding: 0 }}>
          <table>
            <thead>
              <tr>
                <th>{am ? 'ሹፌር' : 'Driver'}</th>
                <th>{am ? 'ፈቃድ እና አድራሻ' : 'License & Address'}</th>
                <th>{am ? 'የተመደበ አውቶቡስ / መስመር' : 'Assigned Bus / Route'}</th>
                <th>{am ? 'ሁኔታ' : 'Status'}</th>
                <th>{am ? 'ተግባር' : 'Action'}</th>
              </tr>
            </thead>
            <tbody>
              {drivers.length === 0 ? (
                <tr><td colSpan="5">{am ? 'እስካሁን የተመዘገቡ ሹፌሮች የሉም።' : 'No drivers registered yet.'}</td></tr>
              ) : (
                drivers.map((d) => (
                  <tr key={d._id}>
                    <td>
                      <b>{d.name}</b>
                      {d.username && <span style={{ marginLeft: 6, fontSize: 12 }}><code>@{d.username}</code></span>}
                      <br />
                      <small className="muted">{d.email} · {d.phone}</small>
                    </td>
                    <td>{d.licenseNumber || '—'}<br /><small className="muted">{d.address}</small></td>
                    <td>
                      <input
                        className="field"
                        style={{ padding: 5, fontSize: 12, marginBottom: 4, width: 130 }}
                        placeholder={am ? 'የአውቶቡስ መለያ' : 'Bus ID'}
                        defaultValue={d.assignedBusId || ''}
                        onBlur={(e) => e.target.value !== (d.assignedBusId || '') && updateDriver(d._id, { assignedBusId: e.target.value })}
                      />
                      <input
                        className="field"
                        style={{ padding: 5, fontSize: 12, width: 130 }}
                        placeholder={am ? 'መስመር' : 'Route'}
                        defaultValue={d.assignedRoute || ''}
                        onBlur={(e) => e.target.value !== (d.assignedRoute || '') && updateDriver(d._id, { assignedRoute: e.target.value })}
                      />
                    </td>
                    <td><span className={`st ${d.status === 'Active' ? 'Confirmed' : 'Cancelled'}`}>{d.status}</span></td>
                    <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                      <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => updateDriver(d._id, { status: d.status === 'Active' ? 'Suspended' : 'Active' })}>
                        {d.status === 'Active' ? (am ? 'አግድ' : 'Suspend') : (am ? 'አንቃ' : 'Activate')}
                      </button>
                      <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => deleteDriver(d._id)}>
                        {am ? 'ሰርዝ' : 'Delete'}
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
