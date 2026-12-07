import { API_URL } from '../utils/constants.js';

export async function uploadImage(file) {
  const body = new FormData();
  body.append('image', file);

  const res = await fetch(`${API_URL}/uploads`, { method: 'POST', body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'Image upload failed');
  return data.url;
}

export async function uploadDocument(file) {
  const body = new FormData();
  body.append('file', file);

  const res = await fetch(`${API_URL}/uploads/document`, { method: 'POST', body });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.message || 'File upload failed');
  return data;
}
