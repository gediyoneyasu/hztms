import { useState, useEffect, useCallback } from 'react';
import { API_URL, resolveImageUrl } from '../../../utils/constants.js';
import { isValidLettersName, isValidPhone } from '../../../utils/validators.js';
import { useLanguage } from '../../../context/LanguageContext.jsx';
import Modal from '../../../components/ui/Modal/Modal.jsx';

export default function DriverManagementPanel({ token, schedules = [], routes = [], onNotify }) {
  const { lang } = useLanguage();
  const am = lang === 'am';

  const [drivers, setDrivers] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [assignments, setAssignments] = useState([]);
  const [incidents, setIncidents] = useState([]);

  const [methodTab, setMethodTab] = useState('assignTrip'); // 'assignTrip' | 'direct' | 'excel' | 'list' | 'incidents'

  const [assignForm, setAssignForm] = useState({
    driverId: '',
    departureLocation: 'Hossana',
    destination: '',
    travelDate: new Date().toISOString().slice(0, 10),
    departureTime: '06:00 AM',
    busNumber: '',
    busType: 'Standard',
    passengerCount: 40,
    instructions: '',
  });
  const [editingAssign, setEditingAssign] = useState(null);

  const [directForm, setDirectForm] = useState({
    name: '', email: '', phone: '', licenseNumber: '', address: '', password: '', assignedBusId: '', assignedRoute: '',
  });
  const [excelFile, setExcelFile] = useState(null);
  const [excelResult, setExcelResult] = useState(null);
  const [directResult, setDirectResult] = useState(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  const loadAllDriverData = useCallback(async () => {
    try {
      const [drvRes, assignRes, incRes] = await Promise.all([
        fetch(`${API_URL}/admin/drivers`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API_URL}/admin/trip-assignments`, { headers: { Authorization: `Bearer ${token}` } }),
        fetch(`${API_URL}/admin/driver-incidents`, { headers: { Authorization: `Bearer ${token}` } }),
      ]);
      const drvData = await drvRes.json();
      if (drvRes.ok) {
        const list = drvData.drivers || [];
        setDrivers(list);
        setInvitations(drvData.invitations || []);
        setAssignForm((prev) => ({
          ...prev,
          driverId: prev.driverId || (list[0]?._id || ''),
        }));
      }
      const assignData = await assignRes.json();
      if (assignRes.ok) setAssignments(Array.isArray(assignData) ? assignData : []);
      const incData = await incRes.json();
      if (incRes.ok) setIncidents(Array.isArray(incData) ? incData : []);
    } catch (e) {
      console.error(e);
    }
  }, [token]);

  useEffect(() => {
    loadAllDriverData();
  }, [loadAllDriverData]);

  const handleAssignDriverChange = (driverId) => {
    const drv = drivers.find((d) => d._id === driverId);
    setAssignForm((prev) => ({
      ...prev,
      driverId,
      busNumber: drv?.assignedBusId || prev.busNumber,
      destination: drv?.assignedRoute || prev.destination,
    }));
  };

  const assignTrip = async (e) => {
    e.preventDefault();
    setError('');
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/admin/trip-assignments`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify(assignForm),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || (am ? 'ጉዞ መመደብ አልተሳካም' : 'Failed to assign trip'));
      onNotify?.(
        am
          ? `ጉዞ ${data.tripId} ለ${data.driverName} ተመድቧል እና ማሳወቂያ ተልኳል!`
          : `Trip ${data.tripId} assigned to ${data.driverName} & driver notified!`
      );
      setAssignForm((prev) => ({
        ...prev,
        destination: '',
        busNumber: '',
        instructions: '',
      }));
      loadAllDriverData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const saveEditAssignment = async (e) => {
    e.preventDefault();
    if (!editingAssign) return;
    setError('');
    setSaving(true);
    try {
      const res = await fetch(`${API_URL}/admin/trip-assignments/${editingAssign._id}`, {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({
          driverId: editingAssign.driverId?._id || editingAssign.driverId,
          departureLocation: editingAssign.departureLocation,
          destination: editingAssign.destination,
          travelDate: editingAssign.travelDate,
          departureTime: editingAssign.departureTime,
          busNumber: editingAssign.busNumber,
          busType: editingAssign.busType,
          passengerCount: editingAssign.passengerCount,
          instructions: editingAssign.instructions,
          status: editingAssign.status,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to update assignment');
      setEditingAssign(null);
      onNotify?.(am ? `ምደባ ${data.tripId} ተዘምኗል እና ሹፌሩ ተሳውቋል።` : `Assignment ${data.tripId} updated & driver notified.`);
      loadAllDriverData();
    } catch (err) {
      setError(err.message);
    } finally {
      setSaving(false);
    }
  };

  const cancelAssignment = async (id, tripId) => {
    if (!window.confirm(am ? `ጉዞ ${tripId}ን መሰረዝ ይፈልጋሉ?` : `Cancel trip assignment ${tripId}?`)) return;
    const res = await fetch(`${API_URL}/admin/trip-assignments/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ status: 'Cancelled' }),
    });
    if (res.ok) {
      onNotify?.(am ? `ጉዞ ${tripId} ተሰርዟል እና ሹፌሩ ተሳውቋል።` : `Assignment ${tripId} cancelled & driver notified.`);
      loadAllDriverData();
    }
  };

  const updateIncident = async (id, patch) => {
    const res = await fetch(`${API_URL}/admin/driver-incidents/${id}`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify(patch),
    });
    if (res.ok) {
      onNotify?.(am ? 'የክስተት ሁኔታ ተዘምኗል።' : 'Incident status updated.');
      loadAllDriverData();
    }
  };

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
      loadAllDriverData();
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
      loadAllDriverData();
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
      loadAllDriverData();
    }
  };

  const deleteDriver = async (id) => {
    if (!window.confirm(am ? 'ይህን የሹፌር መለያ መሰረዝ ይፈልጋሉ?' : 'Delete this driver account?')) return;
    await fetch(`${API_URL}/admin/drivers/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${token}` },
    });
    loadAllDriverData();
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
    loadAllDriverData();
  };

  const mismatchCount = invitations.filter((i) => i.status === 'RejectedReview').length;
  const openIncidentCount = incidents.filter((i) => i.status !== 'Resolved').length;

  const badgeClass = (st) => {
    if (st === 'Completed' || st === 'Accepted' || st === 'Resolved') return 'Confirmed';
    if (st === 'Active' || st === 'Pending Acceptance' || st === 'Pending' || st === 'Under Review') return 'Pending';
    if (st === 'Declined' || st === 'Cancelled' || st === 'Reported') return 'Cancelled';
    return 'Available';
  };

  return (
    <div className="admin-section">
      <h1>🚌 {am ? 'የሹፌሮች አስተዳደር እና የጉዞ ምደባ ፓነል' : 'Driver Management & Trip Assignment Panel'}</h1>

      <div className="admin-filter-row">
        <button type="button" className={`btn ${methodTab === 'assignTrip' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMethodTab('assignTrip')}>
          🗺️ {am ? `ጉዞ መድብ (${assignments.length})` : `Assign Trip (${assignments.length})`}
        </button>
        <button type="button" className={`btn ${methodTab === 'direct' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMethodTab('direct')}>
          {am ? 'ሀ. ቀጥታ ምዝገባ' : 'A. Direct Registration'}
        </button>
        <button type="button" className={`btn ${methodTab === 'excel' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMethodTab('excel')}>
          {am ? 'ለ. Excel መጫን እና ግብዣ' : 'B. Excel Upload & Invitation'} {mismatchCount > 0 && `(${mismatchCount} ${am ? 'ግምገማ' : 'Review'})`}
        </button>
        <button type="button" className={`btn ${methodTab === 'list' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMethodTab('list')}>
          {am ? 'ሁሉም ሹፌሮች' : 'All Drivers'} ({drivers.length})
        </button>
        <button type="button" className={`btn ${methodTab === 'incidents' ? 'btn-primary' : 'btn-outline'}`} onClick={() => setMethodTab('incidents')}>
          ⚠️ {am ? `የሹፌር ክስተቶች (${openIncidentCount})` : `Driver Incidents (${openIncidentCount})`}
        </button>
      </div>

      {error && <div className="booking-error">{error}</div>}

      {/* PART 2: ASSIGN TRIP & TRIP ASSIGNMENT MANAGEMENT */}
      {methodTab === 'assignTrip' && (
        <>
          <form onSubmit={assignTrip} className="admin-form register-form">
            <h3 className="form-section-title">🗺️ {am ? 'ለተመዘገበ ሹፌር ጉዞ መድብ' : 'Assign Trip to Registered Driver'}</h3>
            <div className="form-grid">
              <div className="input-group">
                <label>1. {am ? 'ሹፌር ይምረጡ (ስም / መለያ) *' : 'Driver Name / ID *'}</label>
                <select
                  className="field"
                  value={assignForm.driverId}
                  onChange={(e) => handleAssignDriverChange(e.target.value)}
                  required
                >
                  <option value="">{am ? '-- ሹፌር ይምረጡ --' : '-- Select Registered Driver --'}</option>
                  {drivers.map((d) => (
                    <option key={d._id} value={d._id}>
                      {d.name} ({d.licenseNumber || d.email}) [{d.status}]
                    </option>
                  ))}
                </select>
              </div>
              <div className="input-group">
                <label>2. {am ? 'መነሻ ቦታ *' : 'Departure Location *'}</label>
                <input
                  className="field"
                  value={assignForm.departureLocation}
                  onChange={(e) => setAssignForm({ ...assignForm, departureLocation: e.target.value })}
                  required
                />
              </div>
              <div className="input-group">
                <label>3. {am ? 'መድረሻ *' : 'Destination *'}</label>
                <input
                  className="field"
                  list="hztms-route-destinations"
                  placeholder="e.g. Addis Ababa, Hawassa..."
                  value={assignForm.destination}
                  onChange={(e) => setAssignForm({ ...assignForm, destination: e.target.value })}
                  required
                />
                <datalist id="hztms-route-destinations">
                  {routes.map((r) => (
                    <option key={r._id} value={r.to} />
                  ))}
                </datalist>
              </div>
              <div className="input-group">
                <label>4. {am ? 'የጉዞ ቀን *' : 'Travel Date *'}</label>
                <input
                  type="date"
                  className="field"
                  value={assignForm.travelDate}
                  onChange={(e) => setAssignForm({ ...assignForm, travelDate: e.target.value })}
                  required
                />
              </div>
              <div className="input-group">
                <label>5. {am ? 'መነሻ ሰዓት *' : 'Departure Time *'}</label>
                <input
                  className="field"
                  placeholder="e.g. 06:00 AM"
                  value={assignForm.departureTime}
                  onChange={(e) => setAssignForm({ ...assignForm, departureTime: e.target.value })}
                  required
                />
              </div>
              <div className="input-group">
                <label>6. {am ? 'የአውቶቡስ ቁጥር / መለያ *' : 'Bus Number / Bus ID *'}</label>
                <input
                  className="field"
                  list="hztms-bus-numbers"
                  placeholder="e.g. HZ-101"
                  value={assignForm.busNumber}
                  onChange={(e) => setAssignForm({ ...assignForm, busNumber: e.target.value })}
                  required
                />
                <datalist id="hztms-bus-numbers">
                  {schedules.map((s) => (
                    <option key={s._id} value={s.busId} />
                  ))}
                </datalist>
              </div>
              <div className="input-group">
                <label>{am ? 'የአውቶቡስ ዓይነት' : 'Bus Type'}</label>
                <select
                  className="field"
                  value={assignForm.busType}
                  onChange={(e) => setAssignForm({ ...assignForm, busType: e.target.value })}
                >
                  <option value="Standard">Standard</option>
                  <option value="VIP">VIP</option>
                  <option value="Luxury">Luxury</option>
                  <option value="Mini Bus">Mini Bus</option>
                </select>
              </div>
              <div className="input-group">
                <label>7. {am ? 'የተሳፋሪ ብዛት *' : 'Passenger Count *'}</label>
                <input
                  type="number"
                  min="1"
                  className="field"
                  value={assignForm.passengerCount}
                  onChange={(e) => setAssignForm({ ...assignForm, passengerCount: Number(e.target.value) })}
                  required
                />
              </div>
              <div className="input-group" style={{ gridColumn: '1 / -1' }}>
                <label>8. {am ? 'ተጨማሪ የጉዞ መመሪያ (አማራጭ)' : 'Additional Trip Instructions (Optional)'}</label>
                <textarea
                  className="field"
                  rows="2"
                  placeholder={am ? 'ለሹፌሩ ልዩ መመሪያ ካለ እዚህ ያስገቡ...' : 'Special dispatch instructions, stops, or passenger pickup notes...'}
                  value={assignForm.instructions}
                  onChange={(e) => setAssignForm({ ...assignForm, instructions: e.target.value })}
                />
              </div>
            </div>
            <button type="submit" className="btn btn-primary submit-btn" disabled={saving || drivers.length === 0}>
              {saving ? (am ? 'በመመደብ ላይ...' : 'Assigning Trip...') : (am ? '+ ጉዞ መድብ እና ሹፌሩን አሳውቅ' : '+ Assign Trip & Notify Driver')}
            </button>
          </form>

          <div className="tw card" style={{ padding: 0 }}>
            <table>
              <thead>
                <tr>
                  <th>{am ? 'የጉዞ መለያ' : 'Trip ID'}</th>
                  <th>{am ? 'ሹፌር' : 'Assigned Driver'}</th>
                  <th>{am ? 'መስመር እና ሰዓት' : 'Route & Schedule'}</th>
                  <th>{am ? 'አውቶቡስ እና ተሳፋሪ' : 'Bus & Pax'}</th>
                  <th>{am ? 'የሹፌሩ ምላሽ' : 'Driver Response'}</th>
                  <th>{am ? 'የጉዞ ሁኔታ' : 'Trip Status'}</th>
                  <th>{am ? 'ተግባር' : 'Action'}</th>
                </tr>
              </thead>
              <tbody>
                {assignments.length === 0 ? (
                  <tr><td colSpan="7">{am ? 'እስካሁን የተመደበ ጉዞ የለም።' : 'No trip assignments created yet.'}</td></tr>
                ) : (
                  assignments.map((a) => (
                    <tr key={a._id}>
                      <td><b>{a.tripId}</b><br /><small className="muted">{new Date(a.createdAt).toLocaleDateString()}</small></td>
                      <td>
                        <b>{a.driverId?.name || a.driverName}</b><br />
                        <small className="muted">{a.driverId?.email || a.driverEmail}</small>
                      </td>
                      <td>
                        {a.departureLocation} → {a.destination}<br />
                        <small className="muted">{a.travelDate} · {a.departureTime}</small>
                      </td>
                      <td>
                        {a.busNumber} ({a.busType})<br />
                        <small className="muted">{a.passengerCount} {am ? 'ተሳፋሪዎች' : 'passengers'}</small>
                      </td>
                      <td>
                        <span className={`st ${badgeClass(a.driverResponse === 'Pending' ? 'Pending Acceptance' : a.driverResponse)}`}>
                          {a.driverResponse || 'Pending'}
                        </span>
                        {a.declineReason && (
                          <div style={{ fontSize: 11.5, color: '#b91c1c', marginTop: 4 }}>
                            {am ? 'ምክንያት:' : 'Reason:'} {a.declineReason}
                          </div>
                        )}
                      </td>
                      <td>
                        <span className={`st ${badgeClass(a.status)}`}>{a.status}</span>
                        {a.departureConfirmedAt && (
                          <div style={{ fontSize: 11, color: 'var(--mfg)', marginTop: 3 }}>
                            🚦 {new Date(a.departureConfirmedAt).toLocaleTimeString()}
                          </div>
                        )}
                        {a.arrivalConfirmedAt && (
                          <div style={{ fontSize: 11, color: '#166534' }}>
                            🏁 {new Date(a.arrivalConfirmedAt).toLocaleTimeString()}
                          </div>
                        )}
                      </td>
                      <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ padding: '5px 10px', fontSize: 12 }}
                          onClick={() => setEditingAssign({ ...a })}
                        >
                          {am ? 'አዘምን' : 'Edit'}
                        </button>
                        {a.status !== 'Cancelled' && a.status !== 'Completed' && (
                          <button
                            type="button"
                            className="btn btn-outline"
                            style={{ padding: '5px 10px', fontSize: 12, borderColor: '#ef4444', color: '#b91c1c' }}
                            onClick={() => cancelAssignment(a._id, a.tripId)}
                          >
                            {am ? 'ሰርዝ' : 'Cancel'}
                          </button>
                        )}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </>
      )}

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
                        <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => fetch(`${API_URL}/admin/drivers/invitations/${inv._id}`, { method: 'DELETE', headers: { Authorization: `Bearer ${token}` } }).then(loadAllDriverData)}>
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

      {/* DRIVER INCIDENT REPORTS */}
      {methodTab === 'incidents' && (
        <div className="tw card" style={{ padding: 0 }}>
          <table>
            <thead>
              <tr>
                <th>{am ? 'ኮድ / ቀን' : 'Code / Date'}</th>
                <th>{am ? 'ሹፌር እና ጉዞ' : 'Driver & Trip'}</th>
                <th>{am ? 'ምድብ እና ዝርዝር' : 'Category & Details'}</th>
                <th>{am ? 'ሁኔታ' : 'Status'}</th>
              </tr>
            </thead>
            <tbody>
              {incidents.length === 0 ? (
                <tr><td colSpan="4">{am ? 'እስካሁን የሹፌር ክስተት ሪፖርት የለም።' : 'No driver incident reports submitted yet.'}</td></tr>
              ) : (
                incidents.map((inc) => (
                  <tr key={inc._id}>
                    <td>
                      <b>{inc.incidentCode}</b><br />
                      <small className="muted">{inc.incidentDate || new Date(inc.createdAt).toLocaleDateString()}</small>
                    </td>
                    <td>
                      <b>{inc.driverName}</b><br />
                      <small className="muted">{inc.tripNumber} ({inc.busId}) · {inc.routeLabel}</small>
                    </td>
                    <td>
                      <b>{inc.category}</b> <span className={`st ${inc.severity === 'Critical' || inc.severity === 'High' ? 'Cancelled' : 'Pending'}`}>{inc.severity}</span>
                      <div style={{ fontSize: 12.5, marginTop: 4 }}>{inc.description}</div>
                      {inc.location && <small className="muted">📍 {inc.location}</small>}
                      {inc.evidenceUrl && (
                        <div>
                          <a href={resolveImageUrl(inc.evidenceUrl)} target="_blank" rel="noreferrer" style={{ fontSize: 12 }}>
                            📎 {am ? 'ማስረጃ ክፈት' : 'View Evidence'}
                          </a>
                        </div>
                      )}
                    </td>
                    <td>
                      <select
                        className="field"
                        style={{ padding: 6, fontSize: 12 }}
                        value={inc.status}
                        onChange={(e) => updateIncident(inc._id, { status: e.target.value })}
                      >
                        <option value="Reported">Reported</option>
                        <option value="Under Review">Under Review</option>
                        <option value="Resolved">Resolved</option>
                      </select>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* EDIT TRIP ASSIGNMENT MODAL */}
      <Modal open={!!editingAssign} onClose={() => setEditingAssign(null)}>
        {editingAssign && (
          <form onSubmit={saveEditAssignment} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3>{am ? `የጉዞ ምደባ አዘምን — ${editingAssign.tripId}` : `Update Trip Assignment — ${editingAssign.tripId}`}</h3>
            <label style={{ fontSize: 12, fontWeight: 700 }}>{am ? 'ሹፌር' : 'Driver'}</label>
            <select
              className="field"
              value={editingAssign.driverId?._id || editingAssign.driverId || ''}
              onChange={(e) => setEditingAssign({ ...editingAssign, driverId: e.target.value })}
              required
            >
              {drivers.map((d) => (
                <option key={d._id} value={d._id}>{d.name} ({d.email})</option>
              ))}
            </select>
            <input className="field" placeholder={am ? 'መነሻ' : 'Departure Location'} value={editingAssign.departureLocation} onChange={(e) => setEditingAssign({ ...editingAssign, departureLocation: e.target.value })} required />
            <input className="field" placeholder={am ? 'መድረሻ' : 'Destination'} value={editingAssign.destination} onChange={(e) => setEditingAssign({ ...editingAssign, destination: e.target.value })} required />
            <input type="date" className="field" value={editingAssign.travelDate} onChange={(e) => setEditingAssign({ ...editingAssign, travelDate: e.target.value })} required />
            <input className="field" placeholder={am ? 'መነሻ ሰዓት' : 'Departure Time'} value={editingAssign.departureTime} onChange={(e) => setEditingAssign({ ...editingAssign, departureTime: e.target.value })} required />
            <input className="field" placeholder={am ? 'የአውቶቡስ ቁጥር' : 'Bus Number'} value={editingAssign.busNumber} onChange={(e) => setEditingAssign({ ...editingAssign, busNumber: e.target.value })} required />
            <select className="field" value={editingAssign.busType} onChange={(e) => setEditingAssign({ ...editingAssign, busType: e.target.value })}>
              <option value="Standard">Standard</option>
              <option value="VIP">VIP</option>
              <option value="Luxury">Luxury</option>
              <option value="Mini Bus">Mini Bus</option>
            </select>
            <input type="number" min="1" className="field" value={editingAssign.passengerCount} onChange={(e) => setEditingAssign({ ...editingAssign, passengerCount: Number(e.target.value) })} required />
            <textarea className="field" rows="2" placeholder={am ? 'ተጨማሪ መመሪያ' : 'Additional Instructions'} value={editingAssign.instructions || ''} onChange={(e) => setEditingAssign({ ...editingAssign, instructions: e.target.value })} />
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (am ? 'በማስቀመጥ ላይ...' : 'Saving...') : (am ? 'ለውጦችን አስቀምጥ እና ሹፌሩን አሳውቅ' : 'Save & Notify Driver')}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
