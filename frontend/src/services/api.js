import { API_URL } from '../utils/constants.js';

export async function request(path, options = {}) {
  const { headers: customHeaders, ...restOptions } = options;
  const isFormData = typeof FormData !== 'undefined' && restOptions.body instanceof FormData;
  const res = await fetch(`${API_URL}${path}`, {
    ...restOptions,
    headers: {
      ...(isFormData ? {} : { 'Content-Type': 'application/json' }),
      ...(customHeaders || {}),
    },
  });

  if (!res.ok) {
    const body = await res.text();
    let message = body;
    try {
      const parsed = JSON.parse(body);
      if (parsed?.message) message = parsed.message;
    } catch {
      // Keep raw response text if not JSON
    }
    throw new Error(message || `Request failed with ${res.status}`);
  }

  return res.json();
}
