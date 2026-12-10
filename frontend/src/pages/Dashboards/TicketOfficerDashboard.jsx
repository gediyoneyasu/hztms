import { useState, useEffect, useCallback, useMemo } from 'react';
import { useNavigate } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL } from '../../utils/constants.js';
import { validateBookingInput } from '../../utils/validators.js';
import ProfileSettingsPanel from '../../components/dashboard/ProfileSettingsPanel.jsx';
import Modal from '../../components/ui/Modal/Modal.jsx';
import './RoleDashboards.css';

export default function TicketOfficerDashboard() {
  const { user, logout } = useAuth();
  const { lang, setLang } = useLanguage();
  const am = lang === 'am';
  const navigate = useNavigate();

  const [tab, setTab] = useState(user?.mustChangePassword ? 'profile' : 'overview');
  const [mobileOpen, setMobileOpen] = useState(false);

  const [stats, setStats] = useState({
    totalTicketsSold: 0,
    walkInPassengers: 0,
    onlineBookings: 0,
    pendingBookings: 0,
    completedTransactions: 0,
    dailyRevenue: 0,
    totalRevenue: 0,
  });
  const [bookings, setBookings] = useState([]);
  const [schedules, setSchedules] = useState([]);
  const [drivers, setDrivers] = useState([]);
  const [passengers, setPassengers] = useState([]);
  const [notifications, setNotifications] = useState([]);

  // Booking Search & Filters
  const [searchQ, setSearchQ] = useState('');
  const [statusFilter, setStatusFilter] = useState('ALL');
  const [passengerQ, setPassengerQ] = useState('');

  // Walk-in / Ticket Booking Form
  const [selectedScheduleId, setSelectedScheduleId] = useState('');
  const [travelDate, setTravelDate] = useState(new Date().toISOString().slice(0, 10));
  const [takenLabels, setTakenLabels] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);
  const [walkForm, setWalkForm] = useState({
    passengerName: '',
    phone: '',
    userEmail: '',
    paymentMethod: 'Cash at Counter',
    paymentReference: '',
  });
  const [issuedTicket, setIssuedTicket] = useState(null);
  const [receiptTicket, setReceiptTicket] = useState(null);

  // Edit Ticket Modal
  const [editingTicket, setEditingTicket] = useState(null);

  // Reports
  const [reportPeriod, setReportPeriod] = useState('daily');
  const [reportData, setReportData] = useState(null);

  // Help & Support
  const [supportForm, setSupportForm] = useState({ subject: '', message: '' });

  const [toast, setToast] = useState('');
  const [err, setErr] = useState('');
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

  const loadAll = useCallback(async () => {
    if (!user?.token) return;
    try {
      const [ovRes, bRes, nRes] = await Promise.all([
        authFetch('/bookings/ticket-officer/overview'),
        authFetch('/bookings'),
        authFetch(`/notifications/user?email=${encodeURIComponent(user.email)}`),
      ]);
      const ov = await ovRes.json();
      if (ovRes.ok) {
        setStats(ov.stats || {});
        const scheds = ov.schedules || [];
        setSchedules(scheds);
        setSelectedScheduleId((prev) => {
          if (prev && scheds.some((s) => s._id === prev)) return prev;
          const openSched = scheds.find((s) => s.status !== 'Full' && s.status !== 'Cancelled') || scheds[0];
          return openSched ? openSched._id : '';
        });
        setDrivers(ov.drivers || []);
        setPassengers(ov.passengers || []);
      }
      const bList = await bRes.json();
      if (bRes.ok) setBookings(Array.isArray(bList) ? bList : []);
      const nData = await nRes.json();
      if (nRes.ok) setNotifications(nData.notifications || []);
    } catch (e) {
      console.error(e);
    }
  }, [authFetch, user]);

  const loadReport = useCallback(async () => {
    if (!user?.token) return;
    try {
      const rRes = await authFetch(`/bookings/reports?period=${reportPeriod}`);
      const rJson = await rRes.json();
      if (rRes.ok) setReportData(rJson);
    } catch (e) {
      console.error(e);
    }
  }, [authFetch, user?.token, reportPeriod]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  useEffect(() => {
    loadReport();
  }, [loadReport]);

  useEffect(() => {
    if (!selectedScheduleId) return;
    fetch(`${API_URL}/bookings/taken-seats/${selectedScheduleId}?date=${encodeURIComponent(travelDate)}`)
      .then((res) => res.json())
      .then((d) => {
        const taken = Array.isArray(d?.takenLabels) ? d.takenLabels : [];
        setTakenLabels(taken);
        setSelectedSeats((prev) => prev.filter((label) => !taken.includes(label)));
      })
      .catch(() => setTakenLabels([]));
  }, [selectedScheduleId, travelDate]);

  const selectedSchedule = useMemo(
    () => schedules.find((s) => s._id === selectedScheduleId) || null,
    [schedules, selectedScheduleId]
  );

  const seatMap = useMemo(() => {
    const total = selectedSchedule?.totalSeats || 40;
    return Array.from({ length: total }, (_, i) => {
      const label = `${Math.ceil((i + 1) / 4)}${['A', 'B', 'C', 'D'][i % 4]}`;
      return { id: i + 1, label, taken: takenLabels.includes(label) };
    });
  }, [selectedSchedule, takenLabels]);

  const availableSeatCount = useMemo(
    () => seatMap.filter((s) => !s.taken).length,
    [seatMap]
  );

  const toggleSeat = (seat) => {
    if (seat.taken) return;
    setSelectedSeats((prev) =>
      prev.includes(seat.label) ? prev.filter((s) => s !== seat.label) : [...prev, seat.label]
    );
  };

  const handleBookWalkIn = async (e) => {
    e.preventDefault();
    setErr('');
    if (!selectedSchedule) {
      setErr(am ? 'እባክዎ መርሃ ግብር ይምረጡ።' : 'Please select a schedule.');
      return;
    }
    if (selectedSchedule.status === 'Full' || selectedSchedule.status === 'Cancelled') {
      setErr(am ? `ይህ መርሃ ግብር ${selectedSchedule.status} ነው።` : `This schedule is currently ${selectedSchedule.status}.`);
      return;
    }
    if (selectedSeats.length === 0) {
      setErr(am ? 'እባክዎ ቢያንስ አንድ መቀመጫ ይምረጡ።' : 'Please select at least one available seat.');
      return;
    }
    const errors = validateBookingInput({
      passengerName: walkForm.passengerName,
      phone: walkForm.phone,
      travelDate,
      scheduleId: selectedScheduleId,
      seats: selectedSeats.length,
    });
    const firstErr = Object.values(errors)[0];
    if (firstErr) {
      setErr(firstErr);
      return;
    }
    setSaving(true);
    try {
      const res = await authFetch('/bookings', {
        method: 'POST',
        body: JSON.stringify({
          scheduleId: selectedScheduleId,
          passengerName: walkForm.passengerName.trim(),
          phone: walkForm.phone.trim(),
          userEmail: walkForm.userEmail.trim() || 'walkin@hztms.et',
          seats: selectedSeats.length,
          seatLabels: selectedSeats,
          travelDate,
          paymentMethod: walkForm.paymentMethod,
          paymentReference: walkForm.paymentReference,
          paymentStatus: 'Paid',
          bookingType: 'Walk-in',
          servedBy: user.name,
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || (am ? 'ቲኬት መቁረጥ አልተሳካም' : 'Booking failed'));
      setIssuedTicket(data);
      setTakenLabels((prev) => [...new Set([...prev, ...selectedSeats])]);
      setSelectedSeats([]);
      setWalkForm({ passengerName: '', phone: '', userEmail: '', paymentMethod: 'Cash at Counter', paymentReference: '' });
      showToast(am ? `ቲኬት ${data.ticketCode} ተቆርጧል እና ተረጋግጧል!` : `Ticket ${data.ticketCode} issued & confirmed!`);
      loadAll();
      loadReport();
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const updateTicket = async (id, payload) => {
    setErr('');
    try {
      const res = await authFetch(`/bookings/${id}`, {
        method: 'PUT',
        body: JSON.stringify(payload),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || (am ? 'ቲኬት ማዘመን አልተሳካም' : 'Failed to update ticket'));
      showToast(am ? 'ቲኬቱ ተዘምኗል።' : 'Ticket updated.');
      loadAll();
      loadReport();
      return true;
    } catch (error) {
      setErr(error.message);
      return false;
    }
  };

  const saveEditModal = async (e) => {
    e.preventDefault();
    if (!editingTicket) return;
    setSaving(true);
    const ok = await updateTicket(editingTicket._id, {
      status: editingTicket.status,
      paymentStatus: editingTicket.paymentStatus,
      paymentMethod: editingTicket.paymentMethod,
      paymentReference: editingTicket.paymentReference,
      travelDate: editingTicket.travelDate,
      note: editingTicket.note,
    });
    setSaving(false);
    if (ok) setEditingTicket(null);
  };

  const verifyChapaTicket = async (booking) => {
    const ref = booking.paymentReference || booking.chapaReference;
    if (!ref) return;
    setErr('');
    try {
      const res = await authFetch(`/bookings/chapa/verify/${encodeURIComponent(ref)}`);
      const data = await res.json().catch(() => ({}));
      if (!res.ok) throw new Error(data.message || (am ? 'የቻፓ ማረጋገጫ አልተሳካም' : 'Chapa verification failed'));
      showToast(data.message || (am ? 'የቻፓ ክፍያ ሁኔታ ተዘምኗል።' : 'Chapa payment status verified.'));
      loadAll();
      loadReport();
    } catch (error) {
      setErr(error.message);
    }
  };

  const sendSupport = async (e) => {
    e.preventDefault();
    setSaving(true);
    setErr('');
    try {
      const res = await authFetch('/messages', {
        method: 'POST',
        body: JSON.stringify({
          name: `${user.name} (Ticket Officer)`,
          email: user.email,
          phone: user.phone || '',
          subject: supportForm.subject,
          message: supportForm.message,
        }),
      });
      if (!res.ok) throw new Error(am ? 'የድጋፍ መልእክት መላክ አልተሳካም' : 'Failed to send support request');
      setSupportForm({ subject: '', message: '' });
      showToast(am ? 'የድጋፍ ጥያቄ ለአስተዳዳሪው ተልኳል!' : 'Support request sent to Admin!');
    } catch (error) {
      setErr(error.message);
    } finally {
      setSaving(false);
    }
  };

  const exportSalesCsv = () => {
    const list = reportData?.bookings || bookings;
    const rows = [
      ['Ticket Code', 'Passenger', 'Phone', 'Route', 'Type', 'Seats', 'Payment', 'Pay Status', 'Amount (ETB)', 'Status', 'Date'],
      ...list.map((b) => [
        b.ticketCode,
        b.passengerName,
        b.phone,
        b.scheduleId ? `${b.scheduleId.from} -> ${b.scheduleId.to}` : '',
        b.bookingType,
        b.seatLabels?.join(' ') || b.seats,
        b.paymentMethod,
        b.paymentStatus,
        b.totalPrice,
        b.status,
        b.travelDate || new Date(b.createdAt).toLocaleDateString(),
      ]),
    ];
    const csv = rows.map((r) => r.map((c) => `"${String(c || '').replace(/"/g, '""')}"`).join(',')).join('\n');
    const blob = new Blob([csv], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `ticket-sales-${reportPeriod}-${new Date().toISOString().slice(0, 10)}.csv`;
    a.click();
  };

  const filteredBookings = bookings.filter((b) => {
    const matchesStatus = statusFilter === 'ALL' || b.status === statusFilter;
    const q = searchQ.trim().toLowerCase();
    const matchesQ = !q || [b.ticketCode, b.passengerName, b.phone, b.userEmail, b._id, b.scheduleId?.to, b.scheduleId?.to_am]
      .filter(Boolean).some((v) => String(v).toLowerCase().includes(q));
    return matchesStatus && matchesQ;
  });

  const filteredPassengers = passengers.filter((p) => {
    const q = passengerQ.trim().toLowerCase();
    if (!q) return true;
    return [p.name, p.phone, p.email, ...(p.tickets || [])]
      .filter(Boolean)
      .some((v) => String(v).toLowerCase().includes(q));
  });

  const handleTabClick = (nextTab) => {
    if (user?.mustChangePassword && nextTab !== 'profile') {
      setErr(
        am
          ? 'የደህንነት መመሪያ፡ ዳሽቦርዱን ከመጠቀምዎ በፊት የመጀመሪያውን የይለፍ ቃልዎን መቀየር አለብዎት።'
          : 'Security requirement: You must change your initial password before using the dashboard.'
      );
      setTab('profile');
      return;
    }
    setErr('');
    setTab(nextTab);
    setMobileOpen(false);
  };

  const routeName = (sched) => {
    if (!sched) return 'N/A';
    const f = am && sched.from_am ? sched.from_am : (sched.from || 'Hossana');
    const t = am && sched.to_am ? sched.to_am : sched.to;
    return `${f} → ${t}`;
  };

  return (
    <div className="role-shell">
      <div className="role-mobile-bar no-print">
        <b>🎫 {am ? 'የቲኬት ኦፊሰር ቢሮ' : 'Ticket Officer Desk'}</b>
        <button type="button" className="admin-menu-toggle" onClick={() => setMobileOpen((v) => !v)}>
          {mobileOpen ? '✕' : '☰'}
        </button>
      </div>

      <aside className={`role-sidebar no-print ${mobileOpen ? 'open' : ''}`}>
        <div className="role-side-head" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
          <div>
            <b>🎫 {am ? 'የቲኬት ቢሮ' : 'Ticket Office'}</b>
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
        <button type="button" className={tab === 'overview' ? 'active' : ''} onClick={() => handleTabClick('overview')}>📊 {am ? 'አጠቃላይ እይታ' : 'Overview'}</button>
        <button type="button" className={tab === 'walkin' ? 'active' : ''} onClick={() => handleTabClick('walkin')}>🚶 {am ? 'በአካል ቦታ ማስያዝ እና ቲኬት መስጠት' : 'Walk-in & Issue Ticket'}</button>
        <button type="button" className={tab === 'tickets' ? 'active' : ''} onClick={() => handleTabClick('tickets')}>🎫 {am ? 'ቲኬቶችን ፈልግ እና አስተዳድር' : 'Manage & Search Tickets'}</button>
        <button type="button" className={tab === 'payments' ? 'active' : ''} onClick={() => handleTabClick('payments')}>💳 {am ? 'ክፍያዎች እና ደረሰኞች' : 'Payments & Receipts'}</button>
        <button type="button" className={tab === 'schedules' ? 'active' : ''} onClick={() => handleTabClick('schedules')}>🚌 {am ? 'ጉዞዎች፣ አውቶቡሶች እና ሹፌሮች' : 'Trips, Buses & Drivers'}</button>
        <button type="button" className={tab === 'passengers' ? 'active' : ''} onClick={() => handleTabClick('passengers')}>👥 {am ? 'ተሳፋሪዎች' : 'Passengers'}</button>
        <button type="button" className={tab === 'notifications' ? 'active' : ''} onClick={() => handleTabClick('notifications')}>🔔 {am ? 'ማሳወቂያዎች' : 'Notifications'}</button>
        <button type="button" className={tab === 'reports' ? 'active' : ''} onClick={() => handleTabClick('reports')}>📑 {am ? 'የሽያጭ ሪፖርቶች' : 'Sales Reports'}</button>
        <button type="button" className={tab === 'support' ? 'active' : ''} onClick={() => handleTabClick('support')}>🛟 {am ? 'እርዳታ እና ድጋፍ' : 'Help & Support'}</button>
        <button type="button" className={tab === 'profile' ? 'active' : ''} onClick={() => handleTabClick('profile')}>👤 {am ? 'መገለጫ እና የይለፍ ቃል' : 'Profile & Password'}</button>
        <button type="button" className="role-logout" onClick={() => { logout(); navigate('/'); }}>🚪 {am ? 'ውጣ' : 'Logout'}</button>
      </aside>

      <main className="role-main">
        <div className="role-header no-print">
          <h1>{am ? 'የቲኬት ኦፊሰር ዳሽቦርድ' : 'Ticket Officer Dashboard'}</h1>
          <span className="chip">{am ? 'የዕለቱ ገቢ:' : 'Daily Revenue:'} ETB {stats.dailyRevenue || 0}</span>
        </div>

        {user?.mustChangePassword && (
          <div className="booking-error no-print" style={{ background: '#fffbeb', borderColor: '#fde68a', color: '#92400e' }}>
            ⚠️ {am
              ? 'የመጀመሪያ መግቢያ የደህንነት መመሪያ፡ ሁሉንም የቲኬት ኦፊሰር መሳሪያዎች ለመክፈት እባክዎ በመገለጫ አስተዳደር ውስጥ የመነሻ የይለፍ ቃልዎን ይቀይሩ።'
              : 'First-login security policy: Please change your initial password in Profile Management to unlock all Ticket Officer tools.'}
          </div>
        )}
        {toast && <div className="role-success no-print">✅ {toast}</div>}
        {err && <div className="booking-error no-print">{err}</div>}

        {/* OVERVIEW */}
        {tab === 'overview' && (
          <>
            <div className="role-kpi-grid">
              <div className="card role-kpi"><span>🎫</span><div><b>{stats.totalTicketsSold}</b><small>{am ? 'የተሸጡ ቲኬቶች' : 'Tickets Sold'}</small></div></div>
              <div className="card role-kpi"><span>🚶</span><div><b>{stats.walkInPassengers}</b><small>{am ? 'በአካል የመጡ ተሳፋሪዎች' : 'Walk-in Passengers'}</small></div></div>
              <div className="card role-kpi"><span>🌐</span><div><b>{stats.onlineBookings}</b><small>{am ? 'የኦንላይን ቦታ ማስያዣዎች' : 'Online Bookings'}</small></div></div>
              <div className="card role-kpi"><span>⏳</span><div><b>{stats.pendingBookings}</b><small>{am ? 'በመጠባበቅ ላይ ያሉ' : 'Pending Bookings'}</small></div></div>
              <div className="card role-kpi"><span>✅</span><div><b>{stats.completedTransactions}</b><small>{am ? 'የተጠናቀቁ' : 'Completed'}</small></div></div>
              <div className="card role-kpi"><span>💰</span><div><b>ETB {stats.dailyRevenue}</b><small>{am ? 'የዕለቱ ገቢ' : 'Daily Revenue'}</small></div></div>
            </div>
            <div className="card role-card">
              <h3>{am ? 'ፈጣን የቆጣሪ ተግባራት' : 'Quick Counter Actions'}</h3>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button type="button" className="btn btn-primary" onClick={() => handleTabClick('walkin')}>{am ? '+ በአካል የመጣ ተሳፋሪ አስይዝ' : '+ Book Walk-in Passenger'}</button>
                <button type="button" className="btn btn-outline" onClick={() => handleTabClick('tickets')}>{am ? 'ቲኬቶችን ፈልግ / አስተዳድር' : 'Search / Manage Tickets'}</button>
                <button type="button" className="btn btn-outline" onClick={() => handleTabClick('reports')}>{am ? 'የሽያጭ ሪፖርት አውጣ' : 'Generate Sales Report'}</button>
              </div>
            </div>
          </>
        )}

        {/* WALK-IN PASSENGER BOOKING & TICKET ISSUING */}
        {tab === 'walkin' && (
          <div className="role-two-col">
            <form className="card role-card no-print" onSubmit={handleBookWalkIn}>
              <h3>🚶 {am ? 'በአካል ቦታ ማስያዝ እና መቀመጫ መምረጥ' : 'Walk-in Booking & Seat Selection'}</h3>
              <div className="role-form-stack">
                <select className="field" value={selectedScheduleId} onChange={(e) => { setSelectedScheduleId(e.target.value); setSelectedSeats([]); }}>
                  {schedules.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.busId} | {routeName(s)} ({s.departure}) — ETB {s.price} [{s.status}]
                    </option>
                  ))}
                </select>
                <input type="date" className="field" min={new Date().toISOString().slice(0, 10)} value={travelDate} onChange={(e) => setTravelDate(e.target.value)} required />
                <input className="field" placeholder={am ? 'የተሳፋሪው ሙሉ ስም (ፊደላት ብቻ) *' : 'Passenger Full Name (letters only) *'} value={walkForm.passengerName} onChange={(e) => setWalkForm({ ...walkForm, passengerName: e.target.value })} required />
                <input className="field" placeholder={am ? 'ስልክ ቁጥር (ቁጥሮች ብቻ) *' : 'Phone Number (numeric) *'} value={walkForm.phone} onChange={(e) => setWalkForm({ ...walkForm, phone: e.target.value })} required />
                <input className="field" type="email" placeholder={am ? 'የተሳፋሪው ኢሜይል (አማራጭ)' : 'Passenger Email (optional)'} value={walkForm.userEmail} onChange={(e) => setWalkForm({ ...walkForm, userEmail: e.target.value })} />
                <select className="field" value={walkForm.paymentMethod} onChange={(e) => setWalkForm({ ...walkForm, paymentMethod: e.target.value })}>
                  <option value="Cash at Counter">{am ? 'በቆጣሪ ጥሬ ገንዘብ' : 'Cash at Counter'}</option>
                  <option value="Telebirr">{am ? 'ቴሌብር (Telebirr)' : 'Telebirr'}</option>
                  <option value="Chapa">{am ? 'ቻፓ (Chapa)' : 'Chapa'}</option>
                </select>
                <input className="field" placeholder={am ? 'የክፍያ ማጣቀሻ (አማራጭ)' : 'Payment Reference (optional)'} value={walkForm.paymentReference} onChange={(e) => setWalkForm({ ...walkForm, paymentReference: e.target.value })} />

                <div>
                  <small className="muted">
                    {am
                      ? `ክፍት: ${availableSeatCount} | የተያዘ: ${takenLabels.length} | የተመረጠ: ${selectedSeats.join(', ') || 'ምንም'}`
                      : `Available: ${availableSeatCount} | Taken: ${takenLabels.length} | Selected: ${selectedSeats.join(', ') || 'None'}`}
                  </small>
                  <div className="role-seat-grid">
                    {seatMap.map((s) => (
                      <button
                        key={s.id}
                        type="button"
                        disabled={s.taken}
                        onClick={() => toggleSeat(s)}
                        className={`seat ${s.taken ? 'taken' : ''} ${selectedSeats.includes(s.label) ? 'picked' : ''}`}
                      >
                        {s.label}
                      </button>
                    ))}
                  </div>
                </div>

                <div style={{ fontWeight: 700, fontSize: 16 }}>
                  {am ? 'ጠቅላላ ክፍያ:' : 'Total Due:'} ETB {selectedSchedule ? Number(selectedSchedule.price) * selectedSeats.length : 0}
                </div>
                <button type="submit" className="btn btn-primary" disabled={saving}>
                  {saving ? (am ? 'በመቁረጥ ላይ...' : 'Issuing...') : (am ? 'ክፍያ አረጋግጥ እና ቲኬት ስጥ' : 'Confirm Payment & Issue Ticket')}
                </button>
              </div>
            </form>

            <div className="card role-card">
              <h3>🎫 {am ? 'የሚታተም የተሰጠ ቲኬት' : 'Issued Printable Ticket'}</h3>
              {issuedTicket ? (
                <div>
                  <div style={{ border: '2px dashed var(--border)', borderRadius: 12, padding: 18, marginBottom: 14 }}>
                    <div
                      style={{
                        padding: '8px 12px',
                        borderRadius: 8,
                        textAlign: 'center',
                        fontWeight: 900,
                        fontSize: 16,
                        letterSpacing: '0.08em',
                        marginBottom: 10,
                        background: issuedTicket.paymentStatus === 'Paid' ? '#16a34a' : '#dc2626',
                        color: '#ffffff',
                      }}
                    >
                      {issuedTicket.paymentStatus === 'Paid' ? '✅ PAID' : '⚠️ UNPAID'}
                    </div>
                    <div style={{ fontWeight: 800, fontSize: 18, marginBottom: 8 }}>HZTMS OFFICIAL TICKET — {issuedTicket.ticketCode}</div>
                    <p><b>{am ? 'የተፈጠረበት ቀን እና ሰዓት:' : 'Generated Date & Time:'}</b> {new Date(issuedTicket.createdAt || Date.now()).toLocaleString()}</p>
                    <p><b>{am ? 'ተሳፋሪ:' : 'Passenger:'}</b> {issuedTicket.passengerName} ({issuedTicket.phone})</p>
                    <p><b>{am ? 'መስመር:' : 'Route:'}</b> {routeName(issuedTicket.scheduleId)}</p>
                    <p><b>{am ? 'አውቶቡስ:' : 'Bus:'}</b> {issuedTicket.scheduleId?.busId} · {issuedTicket.scheduleId?.departure}</p>
                    <p><b>{am ? 'የጉዞ ቀን:' : 'Travel Date:'}</b> {issuedTicket.travelDate}</p>
                    <p><b>{am ? 'መቀመጫዎች:' : 'Seats:'}</b> {issuedTicket.seatLabels?.join(', ') || issuedTicket.seats}</p>
                    <p><b>{am ? 'ክፍያ:' : 'Payment:'}</b> {issuedTicket.paymentMethod} ({issuedTicket.paymentStatus}) — <b>ETB {issuedTicket.totalPrice}</b></p>
                    <p><b>{am ? 'የሰጠው:' : 'Issued By:'}</b> {issuedTicket.servedBy || user?.name}</p>
                    <div style={{ marginTop: 12 }}>
                      <QRCodeSVG value={`HZTMS|${issuedTicket.ticketCode}|${issuedTicket.passengerName}`} size={130} />
                    </div>
                  </div>
                  <button type="button" className="btn btn-primary no-print" onClick={() => window.print()}>🖨️ {am ? 'ቲኬት አትም' : 'Print Ticket'}</button>
                </div>
              ) : (
                <p className="muted">{am ? 'የኤሌክትሮኒክ ወይም የሚታተም ቲኬት ለማውጣት የቦታ ማስያዣ ቅጹን ይሙሉ።' : 'Complete the booking form to generate an electronic/printable ticket.'}</p>
              )}
            </div>
          </div>
        )}

        {/* MANAGE & SEARCH TICKETS */}
        {tab === 'tickets' && (
          <div className="card role-card">
            <div className="role-toolbar">
              <h3 style={{ margin: 0 }}>🎫 {am ? 'የተሳፋሪ ቲኬቶችን ፈልግ እና አስተዳድር' : 'Search & Manage Passenger Tickets'}</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                <input
                  className="field"
                  style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid var(--border)', width: 230 }}
                  placeholder={am ? 'ስም፣ የቲኬት ኮድ፣ ስልክ ፈልግ...' : 'Search name, ticket code, phone...'}
                  value={searchQ}
                  onChange={(e) => setSearchQ(e.target.value)}
                />
                <select className="field" style={{ padding: '8px 10px', borderRadius: 10, border: '1px solid var(--border)' }} value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                  <option value="ALL">{am ? 'ሁሉም ሁኔታዎች' : 'All Statuses'}</option>
                  <option value="Pending">{am ? 'በመጠባበቅ ላይ' : 'Pending'}</option>
                  <option value="Confirmed">{am ? 'የተረጋገጠ' : 'Confirmed'}</option>
                  <option value="Cancelled">{am ? 'የተሰረዘ' : 'Cancelled'}</option>
                </select>
              </div>
            </div>

            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>{am ? 'ቲኬት' : 'Ticket'}</th>
                    <th>{am ? 'ተሳፋሪ' : 'Passenger'}</th>
                    <th>{am ? 'መስመር እና ቀን' : 'Route & Date'}</th>
                    <th>{am ? 'መቀመጫ / ዓይነት' : 'Seats / Type'}</th>
                    <th>{am ? 'ሁኔታ' : 'Status'}</th>
                    <th>{am ? 'ተግባር' : 'Action'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredBookings.map((b) => (
                    <tr key={b._id}>
                      <td><b>{b.ticketCode || b.paymentReference || 'Pending Pay'}</b></td>
                      <td>{b.passengerName}<br /><small className="muted">{b.phone} · {b.userEmail}</small></td>
                      <td>{routeName(b.scheduleId)}<br /><small className="muted">{b.travelDate}</small></td>
                      <td>{b.seatLabels?.join(', ') || b.seats} ({b.bookingType})</td>
                      <td><span className={`st ${b.status}`}>{b.status}</span></td>
                      <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                        {b.paymentMethod === 'Chapa' && b.paymentStatus !== 'Paid' && b.paymentReference && (
                          <button type="button" className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => verifyChapaTicket(b)}>
                            🔄 {am ? 'ቻፓ አረጋግጥ' : 'Verify Chapa'}
                          </button>
                        )}
                        {b.status !== 'Confirmed' && !(b.paymentMethod === 'Chapa' && b.paymentStatus !== 'Paid') && (
                          <button type="button" className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => updateTicket(b._id, { status: 'Confirmed' })}>{am ? 'አጽድቅ' : 'Confirm'}</button>
                        )}
                        <button
                          type="button"
                          className="btn btn-outline"
                          style={{ padding: '5px 10px', fontSize: 12 }}
                          onClick={() => setEditingTicket({
                            _id: b._id,
                            ticketCode: b.ticketCode,
                            passengerName: b.passengerName,
                            status: b.status || 'Pending',
                            paymentStatus: b.paymentStatus || 'Pending',
                            paymentMethod: b.paymentMethod || 'Chapa',
                            paymentReference: b.paymentReference || '',
                            travelDate: b.travelDate || new Date().toISOString().slice(0, 10),
                            note: '',
                          })}
                        >
                          {am ? 'አርትዕ' : 'Edit'}
                        </button>
                        {b.status !== 'Cancelled' && (
                          <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => updateTicket(b._id, { status: 'Cancelled' })}>{am ? 'ሰርዝ' : 'Cancel'}</button>
                        )}
                        {b.ticketCode && (
                          <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => { setIssuedTicket(b); setTab('walkin'); }}>{am ? 'አትም' : 'Print'}</button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PAYMENT MANAGEMENT */}
        {tab === 'payments' && (
          <div className="role-two-col">
            <div className="card role-card" style={{ gridColumn: receiptTicket ? undefined : '1 / -1' }}>
              <h3>💳 {am ? 'የክፍያ ማረጋገጫ እና ደረሰኞች' : 'Payment Verification & Receipts'}</h3>
              <div className="tw">
                <table>
                  <thead>
                    <tr>
                      <th>{am ? 'ቲኬት' : 'Ticket'}</th>
                      <th>{am ? 'ተሳፋሪ' : 'Passenger'}</th>
                      <th>{am ? 'መጠን' : 'Amount'}</th>
                      <th>{am ? 'ዘዴ' : 'Method'}</th>
                      <th>{am ? 'የክፍያ ሁኔታ' : 'Payment Status'}</th>
                      <th>{am ? 'ተግባር' : 'Action'}</th>
                    </tr>
                  </thead>
                  <tbody>
                    {bookings.map((b) => (
                      <tr key={b._id}>
                        <td><b>{b.ticketCode || b.paymentReference || 'Pending Pay'}</b></td>
                        <td>{b.passengerName}</td>
                        <td><b>ETB {b.totalPrice || 0}</b></td>
                        <td>{b.paymentMethod}</td>
                        <td>
                          {b.paymentMethod === 'Chapa' && b.paymentStatus !== 'Paid' ? (
                            <span className={`st ${b.paymentStatus === 'Failed' || b.paymentStatus === 'Cancelled' ? 'Cancelled' : 'Pending'}`}>
                              {b.paymentStatus || 'Pending'} ({b.chapaStatus || 'PENDING'})
                            </span>
                          ) : (
                            <select className="field" style={{ padding: 6, fontSize: 12 }} value={b.paymentStatus || 'Pending'} onChange={(e) => updateTicket(b._id, { paymentStatus: e.target.value })}>
                              <option value="Pending">{am ? 'በመጠባበቅ ላይ' : 'Pending'}</option>
                              <option value="Paid">{am ? 'ተከፍሏል' : 'Paid'}</option>
                              <option value="Refunded">{am ? 'ተመላሽ ተደርጓል' : 'Refunded'}</option>
                            </select>
                          )}
                        </td>
                        <td style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
                          {b.paymentMethod === 'Chapa' && b.paymentStatus !== 'Paid' && b.paymentReference && (
                            <button type="button" className="btn btn-primary" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => verifyChapaTicket(b)}>
                              🔄 {am ? 'ቻፓ አረጋግጥ' : 'Verify Chapa'}
                            </button>
                          )}
                          <button type="button" className="btn btn-outline" style={{ padding: '5px 10px', fontSize: 12 }} onClick={() => setReceiptTicket(b)}>
                            {am ? 'ደረሰኝ' : 'Receipt'}
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>

            {receiptTicket && (
              <div className="card role-card">
                <h3>🧾 {am ? 'የክፍያ ደረሰኝ' : 'Payment Receipt'}</h3>
                <div style={{ border: '1px solid var(--border)', borderRadius: 12, padding: 18, marginBottom: 14 }}>
                  <p><b>{am ? 'ደረሰኝ ለ:' : 'Receipt For:'}</b> {receiptTicket.ticketCode || receiptTicket.paymentReference || receiptTicket._id}</p>
                  <p><b>{am ? 'ተሳፋሪ:' : 'Passenger:'}</b> {receiptTicket.passengerName} ({receiptTicket.phone})</p>
                  <p><b>{am ? 'ዘዴ:' : 'Method:'}</b> {receiptTicket.paymentMethod}</p>
                  <p><b>{am ? 'ሁኔታ:' : 'Status:'}</b> {receiptTicket.paymentStatus || 'Pending'}</p>
                  <p><b>{am ? 'መጠን:' : 'Amount:'}</b> ETB {receiptTicket.totalPrice || 0}</p>
                  <p><b>{am ? 'ቀን:' : 'Date:'}</b> {new Date(receiptTicket.createdAt).toLocaleString()}</p>
                </div>
                <button type="button" className="btn btn-primary no-print" onClick={() => window.print()}>🖨️ {am ? 'ደረሰኝ አትም' : 'Print Receipt'}</button>
              </div>
            )}
          </div>
        )}

        {/* TRIPS, BUSES & ASSIGNED DRIVERS (READ-ONLY DRIVER INFO) */}
        {tab === 'schedules' && (
          <div className="card role-card">
            <h3>🚌 {am ? 'መርሃ ግብሮች፣ የአውቶቡስ ዝርዝሮች እና የተመደቡ ሹፌሮች' : 'Scheduled Trips, Bus Details & Assigned Driver Information'}</h3>
            <div className="tw" style={{ marginBottom: 24 }}>
              <table>
                <thead>
                  <tr>
                    <th>{am ? 'የአውቶቡስ መለያ / ዓይነት' : 'Bus ID / Type'}</th>
                    <th>{am ? 'መስመር' : 'Route'}</th>
                    <th>{am ? 'መነሻ – መድረሻ' : 'Departure – Arrival'}</th>
                    <th>{am ? 'ታሪፍ' : 'Fare'}</th>
                    <th>{am ? 'የተመደበ ሹፌር' : 'Assigned Driver'}</th>
                    <th>{am ? 'ሁኔታ' : 'Status'}</th>
                  </tr>
                </thead>
                <tbody>
                  {schedules.map((s) => (
                    <tr key={s._id}>
                      <td><b>{s.busId}</b> ({s.busType})</td>
                      <td>{routeName(s)}</td>
                      <td>{s.departure} – {s.arrival}</td>
                      <td>ETB {s.price}</td>
                      <td>
                        {s.assignedDriverId ? (
                          <><b>{s.assignedDriverId.name}</b><br /><small className="muted">📞 {s.assignedDriverId.phone} · {am ? 'ፈቃድ:' : 'Lic:'} {s.assignedDriverId.licenseNumber}</small></>
                        ) : s.assignedDriverName ? (
                          <><b>{s.assignedDriverName}</b><br /><small className="muted">{s.assignedDriverPhone}</small></>
                        ) : <span className="muted">{am ? 'ያልተመደበ' : 'Unassigned'}</span>}
                      </td>
                      <td><span className={`st ${s.status}`}>{s.status}</span></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            <h3>{am ? 'ንቁ ሹፌሮች ማውጫ (ለእይታ ብቻ)' : 'Active Drivers Directory (View Only)'}</h3>
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>{am ? 'ስም' : 'Name'}</th>
                    <th>{am ? 'ስልክ' : 'Phone'}</th>
                    <th>{am ? 'ፈቃድ' : 'License'}</th>
                    <th>{am ? 'የተመደበ አውቶቡስ' : 'Assigned Bus'}</th>
                    <th>{am ? 'የተመደበ መስመር' : 'Assigned Route'}</th>
                  </tr>
                </thead>
                <tbody>
                  {drivers.map((d) => (
                    <tr key={d._id}>
                      <td><b>{d.name}</b></td>
                      <td>{d.phone}</td>
                      <td>{d.licenseNumber}</td>
                      <td>{d.assignedBusId || '—'}</td>
                      <td>{d.assignedRoute || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* PASSENGER MANAGEMENT */}
        {tab === 'passengers' && (
          <div className="card role-card">
            <div className="role-toolbar">
              <h3 style={{ margin: 0 }}>👥 {am ? 'የተሳፋሪዎች ማውጫ እና የጉዞ ታሪክ' : 'Passenger Directory & Booking History'}</h3>
              <input
                className="field"
                style={{ padding: '8px 12px', borderRadius: 10, border: '1px solid var(--border)', width: 230 }}
                placeholder={am ? 'ተሳፋሪ፣ ስልክ፣ ቲኬት ፈልግ...' : 'Search passenger, phone, ticket...'}
                value={passengerQ}
                onChange={(e) => setPassengerQ(e.target.value)}
              />
            </div>
            <div className="tw">
              <table>
                <thead>
                  <tr>
                    <th>{am ? 'ስም' : 'Name'}</th>
                    <th>{am ? 'ስልክ' : 'Phone'}</th>
                    <th>{am ? 'ኢሜይል' : 'Email'}</th>
                    <th>{am ? 'ቦታ ማስያዣዎች' : 'Bookings'}</th>
                    <th>{am ? 'ጠቅላላ ወጪ' : 'Total Spent'}</th>
                    <th>{am ? 'የቲኬት ኮዶች' : 'Ticket Codes'}</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredPassengers.map((p, idx) => (
                    <tr key={idx}>
                      <td><b>{p.name}</b></td>
                      <td>{p.phone}</td>
                      <td>{p.email}</td>
                      <td>{p.bookingsCount}</td>
                      <td>ETB {p.totalSpent}</td>
                      <td><small>{p.tickets.join(', ')}</small></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}

        {/* NOTIFICATIONS */}
        {tab === 'notifications' && (
          <div className="card role-card">
            <h3>🔔 {am ? 'የመርሃ ግብር እና የጣቢያ ማሳወቂያዎች' : 'Schedule & Station Notifications'}</h3>
            {notifications.length === 0 ? <p className="muted">{am ? 'ምንም ማሳወቂያ የለም።' : 'No notifications.'}</p> : notifications.map((n) => (
              <div key={n._id} style={{ padding: '12px 0', borderBottom: '1px solid var(--border)' }}>
                <b>{(am && n.title_am) ? n.title_am : n.title_en}</b>
                <p className="muted" style={{ fontSize: 13 }}>{(am && n.message_am) ? n.message_am : n.message_en}</p>
                <small className="muted">{new Date(n.createdAt).toLocaleString()}</small>
              </div>
            ))}
          </div>
        )}

        {/* REPORTS */}
        {tab === 'reports' && (
          <div className="card role-card">
            <div className="role-toolbar no-print">
              <h3 style={{ margin: 0 }}>📑 {am ? 'የቲኬት ሽያጭ እና የገቢ ሪፖርት' : 'Ticket Sales & Revenue Report'}</h3>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                {['daily', 'weekly', 'monthly'].map((p) => (
                  <button key={p} type="button" className={`btn ${reportPeriod === p ? 'btn-primary' : 'btn-outline'}`} onClick={() => setReportPeriod(p)}>
                    {p === 'daily' ? (am ? 'ዕለታዊ' : 'DAILY') : p === 'weekly' ? (am ? 'ሳምንታዊ' : 'WEEKLY') : (am ? 'ወርሃዊ' : 'MONTHLY')}
                  </button>
                ))}
                <button type="button" className="btn btn-outline" onClick={exportSalesCsv}>⬇ {am ? 'CSV አውርድ' : 'Export CSV'}</button>
                <button type="button" className="btn btn-primary" onClick={() => window.print()}>🖨️ {am ? 'አትም' : 'Print'}</button>
              </div>
            </div>
            {reportData && (
              <div className="role-kpi-grid">
                <div className="card role-kpi"><span>🎫</span><div><b>{reportData.totalBookings}</b><small>{am ? 'ጠቅላላ ቦታ ማስያዣዎች' : 'Total Bookings'}</small></div></div>
                <div className="card role-kpi"><span>✅</span><div><b>{reportData.confirmedCount}</b><small>{am ? 'የተረጋገጡ' : 'Confirmed'}</small></div></div>
                <div className="card role-kpi"><span>🚶</span><div><b>{reportData.walkInCount}</b><small>{am ? 'በአካል' : 'Walk-in'}</small></div></div>
                <div className="card role-kpi"><span>🌐</span><div><b>{reportData.onlineCount}</b><small>{am ? 'ኦንላይን' : 'Online'}</small></div></div>
                <div className="card role-kpi"><span>💰</span><div><b>ETB {reportData.revenue}</b><small>{am ? 'ገቢ' : 'Revenue'}</small></div></div>
              </div>
            )}
          </div>
        )}

        {/* HELP & SUPPORT */}
        {tab === 'support' && (
          <form className="card role-card" style={{ maxWidth: 600 }} onSubmit={sendSupport}>
            <h3>🛟 {am ? 'ለእርዳታ እና ድጋፍ አስተዳዳሪን ያነጋግሩ' : 'Contact Admin for Help & Support'}</h3>
            <div className="role-form-stack">
              <input className="field" placeholder={am ? 'ርዕስ' : 'Subject'} value={supportForm.subject} onChange={(e) => setSupportForm({ ...supportForm, subject: e.target.value })} required />
              <textarea className="field" rows="4" placeholder={am ? 'ችግሩን ይግለጹ...' : 'Describe the issue...'} value={supportForm.message} onChange={(e) => setSupportForm({ ...supportForm, message: e.target.value })} required />
              <button type="submit" className="btn btn-primary" disabled={saving}>{am ? 'ለአስተዳዳሪ ላክ' : 'Send to Admin'}</button>
            </div>
          </form>
        )}

        {/* PROFILE MANAGEMENT */}
        {tab === 'profile' && <ProfileSettingsPanel />}
      </main>

      {/* Edit / Manage Ticket Modal */}
      <Modal open={!!editingTicket} onClose={() => setEditingTicket(null)}>
        {editingTicket && (
          <form onSubmit={saveEditModal} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
            <h3>{am ? `ቲኬት አርትዕ — ${editingTicket.ticketCode}` : `Edit Ticket — ${editingTicket.ticketCode}`}</h3>
            <p className="muted" style={{ fontSize: 13 }}>{editingTicket.passengerName}</p>
            <label style={{ fontSize: 12, fontWeight: 700 }}>{am ? 'የጉዞ ቀን' : 'Travel Date'}</label>
            <input type="date" className="field" value={editingTicket.travelDate} onChange={(e) => setEditingTicket({ ...editingTicket, travelDate: e.target.value })} required />
            <label style={{ fontSize: 12, fontWeight: 700 }}>{am ? 'የቲኬት ሁኔታ' : 'Booking Status'}</label>
            <select className="field" value={editingTicket.status} onChange={(e) => setEditingTicket({ ...editingTicket, status: e.target.value })}>
              <option value="Pending">{am ? 'በመጠባበቅ ላይ' : 'Pending'}</option>
              <option value="Confirmed">{am ? 'የተረጋገጠ' : 'Confirmed'}</option>
              <option value="Cancelled">{am ? 'የተሰረዘ' : 'Cancelled'}</option>
            </select>
            <label style={{ fontSize: 12, fontWeight: 700 }}>{am ? 'የክፍያ ሁኔታ' : 'Payment Status'}</label>
            <select className="field" value={editingTicket.paymentStatus} onChange={(e) => setEditingTicket({ ...editingTicket, paymentStatus: e.target.value })}>
              <option value="Pending">{am ? 'በመጠባበቅ ላይ' : 'Pending'}</option>
              <option value="Paid">{am ? 'ተከፍሏል' : 'Paid'}</option>
              <option value="Refunded">{am ? 'ተመላሽ ተደርጓል' : 'Refunded'}</option>
            </select>
            <label style={{ fontSize: 12, fontWeight: 700 }}>{am ? 'የክፍያ ዘዴ' : 'Payment Method'}</label>
            <select className="field" value={editingTicket.paymentMethod} onChange={(e) => setEditingTicket({ ...editingTicket, paymentMethod: e.target.value })}>
              <option value="Cash at Counter">{am ? 'በቆጣሪ ጥሬ ገንዘብ' : 'Cash at Counter'}</option>
              <option value="Telebirr">Telebirr</option>
              <option value="Chapa">Chapa</option>
            </select>
            <input className="field" placeholder={am ? 'የክፍያ ማጣቀሻ (አማራጭ)' : 'Payment Reference (optional)'} value={editingTicket.paymentReference} onChange={(e) => setEditingTicket({ ...editingTicket, paymentReference: e.target.value })} />
            <input className="field" placeholder={am ? 'የኦዲት ማስታወሻ (አማራጭ)' : 'Audit note (optional)'} value={editingTicket.note} onChange={(e) => setEditingTicket({ ...editingTicket, note: e.target.value })} />
            <button type="submit" className="btn btn-primary" disabled={saving}>
              {saving ? (am ? 'በማስቀመጥ ላይ...' : 'Saving...') : (am ? 'ለውጦችን አስቀምጥ' : 'Save Ticket Changes')}
            </button>
          </form>
        )}
      </Modal>
    </div>
  );
}
