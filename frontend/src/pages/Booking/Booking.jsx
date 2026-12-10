import { useState, useEffect, useMemo, useCallback, useRef } from 'react';
import { useSearchParams, useNavigate, Link } from 'react-router-dom';
import { QRCodeSVG } from 'qrcode.react';
import { useLanguage } from '../../context/LanguageContext.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { API_URL } from '../../utils/constants.js';
import { validateBookingInput, isValidTravelDate } from '../../utils/validators.js';
import {
  createBooking,
  initializeChapaPayment,
  verifyChapaPayment,
  cancelChapaPayment,
} from '../../services/bookingService.js';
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
  const chapaVerifyFlag = searchParams.get('chapa_verify') === '1';
  const chapaRefParam = searchParams.get('payment_ref') || searchParams.get('trx_ref') || searchParams.get('tx_ref') || '';

  const [chapaVerifyState, setChapaVerifyState] = useState(null);
  const [paymentSuccessInfo, setPaymentSuccessInfo] = useState(null);
  const autoVerifyKeyRef = useRef('');
  const successTimerRef = useRef(null);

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
  const [payment, setPayment] = useState('Chapa');

  const [booking, setBooking] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  const runChapaVerification = useCallback(async (ref) => {
    if (!ref || !user?.token) return;
    setChapaVerifyState({ loading: true, ref, outcome: 'VERIFYING', message: '' });
    setError('');
    try {
      const res = await verifyChapaPayment(ref);
      if (res?.verified && res?.booking?.ticketCode) {
        const b = res.booking;
        const sched = b.scheduleId && typeof b.scheduleId === 'object' ? b.scheduleId : null;
        if (sched) setBus(sched);
        const preparedBooking = {
          ...b,
          bus: sched,
          seats: Array.isArray(b.seatLabels) && b.seatLabels.length > 0
            ? b.seatLabels
            : [`${b.seats || 1} seat(s)`],
          travelDate: b.travelDate,
          from: sched?.from || 'Hossana',
          to: sched?.to || '',
          payment: b.paymentMethod || 'Chapa',
        };
        setChapaVerifyState(null);
        setPaymentSuccessInfo({
          ref: b.paymentReference || ref,
          amount: b.totalPrice,
          currency: b.currency || 'ETB',
          bookingId: b._id,
          ticketCode: b.ticketCode,
        });
        if (successTimerRef.current) clearTimeout(successTimerRef.current);
        successTimerRef.current = setTimeout(() => {
          setPaymentSuccessInfo(null);
          setBooking(preparedBooking);
          setStep(5);
        }, 3000);
      } else {
        setChapaVerifyState({
          loading: false,
          ref,
          outcome: res?.outcome || res?.chapaStatus || 'PENDING',
          message: res?.message || 'Payment not yet confirmed.',
          booking: res?.booking || null,
        });
      }
    } catch (err) {
      setChapaVerifyState({
        loading: false,
        ref,
        outcome: 'ERROR',
        message: err.message || 'Could not verify Chapa transaction.',
        booking: null,
      });
    }
  }, [user?.token]);

  useEffect(() => {
    if ((chapaVerifyFlag || chapaRefParam) && chapaRefParam) {
      if (user?.token) {
        const attemptKey = `${chapaRefParam}:${user.token}`;
        if (autoVerifyKeyRef.current === attemptKey) return;
        autoVerifyKeyRef.current = attemptKey;
        runChapaVerification(chapaRefParam);
      } else {
        setChapaVerifyState({
          loading: false,
          ref: chapaRefParam,
          outcome: 'AUTH_REQUIRED',
          message: 'Please sign in to verify your Chapa payment and view your ticket.',
        });
      }
    }
  }, [chapaVerifyFlag, chapaRefParam, user?.token, runChapaVerification]);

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

  const totalPrice = useMemo(() => {
    if (!bus) return 0;
    const count = selectedSeats.length > 0 ? selectedSeats.length : Math.max(1, Number(search.passengers) || 1);
    return Number(bus.price || 0) * count;
  }, [bus, selectedSeats, search.passengers]);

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

      if (payment === 'Chapa') {
        const initRes = await initializeChapaPayment({
          scheduleId: bus._id,
          userEmail: user.email,
          passengerName: passenger.name.trim(),
          phone: passenger.phone.trim(),
          seats: Number(search.passengers),
          seatLabels: chosenLabels,
          travelDate: search.date,
        });
        const checkoutUrl = initRes?.data?.checkout_url || initRes?.checkout_url;
        if (!checkoutUrl) {
          throw new Error('Chapa checkout URL was not returned.');
        }
        window.location.href = checkoutUrl;
        return;
      }

      const data = await createBooking({
        scheduleId: bus._id,
        userEmail: user.email,
        passengerName: passenger.name.trim(),
        phone: passenger.phone.trim(),
        seats: Number(search.passengers),
        seatLabels: chosenLabels,
        paymentMethod: 'Cash on Board',
        paymentStatus: 'Pending',
        travelDate: search.date,
        bookingType: 'Online',
      });
      setBooking({
        ...data,
        bus,
        seats: chosenLabels,
        travelDate: search.date,
        from: bus.from || search.from || 'Hossana',
        to: bus.to || search.to,
        payment: 'Cash on Board',
      });
      setStep(5);
      setSubmitting(false);
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  const retryPendingChapa = async (existingBookingId) => {
    if (!existingBookingId) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await initializeChapaPayment({
        existingBookingId,
      });
      const checkoutUrl = res?.data?.checkout_url || res?.checkout_url;
      if (!checkoutUrl) throw new Error('Chapa checkout URL missing.');
      window.location.href = checkoutUrl;
    } catch (err) {
      setError(err.message);
      setSubmitting(false);
    }
  };

  const cancelPendingChapa = async (ref) => {
    if (!ref) return;
    setSubmitting(true);
    setError('');
    try {
      const res = await cancelChapaPayment(ref);
      setChapaVerifyState({
        loading: false,
        ref,
        outcome: 'CANCELLED',
        message: res?.message || 'Booking cancelled.',
        booking: res?.booking || null,
      });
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
    setPayment('Chapa');
    setBooking(null);
    setChapaVerifyState(null);
    setError('');
    if (chapaVerifyFlag || chapaRefParam) {
      navigate('/booking', { replace: true });
    }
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
          {STEPS.map((label, i) => {
            const activeStep = (chapaVerifyState && step !== 5) ? 4 : step;
            return (
              <li key={label} className={i === activeStep ? 'on' : i < activeStep ? 'done' : ''}>
                <span>{i + 1}</span>
                <small>{label}</small>
              </li>
            );
          })}
        </ol>

        {error && <div className="booking-error">{error}</div>}

        {paymentSuccessInfo && step !== 5 && (
          <div className="card" style={{ padding: '28px 24px', marginBottom: 20, textAlign: 'center', borderColor: '#86efac', background: '#f0fdf4' }}>
            <div style={{ fontSize: 44, marginBottom: 8 }}>✅</div>
            <h2 style={{ color: '#166534', marginBottom: 8 }}>
              {lang === 'am' ? 'ክፍያ በተሳካ ሁኔታ ተፈጽሟል' : 'Payment Successful'}
            </h2>
            <p className="muted" style={{ marginBottom: 14 }}>
              {lang === 'am'
                ? 'ቲኬትዎ ተዘጋጅቷል። በጥቂት ሰከንዶች ውስጥ ወደ ኢ-ቲኬትዎ ይወሰዳሉ...'
                : 'Your Chapa payment has been verified. Redirecting to your official E-Ticket...'}
            </p>
            <div style={{ display: 'inline-grid', gap: 6, textAlign: 'left', background: '#ffffff', border: '1px solid #bbf7d0', borderRadius: 10, padding: '12px 18px', fontSize: 13 }}>
              <div><b>Payment Reference:</b> <code>{paymentSuccessInfo.ref}</code></div>
              <div><b>Amount:</b> {paymentSuccessInfo.currency} {paymentSuccessInfo.amount}</div>
              <div><b>Booking Reference:</b> <code>{paymentSuccessInfo.bookingId}</code></div>
              <div><b>Ticket ID:</b> <code>{paymentSuccessInfo.ticketCode}</code></div>
            </div>
          </div>
        )}

        {chapaVerifyState && step !== 5 && (
          <div className="card" style={{ padding: '20px 24px', marginBottom: 20, borderColor: chapaVerifyState.outcome === 'FAILED' || chapaVerifyState.outcome === 'CANCELLED' ? '#fecaca' : '#bfdbfe', background: chapaVerifyState.outcome === 'FAILED' || chapaVerifyState.outcome === 'CANCELLED' ? '#fef2f2' : '#eff6ff' }}>
            <h3 style={{ marginBottom: 6 }}>
              {chapaVerifyState.loading
                ? (lang === 'am' ? '⏳ ክፍያ በማረጋገጥ ላይ...' : '⏳ Verifying Payment...')
                : chapaVerifyState.outcome === 'PENDING'
                  ? (lang === 'am' ? '⌛ ክፍያ ገና በመጠባበቅ ላይ ነው' : '⌛ Payment Pending Verification')
                  : chapaVerifyState.outcome === 'AUTH_REQUIRED'
                    ? (lang === 'am' ? '🔐 ክፍያን ለማረጋገጥ ይግቡ' : '🔐 Sign In Required to Verify Payment')
                    : (lang === 'am' ? '❌ ክፍያ አልተሳካም ወይም ተሰርዟል' : '❌ Payment Not Completed')}
            </h3>
            <p className="muted" style={{ marginBottom: 12 }}>
              {chapaVerifyState.loading
                ? `Checking Chapa transaction reference ${chapaVerifyState.ref}...`
                : chapaVerifyState.message}
            </p>
            <div style={{ fontSize: 13, marginBottom: 14 }}>
              <b>Payment Ref:</b> <code>{chapaVerifyState.ref}</code>
              {chapaVerifyState.booking?.totalPrice ? (
                <> · <b>Amount:</b> ETB {chapaVerifyState.booking.totalPrice}</>
              ) : null}
            </div>
            {!chapaVerifyState.loading && (
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                {chapaVerifyState.outcome === 'AUTH_REQUIRED' ? (
                  <Link
                    to={`/auth?redirect=${encodeURIComponent(`/booking?chapa_verify=1&payment_ref=${chapaVerifyState.ref}`)}`}
                    className="btn btn-primary"
                  >
                    {t('login')}
                  </Link>
                ) : (
                  <>
                    <button
                      type="button"
                      className="btn btn-outline"
                      onClick={() => runChapaVerification(chapaVerifyState.ref)}
                      disabled={submitting}
                    >
                      🔄 {lang === 'am' ? 'እንደገና አረጋግጥ' : 'Re-check Verification'}
                    </button>
                    {chapaVerifyState.booking?._id && (
                      <button
                        type="button"
                        className="btn btn-primary"
                        onClick={() => retryPendingChapa(chapaVerifyState.booking._id)}
                        disabled={submitting}
                      >
                        💳 {lang === 'am' ? 'በቻፓ እንደገና ይክፈሉ' : 'Retry Payment via Chapa'}
                      </button>
                    )}
                    {chapaVerifyState.outcome === 'PENDING' && (
                      <button
                        type="button"
                        className="btn btn-outline"
                        onClick={() => cancelPendingChapa(chapaVerifyState.ref)}
                        disabled={submitting}
                      >
                        {lang === 'am' ? 'ቦታ ማስያዝን ሰርዝ' : 'Cancel Attempt'}
                      </button>
                    )}
                    <Link to="/dashboard" className="btn btn-outline">
                      {lang === 'am' ? 'ወደ ዳሽቦርድ ሂድ' : 'My Bookings'}
                    </Link>
                    <button type="button" className="btn btn-outline" onClick={reset}>
                      {lang === 'am' ? 'አዲስ ቦታ ማስያዝ' : 'New Booking'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        )}

        {step === 0 && !chapaVerifyState && !paymentSuccessInfo && (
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
                    onChange={(e) => {
                      const nextCount = Number(e.target.value);
                      setSearch({ ...search, passengers: nextCount });
                      setSelectedSeats((prev) => prev.slice(0, nextCount));
                    }}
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
                      <BusResultCard key={b._id} bus={b} routesMap={routesMap} passengersCount={search.passengers} lang={lang} onSelect={chooseBus} t={t} />
                    ))}
                  </div>
                )}
              </div>
            ) : (
              <div className="bus-list">
                {available.map((b) => (
                  <BusResultCard key={b._id} bus={b} routesMap={routesMap} passengersCount={search.passengers} lang={lang} onSelect={chooseBus} t={t} />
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
              <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
                <span className="chip">
                  {lang === 'am'
                    ? `${selectedSeats.length} / ${search.passengers} ተመርጧል`
                    : `${selectedSeats.length} / ${search.passengers} selected`}
                </span>
                <span className="chip" style={{ fontWeight: 700 }}>
                  {lang === 'am' ? `ጠቅላላ: ETB ${totalPrice}` : `Total: ETB ${totalPrice}`}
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
              <div className="row"><span>{lang === 'am' ? 'የአንዱ ዋጋ' : 'Fare calculation'}</span><b>{selectedSeats.length} × ETB {bus.price}</b></div>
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
              {lang === 'am'
                ? `የሚከፈል ገንዘብ (${selectedSeats.length} ተሳፋሪ(ዎች) × ETB ${bus.price})፡`
                : `Amount due (${selectedSeats.length} passenger(s) × ETB ${bus.price}):`}{' '}
              <b>ETB {totalPrice}</b>
            </p>
            <div className="pay-options">
              {[
                {
                  id: 'Chapa',
                  label: lang === 'am' ? 'ቻፓ (Chapa Test Mode — Telebirr, CBE Birr, ካርድ)' : 'Chapa Checkout (Telebirr, CBE Birr, Card)',
                  desc: lang === 'am'
                    ? 'ወደ ቻፓ የክፍያ ገጽ ይወሰዳሉ — ክፍያው ሲረጋገጥ ቲኬት እና QR ኮድ በራስ-ሰር ይወጣል።'
                    : 'Redirects to Chapa Checkout. Ticket & QR code are issued automatically after payment verification.',
                },
                {
                  id: 'Cash on Board',
                  label: lang === 'am' ? 'በአውቶቡስ ላይ በጥሬ ገንዘብ' : 'Cash on Board',
                  desc: lang === 'am'
                    ? 'በአውቶቡስ ላይ ይከፍላሉ (UNPAID — ቦታ ማስያዝ)'
                    : 'Pay at boarding (UNPAID reservation until settled)',
                },
              ].map((opt) => (
                <label key={opt.id} className={`pay-option ${payment === opt.id ? 'on' : ''}`}>
                  <input type="radio" name="pay" value={opt.id} checked={payment === opt.id} onChange={() => setPayment(opt.id)} />
                  <span>
                    {opt.label}
                    <small style={{ display: 'block', fontSize: 11, color: 'var(--mfg)' }}>
                      {opt.desc}
                    </small>
                  </span>
                </label>
              ))}
            </div>
            <div className="step-actions">
              <button type="button" className="btn btn-outline" onClick={() => setStep(3)}>← {lang === 'am' ? 'ተመለስ' : 'Back'}</button>
              <button type="button" className="btn btn-primary" onClick={payAndConfirm} disabled={submitting}>
                {submitting
                  ? (lang === 'am' ? 'በማዘጋጀት ላይ…' : (payment === 'Chapa' ? 'Redirecting to Chapa…' : 'Submitting…'))
                  : payment === 'Chapa'
                    ? (lang === 'am' ? `በቻፓ ይክፈሉ (ETB ${totalPrice})` : `Pay ETB ${totalPrice} with Chapa →`)
                    : (lang === 'am' ? 'በጥሬ ገንዘብ ቦታ አስይዝ' : 'Submit Cash on Board Reservation')}
              </button>
            </div>
          </div>
        )}

        {step === 5 && booking && booking.ticketCode && (booking.paymentStatus === 'Paid' || booking.paymentMethod === 'Cash on Board') && (
          <div className="card booking-form ticket-wrap">
            <div className="confirm-badge">
              {booking.paymentStatus === 'Paid'
                ? `✅ ${lang === 'am' ? 'ክፍያ ተረጋግጧል! ኢ-ቲኬትዎ ተዘጋጅቷል።' : 'Chapa Payment Verified! Your Booking is Confirmed & Ticket Issued.'}`
                : `🕒 ${lang === 'am' ? 'ቦታ ማስያዝዎ ተቀምጧል — በአውቶቡስ ላይ ይከፍላሉ።' : 'Cash on Board Reservation Created! Pay at boarding.'}`}
            </div>
            <div
              style={{
                padding: '9px 14px',
                borderRadius: 10,
                textAlign: 'center',
                fontWeight: 900,
                fontSize: 17,
                letterSpacing: '0.08em',
                marginBottom: 12,
                background: booking.paymentStatus === 'Paid' ? '#16a34a' : '#dc2626',
                color: '#ffffff',
              }}
            >
              {booking.paymentStatus === 'Paid' ? '✅ PAID · CONFIRMED' : '⚠️ UNPAID · CASH ON BOARD'}
            </div>
            <h2>{lang === 'am' ? 'የእርስዎ ኢ-ቲኬት' : 'Your E-Ticket'}</h2>
            <div className="eticket">
              <div className="eticket-left">
                <div className="eticket-ref">
                  Ticket ID: <b>{booking.ticketCode}</b> · Txn: <b>{booking.transactionId || `TXN-${String(booking.ticketCode || '').replace(/^HZ-/i, '')}`}</b>
                </div>
                {booking._id && (
                  <div className="eticket-row"><span>{lang === 'am' ? 'የቦታ ማስያዣ መለያ' : 'Booking ID'}</span><b><code>{booking._id}</code></b></div>
                )}
                {booking.paymentReference && (
                  <div className="eticket-row"><span>{lang === 'am' ? 'የቻፓ ማጣቀሻ' : 'Chapa Ref'}</span><b><code>{booking.paymentReference}</code></b></div>
                )}
                <div className="eticket-row"><span>{lang === 'am' ? 'የተፈጠረበት ቀን' : 'Generated At'}</span><b>{new Date(booking.paidAt || booking.createdAt || Date.now()).toLocaleString()}</b></div>
                <div className="eticket-row"><span>{t('from')}</span><b>{booking.from}</b></div>
                <div className="eticket-row"><span>{t('to')}</span><b>{booking.to}</b></div>
                <div className="eticket-row"><span>{t('date')}</span><b>{booking.travelDate}</b></div>
                <div className="eticket-row"><span>{t('colDep')}</span><b>{booking.bus?.departure}</b></div>
                <div className="eticket-row"><span>{t('colBus')}</span><b>{booking.bus?.busId}</b></div>
                <div className="eticket-row"><span>{lang === 'am' ? 'መቀመጫዎች' : 'Seats'}</span><b>{Array.isArray(booking.seats) ? booking.seats.join(', ') : (Array.isArray(booking.seatLabels) && booking.seatLabels.length ? booking.seatLabels.join(', ') : booking.seats)}</b></div>
                <div className="eticket-row"><span>{t('colPassenger')}</span><b>{booking.passengerName}</b></div>
                <div className="eticket-row"><span>{lang === 'am' ? 'ክፍያ' : 'Payment'}</span><b>{booking.payment || booking.paymentMethod || 'Chapa'} ({booking.paymentStatus === 'Paid' ? 'PAID' : 'UNPAID'})</b></div>
                <div className="eticket-row"><span>{t('colStatus')}</span><b>{booking.status || 'Confirmed'}</b></div>
                <div className="eticket-row total"><span>{lang === 'am' ? 'ጠቅላላ' : 'Total'}</span><b>ETB {booking.totalPrice ?? totalPrice}</b></div>
              </div>
              <div className="eticket-right">
                <QRCodeSVG
                  value={booking.qrCodeData || `HZTMS|${booking.ticketCode}|${booking.transactionId || ''}|${booking.passengerName}|${booking.from}-${booking.to}|${booking.travelDate}`}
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
              <Link to="/dashboard" className="btn btn-outline">
                🎫 {lang === 'am' ? 'የእኔ ዳሽቦርድ' : 'View in Dashboard'}
              </Link>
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

function BusResultCard({ bus, routesMap, passengersCount = 1, lang, onSelect, t }) {
  const key = `${(bus.from || 'Hossana').toLowerCase()}->${(bus.to || '').toLowerCase()}`;
  const matchedRoute = routesMap[key];
  const fromLabel = lang === 'am' && bus.from_am ? bus.from_am : (bus.from || 'Hossana');
  const toLabel = lang === 'am' && bus.to_am ? bus.to_am : bus.to;
  const isFull = bus.status === 'Full';
  const count = Math.max(1, Number(passengersCount) || 1);
  const groupTotal = Number(bus.price || 0) * count;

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
        <div className="price">ETB {groupTotal}</div>
        <small className="muted" style={{ display: 'block', marginBottom: 8 }}>
          {count > 1
            ? (lang === 'am' ? `${count} ሰዎች × ETB ${bus.price}` : `${count} seats × ETB ${bus.price}`)
            : (lang === 'am' ? 'በመቀመጫ' : 'per seat')}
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
