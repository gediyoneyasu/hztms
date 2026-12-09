import { useState, useEffect, useMemo } from 'react';
import { QRCodeSVG } from 'qrcode.react';
import { useAuth } from '../../context/AuthContext.jsx';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { API_URL, LOGO_URL } from '../../utils/constants.js';
import { validateBookingInput, isValidLettersName } from '../../utils/validators.js';
import './WalkIn.css';

export default function WalkIn() {
  const { user } = useAuth();
  const { t, lang } = useLanguage();

  const [schedules, setSchedules] = useState([]);
  const [selectedScheduleId, setSelectedScheduleId] = useState('');
  const [travelDate, setTravelDate] = useState(new Date().toISOString().slice(0, 10));
  const [takenLabels, setTakenLabels] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);

  const [passengerName, setPassengerName] = useState('');
  const [phone, setPhone] = useState('');
  const [passengerEmail, setPassengerEmail] = useState('');
  const [servedBy, setServedBy] = useState(user?.name || 'Counter Officer');
  const [paymentMethod, setPaymentMethod] = useState('Cash at Counter');

  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [issuedTicket, setIssuedTicket] = useState(null);

  // Ticket reprint lookup
  const [lookupCode, setLookupCode] = useState('');
  const [lookupError, setLookupError] = useState('');

  useEffect(() => {
    fetch(`${API_URL}/schedules`)
      .then((res) => res.json())
      .then((data) => {
        const list = Array.isArray(data) ? data.filter((s) => s.status !== 'Cancelled' && s.status !== 'Full') : [];
        setSchedules(list);
        if (list.length > 0) setSelectedScheduleId(list[0]._id);
      })
      .catch(console.error);
  }, []);

  const selectedSchedule = useMemo(
    () => schedules.find((s) => s._id === selectedScheduleId) || null,
    [schedules, selectedScheduleId]
  );

  useEffect(() => {
    if (!selectedScheduleId) return;
    setSelectedSeats([]);
    fetch(`${API_URL}/bookings/taken-seats/${selectedScheduleId}?date=${encodeURIComponent(travelDate)}`)
      .then((res) => res.json())
      .then((data) => setTakenLabels(Array.isArray(data?.takenLabels) ? data.takenLabels : []))
      .catch(() => setTakenLabels([]));
  }, [selectedScheduleId, travelDate]);

  const seats = useMemo(() => {
    const total = selectedSchedule?.totalSeats || 40;
    return Array.from({ length: total }, (_, i) => {
      const label = `${Math.ceil((i + 1) / 4)}${['A', 'B', 'C', 'D'][i % 4]}`;
      return { id: i + 1, label, taken: takenLabels.includes(label) };
    });
  }, [selectedSchedule, takenLabels]);

  const toggleSeat = (seat) => {
    if (seat.taken) return;
    setSelectedSeats((prev) =>
      prev.includes(seat.label) ? prev.filter((l) => l !== seat.label) : [...prev, seat.label]
    );
  };

  const totalPrice = selectedSchedule ? Number(selectedSchedule.price) * selectedSeats.length : 0;

  const issueTicket = async (e) => {
    e.preventDefault();
    setError('');
    if (!user || !user.token) {
      setError('Authentication required. Please sign in as a Ticket Officer or Admin.');
      return;
    }
    const errors = validateBookingInput({
      passengerName,
      phone,
      travelDate,
      scheduleId: selectedSchedule?._id,
      seats: selectedSeats.length,
    });
    if (!isValidLettersName(servedBy)) {
      errors.servedBy = 'Ticket Officer name must contain letters only.';
    }
    const firstErr = Object.values(errors)[0];
    if (firstErr) {
      setError(firstErr);
      return;
    }

    setSubmitting(true);
    try {
      const res = await fetch(`${API_URL}/bookings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({
          scheduleId: selectedSchedule._id,
          passengerName: passengerName.trim(),
          phone: phone.trim(),
          userEmail: passengerEmail.trim() || 'walkin@hztms.et',
          seats: selectedSeats.length,
          seatLabels: selectedSeats,
          travelDate,
          paymentMethod,
          bookingType: 'Walk-in',
          servedBy: servedBy.trim(),
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Failed to issue walk-in ticket');
      setIssuedTicket(data);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleLookup = async (e) => {
    e.preventDefault();
    setLookupError('');
    try {
      const res = await fetch(`${API_URL}/bookings/verify/${encodeURIComponent(lookupCode.trim().toUpperCase())}`);
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Ticket not found');
      setIssuedTicket(data);
    } catch (err) {
      setLookupError(err.message);
    }
  };

  const resetForm = () => {
    setIssuedTicket(null);
    setSelectedSeats([]);
    setPassengerName('');
    setPhone('');
    setPassengerEmail('');
    setError('');
  };

  return (
    <>
      <div className="banner no-print">
        <div className="wrap">
          <h1>🚶 {t('walkTitle')}</h1>
          <p>{t('walkSub')}</p>
        </div>
      </div>

      <section className="s wrap walkin-page">
        {/* Reprint / Verify Lookup Bar */}
        <div className="card walkin-lookup no-print">
          <div>
            <h3>🔎 {t('walkLookupTitle')}</h3>
            <p className="muted" style={{ fontSize: '13px' }}>
              {lang === 'am'
                ? 'ያለፈውን የቲኬት ኮድ በማስገባት የማረጋገጫ ወረቀት እንደገና ያትሙ።'
                : 'Enter an existing ticket code (e.g. HZ-XXXXXX) to verify or reprint confirmation paper.'}
            </p>
          </div>
          <form onSubmit={handleLookup} className="lookup-form">
            <input
              className="field"
              placeholder="HZ-XXXXXX"
              value={lookupCode}
              onChange={(e) => setLookupCode(e.target.value.toUpperCase())}
              required
            />
            <button className="btn btn-outline" type="submit">{t('walkLookupBtn')}</button>
          </form>
          {lookupError && <div className="booking-error" style={{ width: '100%', marginTop: 8 }}>{lookupError}</div>}
        </div>

        {issuedTicket ? (
          <div className="card ticket-paper-wrap">
            <div className="ticket-paper" id="printable-ticket">
              <div className="paper-header">
                <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                  <img src={LOGO_URL} alt="HZTMS Logo" className="paper-logo-img" />
                  <div>
                    <div className="paper-brand">HZTMS — HOSSANA BUS TERMINAL</div>
                    <small>
                      {lang === 'am'
                        ? 'ይፋዊ የጉዞ ማረጋገጫ ቲኬት ወረቀት'
                        : 'OFFICIAL WALK-IN CONFIRMATION TICKET PAPER'}
                    </small>
                  </div>
                </div>
                <div className="paper-stamp">
                  <span>{issuedTicket.status?.toUpperCase()}</span>
                  <small>{issuedTicket.bookingType || 'Walk-in'}</small>
                </div>
              </div>

              <div className="paper-grid">
                <div className="paper-details">
                  <div className="paper-code">
                    <small>{lang === 'am' ? 'የቲኬት ኮድ' : 'Ticket Code'}</small>
                    <b>{issuedTicket.ticketCode}</b>
                  </div>
                  <div className="paper-row">
                    <span>{lang === 'am' ? 'ተሳፋሪ' : 'Passenger'}</span>
                    <b>{issuedTicket.passengerName}</b>
                  </div>
                  <div className="paper-row">
                    <span>{lang === 'am' ? 'ስልክ' : 'Phone'}</span>
                    <b>{issuedTicket.phone}</b>
                  </div>
                  <div className="paper-row">
                    <span>{lang === 'am' ? 'መስመር' : 'Route'}</span>
                    <b>
                      {issuedTicket.scheduleId?.from || 'Hossana'} → {issuedTicket.scheduleId?.to || '-'}
                    </b>
                  </div>
                  <div className="paper-row">
                    <span>{lang === 'am' ? 'አውቶቡስ' : 'Bus ID'}</span>
                    <b>{issuedTicket.scheduleId?.busId || '-'} ({issuedTicket.scheduleId?.departure || '-'})</b>
                  </div>
                  <div className="paper-row">
                    <span>{lang === 'am' ? 'የጉዞ ቀን' : 'Travel Date'}</span>
                    <b>{issuedTicket.travelDate || new Date(issuedTicket.createdAt).toLocaleDateString()}</b>
                  </div>
                  <div className="paper-row">
                    <span>{lang === 'am' ? 'መቀመጫ(ዎች)' : 'Seat(s)'}</span>
                    <b>
                      {issuedTicket.seatLabels?.length
                        ? issuedTicket.seatLabels.join(', ')
                        : `${issuedTicket.seats} seat(s)`}
                    </b>
                  </div>
                  <div className="paper-row">
                    <span>{lang === 'am' ? 'የክፍያ መንገድ' : 'Payment Method'}</span>
                    <b>{issuedTicket.paymentMethod || 'Cash at Counter'}</b>
                  </div>
                  <div className="paper-row">
                    <span>{lang === 'am' ? 'የቲኬት ሰራተኛ' : 'Issued By'}</span>
                    <b>{issuedTicket.servedBy || 'Station Ticket Officer'}</b>
                  </div>
                  <div className="paper-row total">
                    <span>{lang === 'am' ? 'ጠቅላላ ክፍያ' : 'Total Paid'}</span>
                    <b>ETB {issuedTicket.totalPrice || (issuedTicket.scheduleId?.price || 0) * issuedTicket.seats}</b>
                  </div>
                </div>

                <div className="paper-qr">
                  <QRCodeSVG
                    value={`HZTMS|${issuedTicket.ticketCode}|${issuedTicket.passengerName}|${issuedTicket.scheduleId?.to || ''}`}
                    size={165}
                    level="M"
                  />
                  <small>{lang === 'am' ? 'በመግቢያ በር ላይ ያሳዩ' : 'Present at Boarding Gate'}</small>
                  <div className="sig-line">
                    <span>{lang === 'am' ? 'የሰራተኛ ፊርማ / ማህተም' : 'Counter Stamp & Signature'}</span>
                  </div>
                </div>
              </div>
            </div>

            <div className="paper-actions no-print">
              <button type="button" className="btn btn-primary" onClick={() => window.print()}>
                🖨️ {t('walkPrintBtn')}
              </button>
              <button type="button" className="btn btn-outline" onClick={resetForm}>
                + {t('walkNewBtn')}
              </button>
            </div>
          </div>
        ) : (
          <form className="walkin-grid" onSubmit={issueTicket}>
            <div className="card walkin-panel">
              <h3>{t('walkSelectRoute')}</h3>
              <div className="input-group">
                <label>{lang === 'am' ? 'መርሃ ግብር' : 'Schedule'}</label>
                <select
                  className="field"
                  value={selectedScheduleId}
                  onChange={(e) => setSelectedScheduleId(e.target.value)}
                  required
                >
                  {schedules.map((s) => (
                    <option key={s._id} value={s._id}>
                      {s.busId} | {lang === 'am' && s.from_am ? s.from_am : s.from} → {lang === 'am' && s.to_am ? s.to_am : s.to} ({s.departure}) — ETB {s.price}
                    </option>
                  ))}
                </select>
              </div>

              <div className="input-group" style={{ marginTop: 14 }}>
                <label>{t('date')}</label>
                <input
                  type="date"
                  className="field"
                  value={travelDate}
                  onChange={(e) => setTravelDate(e.target.value)}
                  required
                />
              </div>

              <h3 style={{ marginTop: 24 }}>{t('walkSelectSeats')}</h3>
              <p className="muted" style={{ fontSize: 13, marginBottom: 10 }}>
                {lang === 'am'
                  ? `የተመረጡ መቀመጫዎች፡ ${selectedSeats.length > 0 ? selectedSeats.join(', ') : 'ምንም'}`
                  : `Selected: ${selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None'}`}
              </p>

              <div className="walkin-seat-grid">
                {seats.map((s) => (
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

            <div className="card walkin-panel">
              <h3>{t('walkPassengerInfo')}</h3>
              {error && <div className="booking-error">{error}</div>}

              <div className="walkin-fields">
                <div className="input-group">
                  <label>{lang === 'am' ? 'የተሳፋሪ ሙሉ ስም' : 'Passenger Full Name'}</label>
                  <input
                    className="field"
                    value={passengerName}
                    onChange={(e) => setPassengerName(e.target.value)}
                    required
                  />
                </div>
                <div className="input-group">
                  <label>{lang === 'am' ? 'ስልክ ቁጥር' : 'Phone Number'}</label>
                  <input
                    className="field"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    required
                  />
                </div>
                <div className="input-group">
                  <label>{lang === 'am' ? 'የተሳፋሪ ኢሜይል (አማራጭ)' : 'Passenger Email (Optional)'}</label>
                  <input
                    type="email"
                    className="field"
                    value={passengerEmail}
                    onChange={(e) => setPassengerEmail(e.target.value)}
                    placeholder="passenger@example.com"
                  />
                </div>
                <div className="input-group">
                  <label>{t('walkOfficer')}</label>
                  <input
                    className="field"
                    value={servedBy}
                    onChange={(e) => setServedBy(e.target.value)}
                    required
                  />
                </div>
                <div className="input-group">
                  <label>{lang === 'am' ? 'የክፍያ አይነት' : 'Payment Method'}</label>
                  <select
                    className="field"
                    value={paymentMethod}
                    onChange={(e) => setPaymentMethod(e.target.value)}
                  >
                    <option value="Cash at Counter">{lang === 'am' ? 'በቆጣሪ ጥሬ ገንዘብ' : 'Cash at Counter'}</option>
                    <option value="Telebirr">Telebirr</option>
                    <option value="Chapa">Chapa</option>
                  </select>
                </div>
              </div>

              <div className="walkin-summary">
                <div>
                  <span>{lang === 'am' ? 'መቀመጫዎች' : 'Seats'}</span>
                  <b>{selectedSeats.length}</b>
                </div>
                <div>
                  <span>{lang === 'am' ? 'ጠቅላላ ክፍያ' : 'Total Fare'}</span>
                  <b className="price">ETB {totalPrice}</b>
                </div>
              </div>

              <button
                type="submit"
                className="btn btn-primary"
                style={{ width: '100%', padding: '14px', fontSize: '15px', marginTop: 14 }}
                disabled={submitting}
              >
                {submitting ? (lang === 'am' ? 'በማዘጋጀት ላይ...' : 'Generating Ticket...') : `🎫 ${t('walkIssueBtn')}`}
              </button>
            </div>
          </form>
        )}
      </section>
    </>
  );
}
