import { useState } from 'react';
import { Link } from 'react-router-dom';
import { useAuth } from '../../context/AuthContext.jsx';
import Modal from '../ui/Modal/Modal.jsx';
import Field from '../ui/Field/Field.jsx';
import Ticket from './Ticket.jsx';
import Toast from '../ui/Toast/Toast.jsx';
import { createBooking } from '../../services/bookingService.js';
import { validateBookingInput } from '../../utils/validators.js';
import './BookingModal.css';

export default function BookingModal({ schedule, open, onClose }) {
  const { user } = useAuth();
  const [name, setName] = useState(user?.name || '');
  const [phone, setPhone] = useState(user?.phone || '');
  const [travelDate, setTravelDate] = useState(new Date().toISOString().slice(0, 10));
  const [seats, setSeats] = useState(1);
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
      const res = await createBooking({
        scheduleId: schedule._id,
        passengerName: name.trim(),
        phone: phone.trim(),
        travelDate,
        userEmail: user.email,
        seats: Number(seats),
      });
      setCode(res.ticketCode);
      setShowToast(true);

      setTimeout(() => {
        setShowToast(false);
        close();
      }, 3500);
    } catch (err) {
      setError(err.message || 'Failed to book');
    } finally {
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
                label="Seats"
                type="number"
                min="1"
                max="5"
                value={seats}
                onChange={(e) => setSeats(e.target.value)}
                required
              />
            </div>

            <button type="button" className="btn btn-primary booking-full" onClick={confirm} disabled={loading}>
              {loading ? 'Processing...' : 'Confirm reservation'}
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
        message="Booking confirmed! Check your ticket."
        show={showToast}
        onClose={() => setShowToast(false)}
      />
    </>
  );
}
