import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import Modal from '../ui/Modal/Modal.jsx';
import Field from '../ui/Field/Field.jsx';
import Ticket from './Ticket.jsx';
import Toast from '../ui/Toast/Toast.jsx';
import { createBooking, initializeChapaPayment } from '../../services/bookingService.js';
import { validateBookingInput } from '../../utils/validators.js';
import './BookingModal.css';

export default function BookingModal({ schedule, open, onClose }) {
  const { user } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [travelDate, setTravelDate] = useState(new Date().toISOString().slice(0, 10));
  const [seats, setSeats] = useState(1);
  const [paymentMethod, setPaymentMethod] = useState('Chapa');
  const [code, setCode] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);
  const [showToast, setShowToast] = useState(false);

  const close = () => {
    setError('');
    setSeats(1);
    setCode(null);
    onClose();
  };

  const seatCount = Math.max(1, Number(seats) || 1);
  const unitPrice = Number(schedule?.price || 0);
  const calculatedTotalPrice = unitPrice * seatCount;

  const confirm = async () => {
    setError('');
    if (!user || !user.token) {
      setError('You must sign in before making a booking.');
      return;
    }

    const errors = validateBookingInput({
      passengerName: name,
      phone,
      travelDate,
      scheduleId: schedule?._id,
      seats,
    });
    const firstErr = Object.values(errors)[0];
    if (firstErr) {
      setError(firstErr);
      return;
    }

    setLoading(true);
    try {
      if (paymentMethod === 'Chapa') {
        const res = await initializeChapaPayment({
          scheduleId: schedule._id,
          passengerName: name.trim(),
          phone: phone.trim(),
          travelDate,
          userEmail: user.email,
          seats: Number(seats),
        });
        const checkoutUrl = res?.data?.checkout_url || res?.checkout_url;
        if (!checkoutUrl) {
          throw new Error('Chapa checkout URL was not returned.');
        }
        window.location.href = checkoutUrl;
        return;
      }

      const res = await createBooking({
        scheduleId: schedule._id,
        passengerName: name.trim(),
        phone: phone.trim(),
        travelDate,
        userEmail: user.email,
        seats: Number(seats),
        paymentMethod: 'Cash on Board',
        paymentStatus: 'Pending',
      });
      setCode(res.ticketCode);
      setShowToast(true);
      setLoading(false);
    } catch (err) {
      setError(err.message || 'Failed to book');
      setLoading(false);
    }
  };

  return (
    <>
      <Modal open={open} onClose={close}>
        {!user ? (
          <div style={{ textAlign: 'center', padding: '12px 6px' }}>
            <h3>Sign In Required</h3>
            <p className="muted" style={{ margin: '10px 0 20px' }}>
              Please sign up or sign in to book a bus ticket.
            </p>
            <Link to="/auth" className="btn btn-primary booking-full" onClick={close}>
              Go to Login / Sign Up
            </Link>
            <button type="button" className="btn btn-outline booking-full" onClick={close}>
              Cancel
            </button>
          </div>
        ) : !code ? (
          <>
            <h3>Confirm your booking</h3>
            <p className="muted booking-meta">
              {schedule?.from} → {schedule?.to} · {schedule?.departure} · ETB {schedule?.price}
            </p>

            {error && <div className="booking-error" style={{ marginBottom: 12 }}>{error}</div>}

            <div className="row">
              <Field
                label="Full name (letters only)"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your full name"
                required
              />
            </div>
            <div className="row">
              <Field
                label="Phone number"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="09xx xxx xxx"
                required
              />
            </div>
            <div className="row">
              <Field
                label="Travel Date"
                type="date"
                min={new Date().toISOString().slice(0, 10)}
                value={travelDate}
                onChange={(e) => setTravelDate(e.target.value)}
                required
              />
            </div>
            <div className="row">
              <Field
                label="Seats / Passengers"
                type="number"
                min="1"
                max="10"
                value={seats}
                onChange={(e) => setSeats(Math.max(1, Number(e.target.value) || 1))}
                required
              />
            </div>

            <div className="row">
              <label style={{ display: 'block', fontSize: 13, fontWeight: 600, marginBottom: 4 }}>Payment Method</label>
              <select
                className="field"
                value={paymentMethod}
                onChange={(e) => setPaymentMethod(e.target.value)}
              >
                <option value="Chapa">Chapa Checkout (Telebirr, CBE Birr, Card)</option>
                <option value="Cash on Board">Cash on Board (UNPAID until boarding)</option>
              </select>
              <small className="muted" style={{ display: 'block', marginTop: 4, fontSize: 11.5 }}>
                {paymentMethod === 'Chapa'
                  ? 'Redirects to Chapa Checkout. Ticket & QR code are generated only after verification.'
                  : 'Reservation is marked UNPAID until settled at boarding.'}
              </small>
            </div>

            <div style={{ padding: '10px 14px', borderRadius: 10, background: 'var(--bg-soft, #f8fafc)', border: '1px solid var(--border, #e2e8f0)', marginBottom: 14, display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: 13 }}>
                {seatCount} {seatCount > 1 ? 'passengers' : 'passenger'} × ETB {unitPrice}
              </span>
              <b style={{ fontSize: 16 }}>Total: ETB {calculatedTotalPrice}</b>
            </div>

            <button type="button" className="btn btn-primary booking-full" onClick={confirm} disabled={loading}>
              {loading
                ? (paymentMethod === 'Chapa' ? 'Redirecting to Chapa...' : 'Submitting...')
                : paymentMethod === 'Chapa'
                  ? `Pay ETB ${calculatedTotalPrice} with Chapa →`
                  : `Submit Cash on Board · ETB ${calculatedTotalPrice}`}
            </button>
            <button type="button" className="btn btn-outline booking-full" onClick={close}>
              Cancel
            </button>
          </>
        ) : (
          <Ticket
            code={code}
            name={name}
            seats={seats}
            schedule={schedule}
            onDone={close}
          />
        )}
      </Modal>

      <Toast
        message="Cash on Board reservation created (UNPAID)."
        show={showToast}
        onClose={() => setShowToast(false)}
      />
    </>
  );
}
