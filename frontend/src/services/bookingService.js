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
