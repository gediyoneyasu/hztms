import { request } from './api.js';

function getAuthHeaders() {
  try {
    const raw = localStorage.getItem('hztms-user');
    const user = raw ? JSON.parse(raw) : null;
    return user?.token ? { Authorization: `Bearer ${user.token}` } : {};
  } catch {
    return {};
  }
}

export function createBooking(payload) {
  return request('/bookings', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
}

export function getBookings() {
  return request('/bookings', { headers: getAuthHeaders() });
}

export function initializeChapaPayment(payload) {
  return request('/bookings/chapa/initialize', {
    method: 'POST',
    headers: getAuthHeaders(),
    body: JSON.stringify(payload),
  });
}

export function verifyChapaPayment(paymentReference) {
  return request(`/bookings/chapa/verify/${encodeURIComponent(paymentReference)}`, {
    headers: getAuthHeaders(),
  });
}

export function cancelChapaPayment(paymentReference) {
  return request(`/bookings/chapa/cancel/${encodeURIComponent(paymentReference)}`, {
    method: 'POST',
    headers: getAuthHeaders(),
  });
}
