function getChapaConfig() {
  const secretKey = String(process.env.CHAPA_SECRET_KEY || '').trim();
  const baseUrl = String(process.env.CHAPA_BASE_URL || 'https://api.chapa.global').trim().replace(/\/+$/, '');
  if (!secretKey) {
    throw new Error('CHAPA_SECRET_KEY is not configured in backend environment.');
  }
  return { secretKey, baseUrl };
}

/**
 * Validate that a Chapa callback_url or return_url is a complete, valid HTTPS URL
 * and does not point to localhost or contain undefined values.
 */
function assertValidHttpsUrl(rawUrl, fieldName) {
  const value = String(rawUrl || '').trim();
  if (!value || /\bundefined\b|\bnull\b/i.test(value)) {
    throw new Error(`${fieldName} is missing or contains an undefined environment variable.`);
  }
  let parsed;
  try {
    parsed = new URL(value);
  } catch {
    throw new Error(`${fieldName} must be a valid URL.`);
  }
  if (parsed.protocol !== 'https:') {
    throw new Error(`${fieldName} must start with https://.`);
  }
  if (/^(localhost|127\.0\.0\.1|0\.0\.0\.0|\[::1\])$/i.test(parsed.hostname)) {
    throw new Error(`${fieldName} must not use localhost.`);
  }
  return parsed.toString();
}

/**
 * Convert an ETB amount into integer minor units (santim / cents) required by Chapa v2.
 * Minimum allowed by Chapa ETB is 100 (1 ETB).
 */
function toChapaEtbIntegerAmount(etbAmount) {
  const numeric = Number(etbAmount);
  if (!Number.isFinite(numeric) || numeric <= 0) {
    throw new Error('Booking amount must be greater than zero.');
  }
  const integerMinor = Math.round(numeric * 100);
  if (integerMinor < 100) {
    throw new Error('Minimum Chapa ETB payment amount is 1 ETB (100 minor units).');
  }
  return integerMinor;
}

async function initializeHostedPayment({
  amountEtb,
  currency = 'ETB',
  merchantReference,
  idempotencyKey,
  customer = {},
  returnUrl,
  callbackUrl,
  preferredPaymentMethods = [],
}) {
  const { secretKey, baseUrl } = getChapaConfig();
  const amount = toChapaEtbIntegerAmount(amountEtb);
  const validatedReturnUrl = assertValidHttpsUrl(returnUrl, 'return_url');
  const validatedCallbackUrl = assertValidHttpsUrl(callbackUrl, 'callback_url');

  const payload = {
    amount,
    currency: String(currency || 'ETB').toUpperCase(),
    merchant_reference: String(merchantReference).slice(0, 20),
    customer: {
      first_name: customer.first_name || 'Passenger',
      last_name: customer.last_name || 'HZTMS',
      ...(customer.email ? { email: customer.email } : {}),
      ...(customer.phone_number ? { phone_number: customer.phone_number } : {}),
    },
    callback_url: validatedCallbackUrl,
    return_url: validatedReturnUrl,
  };

  if (Array.isArray(preferredPaymentMethods) && preferredPaymentMethods.length > 0) {
    payload.preferred_payment_methods = preferredPaymentMethods;
  }

  const res = await fetch(`${baseUrl}/v2/payments/hosted`, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
      'Idempotency-Key': String(idempotencyKey),
    },
    body: JSON.stringify(payload),
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const rawMsg = data?.message || data?.error || `Chapa initialization failed (${res.status})`;
    const msgStr = typeof rawMsg === 'string' ? rawMsg : JSON.stringify(rawMsg);
    const err = new Error(
      res.status === 403 && /insufficient permissions/i.test(msgStr)
        ? 'Chapa rejected the request (403 Insufficient permissions). Check your Chapa Dashboard API Key permissions / Test Mode secret key in backend/.env.'
        : msgStr
    );
    err.statusCode = res.status;
    err.raw = data;
    throw err;
  }

  const checkoutUrl = data?.data?.checkout_url || data?.checkout_url || '';
  if (!checkoutUrl) {
    throw new Error('Chapa did not return a checkout_url.');
  }

  return {
    checkoutUrl,
    chapaReference: data?.data?.chapa_reference || data?.data?.reference || '',
    merchantReference: payload.merchant_reference,
    amountMinor: amount,
    raw: data,
  };
}

async function verifyPayment(paymentReference) {
  const { secretKey, baseUrl } = getChapaConfig();
  const ref = String(paymentReference || '').trim();
  if (!ref) {
    throw new Error('Payment reference is required for verification.');
  }

  const res = await fetch(`${baseUrl}/v2/payments/${encodeURIComponent(ref)}/verify`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const errMsg = data?.message || data?.error || `Chapa verification failed (${res.status})`;
    const error = new Error(typeof errMsg === 'string' ? errMsg : JSON.stringify(errMsg));
    error.statusCode = res.status;
    error.raw = data;
    throw error;
  }

  return data;
}

async function getAvailablePaymentMethods() {
  const { secretKey, baseUrl } = getChapaConfig();
  const res = await fetch(`${baseUrl}/v2/payments/methods`, {
    method: 'GET',
    headers: {
      Authorization: `Bearer ${secretKey}`,
      'Content-Type': 'application/json',
    },
  });

  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    return {
      ok: false,
      statusCode: res.status,
      message: data?.message || `Failed to fetch Chapa payment methods (${res.status})`,
      methods: [],
      etbEnabledMethods: [],
    };
  }

  const rawList = Array.isArray(data?.data) ? data.data : Array.isArray(data) ? data : [];
  const methods = rawList.map((m) => {
    const etbConfig = m?.supported_currencies?.ETB;
    const etbEnabled = Boolean(
      m?.can_process_payments &&
      etbConfig &&
      (etbConfig?.countries?.ET?.is_enabled ?? etbConfig?.is_enabled ?? true)
    );
    return {
      name: m?.name || '',
      slug: m?.slug || '',
      can_process_payments: Boolean(m?.can_process_payments),
      etbEnabled,
    };
  });

  return {
    ok: true,
    statusCode: res.status,
    methods,
    etbEnabledMethods: methods.filter((m) => m.etbEnabled),
  };
}

module.exports = {
  assertValidHttpsUrl,
  toChapaEtbIntegerAmount,
  initializeHostedPayment,
  verifyPayment,
  getAvailablePaymentMethods,
};
