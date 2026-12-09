export function isValidLettersName(value) {
  const trimmed = String(value || '').trim();
  if (trimmed.length < 2 || trimmed.length > 80) return false;
  if (/\d/.test(trimmed)) return false;
  return /^[A-Za-z\u1200-\u137F\s'-]+$/.test(trimmed);
}

export function isValidPhone(value) {
  const trimmed = String(value || '').trim();
  if (!trimmed || /[a-zA-Z]/.test(trimmed)) return false;
  const normalized = trimmed.replace(/[\s()-]/g, '');
  return /^\+?\d{9,15}$/.test(normalized);
}

export function isValidTravelDate(value) {
  const trimmed = String(value || '').trim();
  if (!/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return false;
  const d = new Date(`${trimmed}T00:00:00Z`);
  if (Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== trimmed) return false;
  const todayStr = new Date().toISOString().slice(0, 10);
  return trimmed >= todayStr;
}

export function validateBookingInput({ passengerName, phone, travelDate, scheduleId, seats }) {
  const errors = {};
  if (!scheduleId) errors.scheduleId = 'Please select a bus schedule.';
  if (!String(passengerName || '').trim()) {
    errors.passengerName = 'Full name is required.';
  } else if (!isValidLettersName(passengerName)) {
    errors.passengerName = 'Name must contain letters only (numbers are not allowed).';
  }
  if (!String(phone || '').trim()) {
    errors.phone = 'Phone number is required.';
  } else if (!isValidPhone(phone)) {
    errors.phone = 'Enter a valid numeric phone number (9-15 digits, no letters).';
  }
  if (!travelDate || !isValidTravelDate(travelDate)) {
    errors.travelDate = 'Please select a valid today or future travel date.';
  }
  if (!seats || Number(seats) < 1) {
    errors.seats = 'Please select at least 1 seat.';
  }
  return errors;
}
