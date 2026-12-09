import { useState, useEffect, useMemo } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { API_URL } from '../../utils/constants.js';
import { validateBookingInput, isValidTravelDate } from '../../utils/validators.js';
import './Booking.css';

export default function Booking() {
  const { t, lang } = useLanguage();
  const { user } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const STEPS = lang === 'am'
    ? ['ፍለጋ', 'አውቶቡሶች', 'መቀመጫዎች', 'ዝርዝር', 'ክፍያ', 'ቲኬት']
    : ['Search', 'Buses', 'Seats', 'Details', 'Payment', 'Ticket'];

  const [step, setStep] = useState(0);
  const [error, setError] = useState('');
  const [allSchedules, setAllSchedules] = useState([]);
  const [routesMap, setRoutesMap] = useState({});
  const [loadingSchedules, setLoadingSchedules] = useState(true);

  const paramFrom = searchParams.get('from') || '';
  const paramTo = searchParams.get('to') || '';
  const paramDate = searchParams.get('date') || new Date().toISOString().slice(0, 10);
  const paramScheduleId = searchParams.get('scheduleId') || '';
  const paramQ = searchParams.get('q') || '';

  const [search, setSearch] = useState({
    from: paramFrom,
    to: paramTo,
    date: paramDate,
    passengers: 1,
    q: paramQ,
  });

  const [available, setAvailable] = useState([]);
  const [bus, setBus] = useState(null);
  const [takenLabels, setTakenLabels] = useState([]);
  const [selectedSeats, setSelectedSeats] = useState([]);

  const [passenger, setPassenger] = useState({
    name: user?.name || '',
    phone: '',
  });
  const [payment, setPayment] = useState('Telebirr');

  const [booking, setBooking] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  // Load schedules & routes from Admin
  useEffect(() => {
    setLoadingSchedules(true);
    Promise.all([
      fetch(`${API_URL}/schedules`).then((res) => res.json()),
      fetch(`${API_URL}/routes`).then((res) => res.json()).catch(() => []),
    ])
      .then(([schedData, routeData]) => {
        const list = Array.isArray(schedData) ? schedData : [];
        setAllSchedules(list);

        const rMap = {};
        if (Array.isArray(routeData)) {
          routeData.forEach((r) => {
            const key = `${(r.from || 'Hossana').toLowerCase()}->${(r.to || '').toLowerCase()}`;
            rMap[key] = r;
          });
        }
        setRoutesMap(rMap);

        // Smart deep-link handling
        if (paramScheduleId) {
          const foundBus = list.find((s) => s._id === paramScheduleId);
          if (foundBus) {
            setBus(foundBus);
            setSearch((prev) => ({
              ...prev,
              from: foundBus.from || 'Hossana',
              to: foundBus.to,
            }));
            setStep(2);
            return;
          }
        }

        if (paramQ) {
          const term = paramQ.trim().toLowerCase();
          const matches = list.filter(
            (s) =>
              s.status !== 'Cancelled' &&
              [s.busId, s.from, s.from_am, s.to, s.to_am, s.busType, s.departure]
                .filter(Boolean)
                .some((v) => v.toLowerCase().includes(term))
          );
          setAvailable(matches);
          setStep(1);
          return;
        }

        if (paramFrom || paramTo) {
          const f = paramFrom.trim().toLowerCase();
          const dest = paramTo.trim().toLowerCase();
          const matches = list.filter((s) => {
            if (s.status === 'Cancelled') return false;
            const sFrom = (s.from || 'Hossana').trim().toLowerCase();
            const sFromAm = (s.from_am || '').trim().toLowerCase();
            const sTo = (s.to || '').trim().toLowerCase();
            const sToAm = (s.to_am || '').trim().toLowerCase();
            const fromOk = !f || sFrom.includes(f) || sFromAm.includes(f);
            const toOk = !dest || sTo.includes(dest) || sToAm.includes(dest);
            return fromOk && toOk;
          });
          setAvailable(matches);
          setStep(1);
          return;
        }

        if (list.length > 0) {
          setSearch((prev) => ({
            ...prev,
            from: list[0].from || 'Hossana',
            to: list[0].to,
          }));
        }
      })
      .catch((err) => console.error('Failed to load schedules', err))
      .finally(() => setLoadingSchedules(false));
  }, [paramFrom, paramTo, paramQ, paramScheduleId]);

  // Fetch taken seats whenever bus or travel date changes
  useEffect(() => {
    if (!bus?._id) return;
    fetch(`${API_URL}/bookings/taken-seats/${bus._id}?date=${encodeURIComponent(search.date)}`)
      .then((res) => res.json())
      .then((data) => setTakenLabels(Array.isArray(data?.takenLabels) ? data.takenLabels : []))
      .catch(() => setTakenLabels([]));
  }, [bus, search.date]);

  const fromCities = useMemo(
    () => [...new Set(allSchedules.map((s) => s.from || 'Hossana'))],
    [allSchedules]
  );

  const toCities = useMemo(
    () => [
      ...new Set(
        allSchedules
          .filter((s) => !search.from || (s.from || 'Hossana') === search.from)
          .map((s) => s.to)
      ),
    ],
    [allSchedules, search.from]
  );

  useEffect(() => {
    if (step === 0 && toCities.length > 0 && !toCities.includes(search.to)) {
      setSearch((prev) => ({ ...prev, to: toCities[0] }));
    }
  }, [toCities, search.to, step]);

  const totalPrice = useMemo(
    () => (bus ? Number(bus.price) * selectedSeats.length : 0),
    [bus, selectedSeats]
  );

  const seats = useMemo(() => {
    if (!bus) return [];
    const total = bus.totalSeats || 40;
    return Array.from({ length: total }, (_, i) => {
      const label = `${Math.ceil((i + 1) / 4)}${['A', 'B', 'C', 'D'][i % 4]}`;
      return {
        id: i + 1,
        label,
        taken: takenLabels.includes(label),
      };
    });
  }, [bus, takenLabels]);

  const searchBuses = (e) => {
    e.preventDefault();
    setError('');
    if (!isValidTravelDate(search.date)) {
      setError(lang === 'am' ? 'እባክዎ ትክክለኛ የዛሬ ወይም የወደፊት ቀን ይምረጡ።' : 'Please select a valid today or future travel date.');
      return;
    }
    const f = (search.from || '').trim().toLowerCase();
    const dest = (search.to || '').trim().toLowerCase();

    const matches = allSchedules.filter((s) => {
      if (s.status === 'Cancelled') return false;
      const sFrom = (s.from || 'Hossana').trim().toLowerCase();
      const sTo = (s.to || '').trim().toLowerCase();
      return (!f || sFrom === f) && (!dest || sTo === dest);
    });

    setAvailable(matches);
    setStep(1);
  };

  const chooseBus = (b) => {
    if (b.status === 'Full') return;
    if (!user || !user.token) {
      navigate(`/auth?redirect=${encodeURIComponent(`/booking?scheduleId=${b._id}`)}`);
      return;
    }
    setBus(b);
    setSelectedSeats([]);
    setStep(2);
  };

  const toggleSeat = (seat) => {
    if (seat.taken) return;
    setSelectedSeats((prev) => {
      if (prev.includes(seat.id)) return prev.filter((id) => id !== seat.id);
      if (prev.length >= Number(search.passengers)) return prev;
      return [...prev, seat.id];
    });
  };

  const submitPassenger = (e) => {
    e.preventDefault();
    if (!user || !user.token) {
      setError(lang === 'am' ? 'ቦታ ለማስያዝ መጀመሪያ ይግቡ።' : 'Please sign in before making a booking.');
      return;
    }
    if (selectedSeats.length !== Number(search.passengers)) {
      setError(
        lang === 'am'
          ? `እባክዎ በትክክል ${search.passengers} መቀመጫ(ዎች) ይምረጡ።`
          : `Please select exactly ${search.passengers} seat(s).`
      );
      return;
    }
    const valErrors = validateBookingInput({
      passengerName: passenger.name,
      phone: passenger.phone,
      travelDate: search.date,
      scheduleId: bus?._id,
      seats: selectedSeats.length,
    });
    const firstErr = Object.values(valErrors)[0];
    if (firstErr) {
      setError(firstErr);
      return;
    }
    setError('');
    setStep(4);
  };

  const payAndConfirm = async () => {
    if (!user || !user.token) {
      navigate(`/auth?redirect=${encodeURIComponent('/booking')}`);
      return;
    }
    setSubmitting(true);
    setError('');
    try {
      const chosenLabels = selectedSeats
        .map((id) => seats.find((s) => s.id === id)?.label)
        .filter(Boolean);

      const res = await fetch(`${API_URL}/bookings`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${user.token}`,
        },
        body: JSON.stringify({
          scheduleId: bus._id,
          userEmail: user.email,
          passengerName: passenger.name.trim(),
          phone: passenger.phone.trim(),
          seats: Number(search.passengers),
          seatLabels: chosenLabels,
          paymentMethod: payment,
          travelDate: search.date,
          bookingType: 'Online',
        }),
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.message || 'Booking failed');
      setBooking({
        ...data,
        bus,
        seats: chosenLabels,
        travelDate: search.date,
        from: bus.from || search.from || 'Hossana',
        to: bus.to || search.to,
        payment,
      });
      setStep(5);
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const reset = () => {
    setStep(0);
    setBus(null);
    setAvailable([]);
    setSelectedSeats([]);
    setPassenger({ name: user?.name || '', phone: '' });
    setPayment('Telebirr');
    setBooking(null);
    setError('');
  };

  const otherAvailableSchedules = useMemo(
    () => allSchedules.filter((s) => s.status !== 'Cancelled' && s.status !== 'Full').slice(0, 6),
    [allSchedules]
  );

  return (
    <>
      <div className="banner">
        <div className="wrap">
          <h1>{lang === 'am' ? 'የአውቶቡስ ትኬት ያስይዙ' : 'Book Your Bus Ticket'}</h1>
          <p>
            {lang === 'am'
              ? 'ፈልግ፣ መቀመጫ ምረጥ፣ ክፈል እና ኢ-ቲኬትህን በቅጽበት አግኝ።'
              : 'Search live trips, pick your exact seat, complete payment, and receive your QR e-ticket.'}
          </p>
        </div>
      </div>

      <div className="wrap s">
        {!user && (
          <div className="card" style={{ padding: '16px 20px', marginBottom: 20, background: '#fffbeb', borderColor: '#fde68a', display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
            <div>
              <b>{lang === 'am' ? 'ቦታ ለማስያዝ መግባት ያስፈልጋል' : 'Sign In Required Before Booking'}</b>
              <p className="muted" style={{ fontSize: 13 }}>
                {lang === 'am' ? 'ቲኬት ለማስያዝ እባክዎ ይመዝገቡ ወይም ይግቡ።' : 'Authenticated users only. Sign up or sign in to reserve seats.'}
              </p>
            </div>
            <Link to="/auth?redirect=%2Fbooking" className="btn btn-primary">{t('login')}</Link>
          </div>
        )}
        <ol className="steps">
          {STEPS.map((label, i) => (
            <li key={label} className={i === step ? 'on' : i < step ? 'done' : ''}>
              <span>{i + 1}</span>
              <small>{label}</small>
            </li>
          ))}
        </ol>

        {error && <div className="booking-error">{error}</div>}

        {step === 0 && (
          <form className="card booking-form" onSubmit={searchBuses}>
            <h2>{t('search')}</h2>
            <div className="grid-2">
              <div className="field-wrap">
                <label className="field-label">1. {t('from')}</label>
                <select
                  className="field"
                  value={search.from}
                  onChange={(e) => setSearch({ ...search, from: e.target.value })}
                >
                  {fromCities.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="field-wrap">
                <label className="field-label">2. {t('to')}</label>
                <select
                  className="field"
                  value={search.to}
                  onChange={(e) => setSearch({ ...search, to: e.target.value })}
                >
                  {toCities.map((c) => (
                    <option key={c} value={c}>{c}</option>
                  ))}
                </select>
              </div>
              <div className="field-wrap">
                <label className="field-label">3. {t('date')}</label>
                <input
                  className="field"
                  type="date"
                  value={search.date}
                  onChange={(e) => setSearch({ ...search, date: e.target.value })}
                  required
                />
              </div>
              <div className="field-wrap">
                <label className="field-label">4. {lang === 'am' ? 'ተሳፋሪዎች' : 'Passengers'}</label>
                <select
                  className="field"
                  value={search.passengers}
                  onChange={(e) => setSearch({ ...search, passengers: Number(e.target.value) })}
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>{n}</option>
                  ))}
                </select>
              </div>
            </div>
            <button className="btn btn-primary booking-submit" type="submit" disabled={loadingSchedules}>
              {loadingSchedules ? (lang === 'am' ? 'በመጫን ላይ...' : 'Loading Trips...') : `🔍 ${t('finderSearchBtn')}`}
            </button>
          </form>
        )}

        {step === 1 && (
          <div>
            {/* Welcoming Results Hero Bar */}
            <div className="card results-welcome-bar">
              <div>
                <div className="eyebrow">
                  {lang === 'am' ? 'የጉዞ ውጤቶች' : 'LIVE TRIP RESULTS'}
                </div>
                <h2>
                  {paramQ
                    ? (lang === 'am' ? `"${paramQ}" ፍለጋ ውጤቶች` : `Results for "${paramQ}"`)
                    : `${search.from || 'Hossana'} → ${search.to || (lang === 'am' ? 'ሁሉም መድረሻዎች' : 'All Destinations')}`}
                </h2>
                <p className="muted">
                  📅 {search.date} · 👥 {search.passengers} {lang === 'am' ? 'ተሳፋሪ(ዎች)' : 'Passenger(s)'} · 🚌 {available.length} {lang === 'am' ? 'መርሃ ግብር ተገኝቷል' : 'trip(s) found'}
                </p>
              </div>
              <div className="results-controls">
                <label style={{ fontSize: 12, fontWeight: 700, color: 'var(--mfg)' }}>
                  {lang === 'am' ? 'ተሳፋሪዎች' : 'Passengers'}
                  <select
                    className="field"
                    style={{ marginLeft: 8, padding: '6px 10px' }}
                    value={search.passengers}
                    onChange={(e) => setSearch({ ...search, passengers: Number(e.target.value) })}
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>{n}</option>
                    ))}
                  </select>
                </label>
                <button type="button" className="btn btn-outline" onClick={() => setStep(0)}>
                  ✎ {lang === 'am' ? 'ፍለጋ ቀይር' : 'Modify Search'}
                </button>
              </div>
            </div>

            {available.length === 0 ? (
              <div className="card empty-results-card">
                <h3>{lang === 'am' ? 'ለዚህ ፍለጋ ቀጥታ ጉዞ አልተገኘም' : 'No exact trip matched your filter'}</h3>
                <p className="muted">
                  {lang === 'am'
                    ? 'ከታች ካሉት የሚገኙ መርሃ ግብሮች ይምረጡ ወይም ፍለጋዎን ይቀይሩ።'
                    : 'Choose from our currently available departures below or modify your search.'}
                </p>
                {otherAvailableSchedules.length > 0 && (
                  <div className="bus-list" style={{ marginTop: 20, textAlign: 'left' }}>
                    {otherAvailableSchedules.map((b) => (
                      <BusResultCard key={b._id} bus={b} routesMap={routesMap} lang={lang} onSelect={chooseBus} t={t} />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="bus-list">
                {available.map((b) => (
                  <BusResultCard key={b._id} bus={b} routesMap={routesMap} lang={lang} onSelect={chooseBus} t={t} />
                ))}
              </div>
            )}
          </div>
        )}

        {step === 2 && bus && (
          <div>
            <div className="card results-welcome-bar" style={{ marginBottom: 18 }}>
              <div>
                <div className="eyebrow">{lang === 'am' ? 'የመቀመጫ ምርጫ' : 'SELECT YOUR SEATS'}</div>
                <h2>
                  {lang === 'am' && bus.from_am ? bus.from_am : (bus.from || 'Hossana')} →{' '}
                  {lang === 'am' && bus.to_am ? bus.to_am : bus.to}
                </h2>
                <p className="muted">
                  🚌 {bus.busId} · 🕒 {bus.departure} – {bus.arrival} · 💰 ETB {bus.price} / {lang === 'am' ? 'መቀመጫ' : 'seat'}
                </p>
              </div>
              <div>
                <span className="chip">
                  {lang === 'am'
                    ? `${selectedSeats.length} / ${search.passengers} ተመርጧል`
                    : `${selectedSeats.length} / ${search.passengers} selected`}
                </span>
              </div>
            </div>

            <div className="seat-layout">
              <div className="driver">🚌 {lang === 'am' ? 'ሹፌር' : 'Driver'}</div>
              <div className="seat-grid">
                {seats.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    className={`seat ${s.taken ? 'taken' : ''} ${selectedSeats.includes(s.id) ? 'picked' : ''}`}
                    onClick={() => toggleSeat(s)}
                    disabled={s.taken}
                  >
                    {s.label}
                  </button>
                ))}
              </div>
            </div>
            <div className="legend">
              <span><i className="seat" /> {lang === 'am' ? 'ክፍት' : 'Available'}</span>
              <span><i className="seat picked" /> {lang === 'am' ? 'የተመረጠ' : 'Selected'}</span>
              <span><i className="seat taken" /> {lang === 'am' ? 'የተያዘ' : 'Taken'}</span>
            </div>
            <div className="step-actions">
              <button type="button" className="btn btn-outline" onClick={() => setStep(1)}>
                ← {lang === 'am' ? 'ወደ አውቶቡሶች' : 'Back to Buses'}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => setStep(3)}
                disabled={selectedSeats.length !== Number(search.passengers)}
              >
                {lang === 'am' ? 'ቀጥል →' : 'Continue →'}
              </button>
            </div>
          </div>
        )}

        {step === 3 && (
          <form className="card booking-form" onSubmit={submitPassenger}>
            <h2>{lang === 'am' ? 'የተሳፋሪ መረጃ' : 'Passenger Details'}</h2>
            <div className="field-wrap">
              <label className="field-label">{lang === 'am' ? 'ሙሉ ስም' : 'Full name'}</label>
              <input
                className="field"
                required
                value={passenger.name}
                onChange={(e) => setPassenger({ ...passenger, name: e.target.value })}
              />
            </div>
            <div className="field-wrap">
              <label className="field-label">{lang === 'am' ? 'ስልክ ቁጥር' : 'Phone number'}</label>
              <input
                className="field"
                required
                value={passenger.phone}
                onChange={(e) => setPassenger({ ...passenger, phone: e.target.value })}
              />
            </div>
            <div className="booking-summary">
              <div className="row"><span>{t('routeLabel')}</span><b>{bus.from || 'Hossana'} → {bus.to}</b></div>
              <div className="row"><span>{t('date')}</span><b>{search.date}</b></div>
              <div className="row"><span>{t('colBus')}</span><b>{bus.busId} ({bus.departure} – {bus.arrival})</b></div>
              <div className="row"><span>{lang === 'am' ? 'መቀመጫዎች' : 'Seats'}</span><b>{selectedSeats.map((id) => seats.find((s) => s.id === id)?.label).join(', ')}</b></div>
              <div className="row total"><span>{lang === 'am' ? 'ጠቅላላ' : 'Total'}</span><b>ETB {totalPrice}</b></div>
            </div>
            <div className="step-actions">
              <button type="button" className="btn btn-outline" onClick={() => setStep(2)}>
                ← {lang === 'am' ? 'ተመለስ' : 'Back to Seats'}
              </button>
              <button type="submit" className="btn btn-primary">
                {lang === 'am' ? 'ወደ ክፍያ ቀጥል →' : 'Continue to Payment →'}
              </button>
            </div>
          </form>
        )}

        {step === 4 && (
          <div className="card booking-form">
            <h2>{lang === 'am' ? 'የክፍያ ሂደት' : 'Payment Process'}</h2>
            <p className="muted">
              {lang === 'am' ? 'የሚከፈል ገንዘብ፡' : 'Amount due:'} <b>ETB {totalPrice}</b>
            </p>
            <div className="pay-options">
              {['Telebirr', 'Chapa', 'Cash on Board'].map((p) => (
                <label key={p} className={`pay-option ${payment === p ? 'on' : ''}`}>
                  <input type="radio" name="pay" value={p} checked={payment === p} onChange={() => setPayment(p)} />
                  <span>{p}</span>
                </label>
              ))}
            </div>
            <div className="step-actions">
              <button type="button" className="btn btn-outline" onClick={() => setStep(3)}>← {lang === 'am' ? 'ተመለስ' : 'Back'}</button>
              <button type="button" className="btn btn-primary" onClick={payAndConfirm} disabled={submitting}>
                {submitting ? (lang === 'am' ? 'በመላክ ላይ…' : 'Processing…') : (lang === 'am' ? 'ክፈል እና አረጋግጥ' : 'Pay & Submit Booking')}
              </button>
            </div>
          </div>
        )}

        {step === 5 && booking && (
          <div className="card booking-form ticket-wrap">
            <div className="confirm-badge">
              ✅ {lang === 'am' ? 'ቦታ ማስያዝዎ ተልኳል! (የአስተዳዳሪ ማረጋገጫ በማሳወቂያዎ ላይ ይታያል)' : 'Booking Submitted! Admin approval will appear in Notifications.'}
            </div>
            <h2>{lang === 'am' ? 'የእርስዎ ኢ-ቲኬት' : 'Your E-Ticket'}</h2>
            <div className="eticket">
              <div className="eticket-left">
                <div className="eticket-ref">Ref: <b>{booking.ticketCode}</b></div>
                <div className="eticket-row"><span>{t('from')}</span><b>{booking.from}</b></div>
                <div className="eticket-row"><span>{t('to')}</span><b>{booking.to}</b></div>
                <div className="eticket-row"><span>{t('date')}</span><b>{booking.travelDate}</b></div>
                <div className="eticket-row"><span>{t('colDep')}</span><b>{booking.bus?.departure}</b></div>
                <div className="eticket-row"><span>{t('colBus')}</span><b>{booking.bus?.busId}</b></div>
                <div className="eticket-row"><span>{lang === 'am' ? 'መቀመጫዎች' : 'Seats'}</span><b>{booking.seats.join(', ')}</b></div>
                <div className="eticket-row"><span>{t('colPassenger')}</span><b>{booking.passengerName}</b></div>
                <div className="eticket-row"><span>{lang === 'am' ? 'ክፍያ' : 'Payment'}</span><b>{booking.payment}</b></div>
                <div className="eticket-row"><span>{t('colStatus')}</span><b>{booking.status || 'Pending'}</b></div>
                <div className="eticket-row total"><span>{lang === 'am' ? 'ጠቅላላ' : 'Total'}</span><b>ETB {totalPrice}</b></div>
              </div>
              <div className="eticket-right">
                <QRCodeSVG
                  value={`HZTMS|${booking.ticketCode}|${booking.passengerName}|${booking.from}-${booking.to}|${booking.travelDate}`}
                  size={180}
                  level="M"
                  bgColor="#ffffff"
                  fgColor="#0f172a"
                />
                <small>{lang === 'am' ? 'በመግቢያ በር ያሳዩ' : 'Scan at the gate'}</small>
              </div>
            </div>
            <div className="step-actions">
              <button type="button" className="btn btn-outline" onClick={() => window.print()}>
                🖨️ {lang === 'am' ? 'አትም / PDF አስቀምጥ' : 'Print / Save PDF'}
              </button>
              <button type="button" className="btn btn-primary" onClick={reset}>
                {lang === 'am' ? 'አዲስ ቦታ ማስያዝ' : 'New Booking'}
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  );
}

function BusResultCard({ bus, routesMap, lang, onSelect, t }) {
  const key = `${(bus.from || 'Hossana').toLowerCase()}->${(bus.to || '').toLowerCase()}`;
  const matchedRoute = routesMap[key];
  const fromLabel = lang === 'am' && bus.from_am ? bus.from_am : (bus.from || 'Hossana');
  const toLabel = lang === 'am' && bus.to_am ? bus.to_am : bus.to;
  const isFull = bus.status === 'Full';

  return (
    <div className="bus-card smart-bus-card">
      <div className="bus-info">
        <div className="bus-name">
          <b>🚌 {bus.busId}</b>
          <span className="chip">{bus.busType || 'Standard'}</span>
          <span className={`st ${bus.status || 'Available'}`}>{bus.status || 'Available'}</span>
        </div>
        <div className="bus-route-timeline">
          <div className="time-point">
            <b>{bus.departure}</b>
            <small>{fromLabel}</small>
          </div>
          <div className="timeline-line">
            <span>{matchedRoute?.duration || (lang === 'am' ? 'ቀጥታ ጉዞ' : 'Direct')}</span>
            <div className="line-bar" />
            {matchedRoute?.distance && <small>📍 {matchedRoute.distance}</small>}
          </div>
          <div className="time-point">
            <b>{bus.arrival}</b>
            <small>{toLabel}</small>
          </div>
        </div>
      </div>
      <div className="bus-price">
        <div className="price">ETB {bus.price}</div>
        <small className="muted" style={{ display: 'block', marginBottom: 8 }}>
          {lang === 'am' ? 'በመቀመጫ' : 'per seat'}
        </small>
        <button
          type="button"
          className="btn btn-primary"
          disabled={isFull}
          onClick={() => onSelect(bus)}
        >
          {isFull ? (lang === 'am' ? 'ሞልቷል' : 'Full') : `${t('bookBtn')} →`}
        </button>
      </div>
    </div>
  );
}
