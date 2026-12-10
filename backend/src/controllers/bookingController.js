const crypto = require('crypto');
const Booking = require('../models/Booking');
const Schedule = require('../models/Schedule');
const User = require('../models/User');
const { generateCode } = require('../utils/generateCode');
const { notifyAdmin, notifyUser } = require('../services/notificationService');
const { logActivity } = require('../services/activityService');
const { isValidLettersName, isValidPhone, isValidDateString } = require('../utils/validators');
const {
  assertValidHttpsUrl,
  toChapaEtbIntegerAmount,
  initializeHostedPayment,
  verifyPayment,
} = require('../services/chapaService');

function generateMerchantReference() {
  const ts = Date.now().toString(36).toUpperCase();
  const rnd = crypto.randomBytes(3).toString('hex').toUpperCase();
  return `HZ${ts}${rnd}`.slice(0, 20);
}

function splitFullName(fullName = '') {
  const parts = String(fullName || '').trim().split(/\s+/).filter(Boolean);
  return {
    first_name: parts[0] || 'Passenger',
    last_name: parts.slice(1).join(' ') || 'HZTMS',
  };
}

function getRequiredChapaUrls(merchantReference, req = null) {
  let backendBase = String(process.env.BACKEND_URL || process.env.RENDER_EXTERNAL_URL || '').trim().replace(/\/+$/, '');
  if (!backendBase && req) {
    const proto = String(req.headers?.['x-forwarded-proto'] || req.protocol || '').split(',')[0].trim().toLowerCase();
    const host = String(req.headers?.['x-forwarded-host'] || req.get?.('host') || '').split(',')[0].trim();
    if (proto === 'https' && host && !/^(localhost|127\.0\.0\.1)(:\d+)?$/i.test(host)) {
      backendBase = `https://${host}`;
    }
  }

  let frontendBase = String(process.env.FRONTEND_URL || '').trim().replace(/\/+$/, '');
  if (!frontendBase && req?.headers?.origin) {
    const origin = String(req.headers.origin).trim().replace(/\/+$/, '');
    if (/^https:\/\/(?!localhost\b|127\.0\.0\.1\b)/i.test(origin)) {
      frontendBase = origin;
    }
  }

  if (!backendBase) {
    throw new Error('BACKEND_URL is not configured in backend environment.');
  }
  if (!frontendBase) {
    throw new Error('FRONTEND_URL is not configured in backend environment.');
  }

  const callbackUrl = assertValidHttpsUrl(`${backendBase}/api/bookings/chapa/callback`, 'callback_url');
  const returnUrl = assertValidHttpsUrl(
    `${frontendBase}/booking?chapa_verify=1&payment_ref=${encodeURIComponent(merchantReference)}`,
    'return_url'
  );

  return { callbackUrl, returnUrl };
}

async function checkSeatsAvailable({ schedule, travelDate, seatLabels = [], seatCount = 1, excludeBookingId = null }) {
  const query = {
    scheduleId: schedule._id,
    status: { $ne: 'Cancelled' },
    chapaStatus: { $nin: ['FAILED', 'CANCELLED'] },
    paymentStatus: { $nin: ['Failed', 'Cancelled'] },
  };
  if (excludeBookingId) {
    query._id = { $ne: excludeBookingId };
  }
  if (travelDate) {
    query.$or = [{ travelDate }, { travelDate: '' }, { travelDate: { $exists: false } }];
  }

  const activeBookings = await Booking.find(query).select('seatLabels seats');
  const takenSet = new Set();
  let occupiedTotal = 0;

  for (const b of activeBookings) {
    if (Array.isArray(b.seatLabels) && b.seatLabels.length > 0) {
      b.seatLabels.forEach((lbl) => takenSet.add(lbl));
      occupiedTotal += b.seatLabels.length;
    } else {
      occupiedTotal += Number(b.seats || 0);
    }
  }

  const normalizedLabels = Array.isArray(seatLabels) ? seatLabels.filter(Boolean) : [];
  const conflict = normalizedLabels.find((lbl) => takenSet.has(lbl));
  if (conflict) {
    return { ok: false, message: `Seat ${conflict} is already reserved. Please select another seat.` };
  }

  const capacity = Number(schedule.totalSeats || 45);
  if (occupiedTotal + Number(seatCount || 1) > capacity) {
    return { ok: false, message: 'Not enough seats remaining on this bus for the selected date.' };
  }

  return { ok: true };
}

async function finalizeVerifiedBooking(booking, verifyRes, actorUser = null) {
  const chapaData = verifyRes?.data || {};
  const rawStatus = String(chapaData.status || '').trim().toUpperCase() || 'PENDING';
  const expectedMinor = Number(booking.expectedAmountMinor || toChapaEtbIntegerAmount(booking.totalPrice));
  const verifiedAmountMinor = Number(chapaData.amount);
  const verifiedCurrency = String(chapaData.currency || '').trim().toUpperCase();
  const verifiedMerchantRef = String(chapaData.merchant_reference || '').trim();
  const verifiedChapaRef = String(chapaData.chapa_reference || '').trim();

  if (booking.paymentStatus === 'Paid' && booking.ticketCode) {
    const populatedExisting = await Booking.findById(booking._id).populate('scheduleId');
    return {
      outcome: 'ALREADY_PAID',
      verified: true,
      chapaStatus: 'SUCCESS',
      message: 'Payment was already verified and ticket has been generated.',
      booking: populatedExisting,
    };
  }

  if (rawStatus === 'SUCCESS') {
    const serviceFeeMinor = Number(chapaData.service_fee || 0);
    const netAmountMinor = Number.isFinite(verifiedAmountMinor) ? verifiedAmountMinor - serviceFeeMinor : NaN;
    const amountMatches =
      Number.isFinite(verifiedAmountMinor) &&
      (verifiedAmountMinor === expectedMinor || (verifiedAmountMinor >= expectedMinor && netAmountMinor === expectedMinor));
    const currencyMatches = verifiedCurrency === String(booking.currency || 'ETB').toUpperCase();
    const refMatches =
      (verifiedMerchantRef && verifiedMerchantRef === booking.paymentReference) ||
      (verifiedChapaRef && booking.chapaReference && verifiedChapaRef === booking.chapaReference);

    if (!amountMatches || !currencyMatches || !refMatches) {
      booking.chapaStatus = 'FAILED';
      booking.paymentStatus = 'Failed';
      booking.status = 'Cancelled';
      booking.auditLog.push({
        action: 'Chapa Verification Mismatch Rejected',
        byName: actorUser?.name || booking.passengerName,
        byEmail: actorUser?.email || booking.userEmail,
        byRole: actorUser?.role || 'System',
        note: `Expected ${expectedMinor} ${booking.currency} (${booking.paymentReference}), got ${chapaData.amount} ${chapaData.currency} (${verifiedMerchantRef || verifiedChapaRef})`,
      });
      await booking.save();
      const populatedMismatch = await Booking.findById(booking._id).populate('scheduleId');
      return {
        outcome: 'MISMATCH',
        verified: false,
        chapaStatus: 'FAILED',
        message: 'Verified transaction details did not match booking amount, currency, or reference.',
        booking: populatedMismatch,
      };
    }

    if (!booking.populated('scheduleId')) {
      await booking.populate('scheduleId');
    }
    const schedObj = booking.scheduleId;
    const qrRoute = schedObj ? `${schedObj.from || 'Hossana'}-${schedObj.to}` : 'Trip';

    const newTicketCode = booking.ticketCode || generateCode();
    const newTxnId = booking.transactionId || `TXN-${newTicketCode.replace(/^HZ-/i, '')}`;
    const newQrData = booking.qrCodeData || `HZTMS|${newTicketCode}|${newTxnId}|${booking.passengerName}|${qrRoute}|${booking.travelDate}`;
    const auditEntry = {
      action: 'Chapa Payment Verified & Ticket Generated',
      byName: actorUser?.name || booking.passengerName,
      byEmail: actorUser?.email || booking.userEmail,
      byRole: actorUser?.role || 'System',
      note: `Ref: ${booking.paymentReference}, Chapa: ${verifiedChapaRef || booking.chapaReference || 'N/A'}, AmountMinor: ${verifiedAmountMinor} ETB, Ticket: ${newTicketCode}`,
    };

    const setFields = {
      ticketCode: newTicketCode,
      transactionId: newTxnId,
      qrCodeData: newQrData,
      paymentStatus: 'Paid',
      status: 'Confirmed',
      chapaStatus: 'SUCCESS',
      paidAt: booking.paidAt || new Date(),
    };
    if (verifiedChapaRef) setFields.chapaReference = verifiedChapaRef;
    if (chapaData.processor_reference) setFields.processorReference = String(chapaData.processor_reference);

    const populated = await Booking.findOneAndUpdate(
      { _id: booking._id, paymentStatus: { $ne: 'Paid' } },
      { $set: setFields, $push: { auditLog: auditEntry } },
      { new: true }
    ).populate('scheduleId');

    if (!populated) {
      const alreadySaved = await Booking.findById(booking._id).populate('scheduleId');
      return {
        outcome: 'ALREADY_PAID',
        verified: true,
        chapaStatus: 'SUCCESS',
        message: 'Payment was already verified and ticket has been generated.',
        booking: alreadySaved,
      };
    }

    const schedule = populated.scheduleId;
    const routeLabel = schedule ? `${schedule.from || 'Hossana'} → ${schedule.to}` : 'your trip';
    const routeLabelAm = schedule ? `${schedule.from_am || schedule.from || 'ሆሳና'} → ${schedule.to_am || schedule.to}` : 'ጉዞዎ';

    try {
      await notifyAdmin({
        type: 'booking',
        title_en: `Chapa Paid Ticket Issued: ${populated.ticketCode}`,
        title_am: `በቻፓ የተከፈለ ቲኬት ወጥቷል፡ ${populated.ticketCode}`,
        message_en: `${populated.passengerName} (${populated.phone}) paid ETB ${populated.totalPrice} via Chapa for ${routeLabel} (${populated.seats} seat(s)).`,
        message_am: `${populated.passengerName} (${populated.phone}) ለ${routeLabelAm} (${populated.seats} መቀመጫ) ${populated.totalPrice} ብር በቻፓ ከፍለዋል።`,
        status: 'success',
        relatedId: populated.ticketCode,
        adminTab: 'bookings',
      });

      if (populated.userEmail && populated.userEmail !== 'guest@example.com' && populated.userEmail !== 'walkin@hztms.et') {
        await notifyUser(populated.userEmail, {
          type: 'booking',
          title_en: `Payment Verified & Ticket Ready (${populated.ticketCode})`,
          title_am: `ክፍያ ተረጋግጧል፣ ቲኬትዎ ዝግጁ ነው (${populated.ticketCode})`,
          message_en: `Your Chapa payment of ETB ${populated.totalPrice} for ${routeLabel} (${populated.seats} seat(s)) succeeded. Your ticket ${populated.ticketCode} is PAID and Confirmed.`,
          message_am: `ለ${routeLabelAm} (${populated.seats} መቀመጫ) የ${populated.totalPrice} ብር የቻፓ ክፍያዎ ተሳክቷል። ቲኬትዎ ${populated.ticketCode} ተከፍሎ ተረጋግጧል።`,
          status: 'success',
          relatedId: populated.ticketCode,
          link: '/dashboard',
        });
      }

      if (actorUser) {
        await logActivity({
          userId: actorUser._id,
          userEmail: actorUser.email,
          userRole: actorUser.role,
          category: 'Ticket',
          actionTitle_en: `Paid & Issued Ticket ${populated.ticketCode} via Chapa`,
          actionTitle_am: `በቻፓ ክፍያ ቲኬት ወጥቷል ${populated.ticketCode}`,
          details_en: `${routeLabel} · ${populated.seats} seat(s) · ETB ${populated.totalPrice} · PAID`,
          status: 'Confirmed',
          relatedId: populated.ticketCode,
        });
      }
    } catch (notifyErr) {
      console.error('Post-verification notification error:', notifyErr.message);
    }

    return {
      outcome: 'PAID',
      verified: true,
      chapaStatus: 'SUCCESS',
      message: 'Payment verified and e-ticket generated successfully.',
      booking: populated,
    };
  }

  if (rawStatus === 'FAILED' || rawStatus === 'CANCELLED') {
    booking.chapaStatus = rawStatus;
    booking.paymentStatus = rawStatus === 'CANCELLED' ? 'Cancelled' : 'Failed';
    booking.status = 'Cancelled';
    booking.auditLog.push({
      action: `Chapa Payment ${rawStatus}`,
      byName: actorUser?.name || booking.passengerName,
      byEmail: actorUser?.email || booking.userEmail,
      byRole: actorUser?.role || 'System',
      note: `Ref: ${booking.paymentReference} reported status ${rawStatus}`,
    });
    await booking.save();
    const populatedFail = await Booking.findById(booking._id).populate('scheduleId');
    return {
      outcome: rawStatus,
      verified: false,
      chapaStatus: rawStatus,
      message: rawStatus === 'CANCELLED'
        ? 'Payment was cancelled before completion. No ticket was generated.'
        : 'Payment failed at Chapa. No ticket was generated.',
      booking: populatedFail,
    };
  }

  booking.chapaStatus = 'PENDING';
  booking.paymentStatus = 'Pending';
  await booking.save();
  const populatedPending = await Booking.findById(booking._id).populate('scheduleId');
  return {
    outcome: 'PENDING',
    verified: false,
    chapaStatus: 'PENDING',
    message: 'Payment is still pending verification with Chapa. Complete checkout or check again shortly.',
    booking: populatedPending,
  };
}

const createBooking = async (req, res) => {
  try {
    const {
      scheduleId,
      passengerName,
      phone,
      seats,
      userEmail,
      seatLabels = [],
      travelDate = '',
      paymentMethod = 'Telebirr',
      paymentStatus,
      paymentReference = '',
      bookingType = 'Online',
      servedBy = '',
    } = req.body;

    if (!scheduleId || !passengerName || !phone || !travelDate) {
      return res.status(400).json({ message: 'Schedule, Passenger Name, Phone Number, and Travel Date are all required.' });
    }
    if (!isValidLettersName(passengerName)) {
      return res.status(400).json({ message: 'Passenger Name must contain letters only (no numbers).' });
    }
    if (!isValidPhone(phone)) {
      return res.status(400).json({ message: 'Phone Number must be a valid numeric phone number.' });
    }
    if (!isValidDateString(travelDate)) {
      return res.status(400).json({ message: 'Please enter a valid Travel Date (YYYY-MM-DD).' });
    }

    const todayStr = new Date().toISOString().slice(0, 10);
    if (travelDate < todayStr) {
      return res.status(400).json({ message: 'Travel Date cannot be in the past.' });
    }

    const schedule = await Schedule.findById(scheduleId);
    if (!schedule) {
      return res.status(404).json({ message: 'Schedule not found' });
    }
    if (schedule.status === 'Full' || schedule.status === 'Cancelled') {
      return res.status(400).json({ message: `This schedule is currently ${schedule.status}.` });
    }

    const isStaffWalkIn = bookingType === 'Walk-in';
    if (isStaffWalkIn && !['Admin', 'TicketOfficer'].includes(req.user?.role)) {
      return res.status(403).json({ message: 'Only Ticket Officers or Administrators can issue walk-in counter tickets.' });
    }
    if (!isStaffWalkIn && paymentMethod !== 'Cash on Board') {
      return res.status(400).json({
        message: 'Online payments must be initialized and verified through Chapa Checkout.',
      });
    }

    const seatCount = Number(seats) || (Array.isArray(seatLabels) && seatLabels.length > 0 ? seatLabels.length : 1);
    if (!Number.isInteger(seatCount) || seatCount < 1 || seatCount > 10) {
      return res.status(400).json({ message: 'Seats must be between 1 and 10.' });
    }

    const seatCheck = await checkSeatsAvailable({
      schedule,
      travelDate,
      seatLabels,
      seatCount,
    });
    if (!seatCheck.ok) {
      return res.status(409).json({ message: seatCheck.message });
    }

    const isPaidMethod = ['Cash at Counter'].includes(paymentMethod);
    const totalPrice = Number(schedule.price || 0) * seatCount;
    const ticketCode = generateCode();
    const transactionId = `TXN-${ticketCode.replace(/^HZ-/i, '')}`;
    const initialStatus = isStaffWalkIn ? 'Confirmed' : 'Pending';
    const finalPaymentStatus = isStaffWalkIn ? (paymentStatus || (isPaidMethod ? 'Paid' : 'Pending')) : 'Pending';
    const normalizedEmail = (userEmail || req.user?.email || 'guest@example.com').trim().toLowerCase();

    const booking = await Booking.create({
      ticketCode,
      transactionId,
      scheduleId,
      userId: req.user?._id,
      passengerName: passengerName.trim(),
      phone: phone.trim(),
      userEmail: normalizedEmail,
      seats: seatCount,
      seatLabels: Array.isArray(seatLabels) ? seatLabels : [],
      travelDate,
      paymentMethod,
      paymentStatus: finalPaymentStatus,
      paymentReference,
      totalPrice,
      bookingType: isStaffWalkIn ? 'Walk-in' : 'Online',
      servedBy: servedBy || (isStaffWalkIn ? req.user?.name : ''),
      status: initialStatus,
      auditLog: [
        {
          action: isStaffWalkIn ? 'Walk-in Ticket Issued' : 'Online Booking Created',
          byName: req.user?.name || passengerName.trim(),
          byEmail: req.user?.email || normalizedEmail,
          byRole: req.user?.role || 'Passenger',
          note: `${seatCount} seat(s), ETB ${totalPrice}, ${paymentMethod} (${finalPaymentStatus})`,
        },
      ],
    });

    const routeLabel = `${schedule.from || 'Hossana'} → ${schedule.to}`;
    const routeLabelAm = `${schedule.from_am || schedule.from || 'ሆሳና'} → ${schedule.to_am || schedule.to}`;

    await notifyAdmin({
      type: 'booking',
      title_en: isStaffWalkIn
        ? `Walk-in Ticket Issued: ${ticketCode}`
        : `New Booking Request: ${ticketCode}`,
      title_am: isStaffWalkIn
        ? `በአካል ቲኬት ተሰጥቷል፡ ${ticketCode}`
        : `አዲስ የቦታ ማስያዣ ጥያቄ፡ ${ticketCode}`,
      message_en: `${passengerName.trim()} (${phone.trim()}) booked ${seatCount} seat(s) on ${routeLabel} (${schedule.busId}).`,
      message_am: `${passengerName.trim()} (${phone.trim()}) በ${routeLabelAm} (${schedule.busId}) ${seatCount} መቀመጫ(ዎች) አስይዟል።`,
      status: isStaffWalkIn ? 'success' : 'info',
      relatedId: ticketCode,
      adminTab: 'bookings',
    });

    if (normalizedEmail && normalizedEmail !== 'guest@example.com' && normalizedEmail !== 'walkin@hztms.et') {
      await notifyUser(normalizedEmail, {
        type: 'booking',
        title_en: isStaffWalkIn
          ? `Walk-in Ticket Confirmed (${ticketCode})`
          : `Booking Submitted (${ticketCode})`,
        title_am: isStaffWalkIn
          ? `በአካል ቲኬትዎ ተረጋግጧል (${ticketCode})`
          : `ቦታ ማስያዝዎ ቀርቧል (${ticketCode})`,
        message_en: isStaffWalkIn
          ? `Your walk-in booking for ${routeLabel} (${seatCount} seat(s), ETB ${totalPrice}) is confirmed.`
          : `Your booking for ${routeLabel} (${seatCount} seat(s), ETB ${totalPrice}) is pending approval.`,
        message_am: isStaffWalkIn
          ? `ለ${routeLabelAm} (${seatCount} መቀመጫ፣ ${totalPrice} ብር) በአካል ያስያዙት ቲኬት ተረጋግጧል።`
          : `ለ${routeLabelAm} (${seatCount} መቀመጫ፣ ${totalPrice} ብር) የቦታ ማስያዝ ጥያቄዎ ማረጋገጫ እየጠበቀ ነው።`,
        status: isStaffWalkIn ? 'success' : 'info',
        relatedId: ticketCode,
        link: '/dashboard',
      });
    }

    const populated = await Booking.findById(booking._id).populate('scheduleId');
    res.status(201).json(populated);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getBookings = async (req, res) => {
  try {
    const { q, status, type } = req.query;
    const list = await Booking.find()
      .populate({
        path: 'scheduleId',
        populate: { path: 'assignedDriverId', select: 'name phone licenseNumber email' },
      })
      .sort({ createdAt: -1 });

    let filtered = list;
    if (status && status !== 'ALL') {
      filtered = filtered.filter((b) => b.status === status);
    }
    if (type && type !== 'ALL') {
      filtered = filtered.filter((b) => b.bookingType === type);
    }
    if (q) {
      const term = q.trim().toLowerCase();
      filtered = filtered.filter((b) =>
        [b.ticketCode, b.paymentReference, b.chapaReference, b.passengerName, b.phone, b.userEmail, b.scheduleId?.to, b.scheduleId?.busId]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(term))
      );
    }

    res.json(filtered);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getTicketOfficerOverview = async (req, res) => {
  try {
    const todayStr = new Date().toISOString().slice(0, 10);
    const [bookings, schedules, drivers] = await Promise.all([
      Booking.find().populate('scheduleId').sort({ createdAt: -1 }),
      Schedule.find().populate('assignedDriverId', 'name phone licenseNumber email').sort({ createdAt: -1 }),
      User.find({ role: 'Driver', status: 'Active' }).select('name phone licenseNumber assignedBusId assignedRoute'),
    ]);

    const nonCancelled = bookings.filter((b) => b.status !== 'Cancelled');
    const confirmed = bookings.filter((b) => b.status === 'Confirmed');
    const walkIns = nonCancelled.filter((b) => b.bookingType === 'Walk-in');
    const online = nonCancelled.filter((b) => b.bookingType === 'Online');
    const pending = bookings.filter((b) => b.status === 'Pending');

    const dailyRevenue = confirmed
      .filter((b) => new Date(b.createdAt).toISOString().slice(0, 10) === todayStr || b.travelDate === todayStr)
      .reduce((sum, b) => sum + Number(b.totalPrice || 0), 0);

    const totalRevenue = confirmed.reduce((sum, b) => sum + Number(b.totalPrice || 0), 0);

    // Aggregate passengers list
    const passengerMap = new Map();
    for (const b of bookings) {
      const key = (b.userEmail && b.userEmail !== 'guest@example.com' && b.userEmail !== 'walkin@hztms.et')
        ? b.userEmail
        : `${b.passengerName}-${b.phone}`;
      if (!passengerMap.has(key)) {
        passengerMap.set(key, {
          name: b.passengerName,
          phone: b.phone,
          email: b.userEmail,
          bookingsCount: 0,
          totalSpent: 0,
          lastTravelDate: b.travelDate,
          tickets: [],
        });
      }
      const p = passengerMap.get(key);
      p.bookingsCount += 1;
      if (b.status !== 'Cancelled') p.totalSpent += Number(b.totalPrice || 0);
      if (b.ticketCode) p.tickets.push(b.ticketCode);
    }

    res.json({
      stats: {
        totalTicketsSold: confirmed.length,
        walkInPassengers: walkIns.length,
        onlineBookings: online.length,
        pendingBookings: pending.length,
        completedTransactions: confirmed.length,
        dailyRevenue,
        totalRevenue,
      },
      schedules,
      drivers,
      passengers: Array.from(passengerMap.values()),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getBookingReports = async (req, res) => {
  try {
    const period = req.query.period || 'daily'; // daily | weekly | monthly
    const now = new Date();
    const cutoff = new Date(now);
    if (period === 'daily') cutoff.setDate(now.getDate() - 1);
    else if (period === 'weekly') cutoff.setDate(now.getDate() - 7);
    else cutoff.setMonth(now.getMonth() - 1);

    const bookings = await Booking.find({ createdAt: { $gte: cutoff } })
      .populate('scheduleId')
      .sort({ createdAt: -1 });

    const confirmed = bookings.filter((b) => b.status === 'Confirmed');
    const cancelled = bookings.filter((b) => b.status === 'Cancelled');
    const walkIns = bookings.filter((b) => b.bookingType === 'Walk-in' && b.status !== 'Cancelled');
    const online = bookings.filter((b) => b.bookingType === 'Online' && b.status !== 'Cancelled');
    const revenue = confirmed.reduce((sum, b) => sum + Number(b.totalPrice || 0), 0);

    res.json({
      period,
      totalBookings: bookings.length,
      confirmedCount: confirmed.length,
      cancelledCount: cancelled.length,
      walkInCount: walkIns.length,
      onlineCount: online.length,
      revenue,
      bookings,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getMyBookings = async (req, res) => {
  try {
    const email = (req.user?.email || req.params.email || '').trim().toLowerCase();
    const emailRegex = new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');
    const query = req.user?._id
      ? { $or: [{ userId: req.user._id }, { userEmail: emailRegex }] }
      : { userEmail: emailRegex };
    const bookings = await Booking.find(query)
      .populate('scheduleId')
      .sort({ createdAt: -1 });
    res.json(bookings);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getTakenSeats = async (req, res) => {
  try {
    const { scheduleId } = req.params;
    const { date } = req.query;
    const query = {
      scheduleId,
      status: { $ne: 'Cancelled' },
      chapaStatus: { $nin: ['FAILED', 'CANCELLED'] },
      paymentStatus: { $nin: ['Failed', 'Cancelled'] },
    };
    if (date) {
      query.$or = [{ travelDate: date }, { travelDate: '' }, { travelDate: { $exists: false } }];
    }
    const bookings = await Booking.find(query).select('seatLabels seats');
    const takenLabels = [];
    let unlabelledCount = 0;
    for (const b of bookings) {
      if (Array.isArray(b.seatLabels) && b.seatLabels.length > 0) {
        takenLabels.push(...b.seatLabels);
      } else {
        unlabelledCount += b.seats || 0;
      }
    }
    res.json({ takenLabels: [...new Set(takenLabels)], unlabelledCount });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateBookingStatus = async (req, res) => {
  try {
    const booking = await Booking.findById(req.params.id).populate('scheduleId');
    if (!booking) return res.status(404).json({ message: 'Booking not found' });

    const { status, paymentStatus, paymentMethod, paymentReference, seatLabels, travelDate, note } = req.body;
    const prevStatus = booking.status;

    if (
      booking.paymentMethod === 'Chapa' &&
      booking.paymentStatus !== 'Paid' &&
      (status === 'Confirmed' || paymentStatus === 'Paid')
    ) {
      return res.status(400).json({
        message: 'Chapa bookings cannot be manually confirmed or marked Paid without Chapa verification. Use Verify Chapa Payment.',
      });
    }

    if (status) booking.status = status;
    if (paymentStatus) {
      booking.paymentStatus = paymentStatus;
    } else if (status === 'Confirmed' && (!booking.paymentStatus || booking.paymentStatus === 'Pending')) {
      booking.paymentStatus = 'Paid';
    }
    if (paymentMethod) booking.paymentMethod = paymentMethod;
    if (paymentReference !== undefined) booking.paymentReference = paymentReference;
    if (Array.isArray(seatLabels)) {
      booking.seatLabels = seatLabels;
      booking.seats = seatLabels.length || booking.seats;
      if (booking.scheduleId?.price) {
        booking.totalPrice = Number(booking.scheduleId.price) * booking.seats;
      }
    }
    if (travelDate && isValidDateString(travelDate)) booking.travelDate = travelDate;

    booking.auditLog.push({
      action: `Updated (${status || booking.status}, Payment: ${booking.paymentStatus})`,
      byName: req.user?.name || 'Staff',
      byEmail: req.user?.email || '',
      byRole: req.user?.role || 'Admin',
      note: note || '',
    });

    const saved = await booking.save();
    const refLabel = saved.ticketCode || saved.paymentReference || String(saved._id).slice(-6).toUpperCase();
    if (req.user) {
      await logActivity({
        userId: req.user._id,
        userEmail: req.user.email,
        userRole: req.user.role,
        category: 'Ticket',
        actionTitle_en: `Updated Booking ${refLabel} (${saved.status})`,
        actionTitle_am: `ቲኬት ተዘምኗል ${refLabel} (${saved.status})`,
        details_en: `Passenger: ${saved.passengerName} · Payment: ${saved.paymentStatus === 'Paid' ? 'PAID' : (saved.paymentStatus || 'UNPAID').toUpperCase()}`,
        status: saved.status,
        relatedId: refLabel,
      });
    }

    const routeLabel = booking.scheduleId
      ? `${booking.scheduleId.from || 'Hossana'} → ${booking.scheduleId.to}`
      : 'your trip';
    const routeLabelAm = booking.scheduleId
      ? `${booking.scheduleId.from_am || booking.scheduleId.from || 'ሆሳና'} → ${booking.scheduleId.to_am || booking.scheduleId.to}`
      : 'ጉዞዎ';

    if (status && status !== prevStatus && booking.userEmail && booking.userEmail !== 'guest@example.com' && booking.userEmail !== 'walkin@hztms.et') {
      if (status === 'Confirmed') {
        await notifyUser(booking.userEmail, {
          type: 'booking',
          title_en: `Booking Approved! (${refLabel})`,
          title_am: `ቦታ ማስያዝዎ ጸድቋል! (${refLabel})`,
          message_en: `Great news! Your booking ${refLabel} for ${routeLabel} (${booking.seats} seat(s)) has been confirmed.`,
          message_am: `መልካም ዜና! ለ${routeLabelAm} (${booking.seats} መቀመጫ) ያስያዙት ቲኬት ${refLabel} ጸድቋል።`,
          status: 'success',
          relatedId: refLabel,
          link: '/dashboard',
        });
      } else if (status === 'Cancelled') {
        await notifyUser(booking.userEmail, {
          type: 'booking',
          title_en: `Booking Cancelled (${refLabel})`,
          title_am: `ቦታ ማስያዝዎ ተሰርዟል (${refLabel})`,
          message_en: `Your booking ${refLabel} for ${routeLabel} was cancelled.`,
          message_am: `ለ${routeLabelAm} ያስያዙት ቲኬት ${refLabel} ተሰርዟል።`,
          status: 'rejected',
          relatedId: refLabel,
          link: '/dashboard',
        });
      }
    }

    res.json(saved);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const verifyBooking = async (req, res) => {
  try {
    const booking = await Booking.findOne({ ticketCode: req.params.code }).populate('scheduleId');
    if (!booking) {
      return res.status(404).json({ message: 'Ticket not found. Please check the code.' });
    }
    res.json(booking);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const initializeChapaPayment = async (req, res) => {
  let newlyCreatedDraftId = null;
  try {
    const {
      existingBookingId,
      scheduleId,
      passengerName,
      phone,
      seats,
      userEmail,
      seatLabels = [],
      travelDate = '',
      preferredPaymentMethods = [],
    } = req.body;

    let booking;
    let schedule;

    if (existingBookingId) {
      booking = await Booking.findById(existingBookingId).populate('scheduleId');
      if (!booking) {
        return res.status(404).json({ message: 'Booking not found.' });
      }
      const isOwner =
        (booking.userId && booking.userId.toString() === req.user._id.toString()) ||
        (booking.userEmail && booking.userEmail.toLowerCase() === String(req.user.email || '').toLowerCase());
      if (!isOwner && !['Admin', 'TicketOfficer'].includes(req.user?.role)) {
        return res.status(403).json({ message: 'You are not authorized to pay for this booking.' });
      }
      if (booking.paymentStatus === 'Paid' && booking.ticketCode) {
        return res.status(409).json({
          message: 'This booking has already been paid and ticket generated.',
          ticketCode: booking.ticketCode,
        });
      }

      schedule = booking.scheduleId;
      if (!schedule) {
        return res.status(404).json({ message: 'Associated schedule no longer exists.' });
      }
      if (schedule.status === 'Full' || schedule.status === 'Cancelled') {
        return res.status(400).json({ message: `This schedule is currently ${schedule.status}.` });
      }

      const todayStr = new Date().toISOString().slice(0, 10);
      if (booking.travelDate && booking.travelDate < todayStr) {
        return res.status(400).json({ message: 'Cannot pay for a past travel date.' });
      }

      const seatCheck = await checkSeatsAvailable({
        schedule,
        travelDate: booking.travelDate,
        seatLabels: booking.seatLabels,
        seatCount: booking.seats,
        excludeBookingId: booking._id,
      });
      if (!seatCheck.ok) {
        return res.status(409).json({ message: seatCheck.message });
      }

      booking.totalPrice = Number(schedule.price || 0) * Number(booking.seats || 1);
      booking.expectedAmountMinor = toChapaEtbIntegerAmount(booking.totalPrice);
      booking.paymentMethod = 'Chapa';
      booking.currency = 'ETB';
    } else {
      if (!scheduleId || !passengerName || !phone || !travelDate) {
        return res.status(400).json({ message: 'Schedule, Passenger Name, Phone Number, and Travel Date are all required.' });
      }
      if (!isValidLettersName(passengerName)) {
        return res.status(400).json({ message: 'Passenger Name must contain letters only (no numbers).' });
      }
      if (!isValidPhone(phone)) {
        return res.status(400).json({ message: 'Phone Number must be a valid numeric phone number.' });
      }
      if (!isValidDateString(travelDate)) {
        return res.status(400).json({ message: 'Please enter a valid Travel Date (YYYY-MM-DD).' });
      }

      const todayStr = new Date().toISOString().slice(0, 10);
      if (travelDate < todayStr) {
        return res.status(400).json({ message: 'Travel Date cannot be in the past.' });
      }

      schedule = await Schedule.findById(scheduleId);
      if (!schedule) {
        return res.status(404).json({ message: 'Schedule not found.' });
      }
      if (schedule.status === 'Full' || schedule.status === 'Cancelled') {
        return res.status(400).json({ message: `This schedule is currently ${schedule.status}.` });
      }

      const seatCount = Number(seats) || (Array.isArray(seatLabels) && seatLabels.length > 0 ? seatLabels.length : 1);
      if (!Number.isInteger(seatCount) || seatCount < 1 || seatCount > 10) {
        return res.status(400).json({ message: 'Seats must be between 1 and 10.' });
      }

      const seatCheck = await checkSeatsAvailable({
        schedule,
        travelDate,
        seatLabels,
        seatCount,
      });
      if (!seatCheck.ok) {
        return res.status(409).json({ message: seatCheck.message });
      }

      const totalPrice = Number(schedule.price || 0) * seatCount;
      const expectedAmountMinor = toChapaEtbIntegerAmount(totalPrice);
      const normalizedEmail = (userEmail || req.user?.email || 'guest@example.com').trim().toLowerCase();

      booking = await Booking.create({
        scheduleId,
        userId: req.user?._id,
        passengerName: passengerName.trim(),
        phone: phone.trim(),
        userEmail: normalizedEmail,
        seats: seatCount,
        seatLabels: Array.isArray(seatLabels) ? seatLabels : [],
        travelDate,
        paymentMethod: 'Chapa',
        paymentStatus: 'Pending',
        chapaStatus: 'PENDING',
        currency: 'ETB',
        expectedAmountMinor,
        totalPrice,
        bookingType: 'Online',
        status: 'Pending',
        auditLog: [
          {
            action: 'Online Booking Initiated (Awaiting Chapa Payment)',
            byName: req.user?.name || passengerName.trim(),
            byEmail: req.user?.email || normalizedEmail,
            byRole: req.user?.role || 'Passenger',
            note: `${seatCount} seat(s), ETB ${totalPrice}`,
          },
        ],
      });
      newlyCreatedDraftId = booking._id;
    }

    const merchantReference = generateMerchantReference();
    const idempotencyKey = crypto.randomUUID();
    const { callbackUrl, returnUrl } = getRequiredChapaUrls(merchantReference, req);

    const customerName = splitFullName(booking.passengerName);
    const emailForChapa =
      booking.userEmail && booking.userEmail !== 'guest@example.com'
        ? booking.userEmail
        : req.user?.email || '';

    const chapaInit = await initializeHostedPayment({
      amountEtb: booking.totalPrice,
      currency: 'ETB',
      merchantReference,
      idempotencyKey,
      customer: {
        ...customerName,
        email: emailForChapa,
        phone_number: booking.phone,
      },
      returnUrl,
      callbackUrl,
      preferredPaymentMethods,
    });

    booking.paymentReference = chapaInit.merchantReference;
    booking.chapaReference = chapaInit.chapaReference;
    booking.idempotencyKey = idempotencyKey;
    booking.checkoutUrl = chapaInit.checkoutUrl;
    booking.chapaStatus = 'PENDING';
    booking.paymentStatus = 'Pending';
    booking.status = 'Pending';
    booking.auditLog.push({
      action: 'Chapa Hosted Checkout Initialized',
      byName: req.user?.name || booking.passengerName,
      byEmail: req.user?.email || booking.userEmail,
      byRole: req.user?.role || 'Passenger',
      note: `Ref: ${chapaInit.merchantReference}, Idempotency: ${idempotencyKey}`,
    });
    await booking.save();

    return res.status(200).json({
      status: 'success',
      bookingId: booking._id,
      paymentReference: booking.paymentReference,
      chapaReference: booking.chapaReference,
      checkout_url: chapaInit.checkoutUrl,
      amount: booking.totalPrice,
      amountMinor: chapaInit.amountMinor,
      currency: 'ETB',
      data: {
        checkout_url: chapaInit.checkoutUrl,
        bookingId: booking._id,
        paymentReference: booking.paymentReference,
        chapaReference: booking.chapaReference,
        amount: booking.totalPrice,
        amountMinor: chapaInit.amountMinor,
        currency: 'ETB',
      },
    });
  } catch (error) {
    if (newlyCreatedDraftId) {
      await Booking.findByIdAndDelete(newlyCreatedDraftId).catch(() => {});
    }
    return res.status(500).json({ message: error.message || 'Failed to initialize Chapa payment.' });
  }
};

const verifyChapaPayment = async (req, res) => {
  try {
    const ref = String(req.params.paymentReference || '').trim();
    if (!ref) {
      return res.status(400).json({ message: 'Payment reference is required.' });
    }

    const booking = await Booking.findOne({
      $or: [{ paymentReference: ref }, { chapaReference: ref }],
    }).populate('scheduleId');

    if (!booking) {
      return res.status(404).json({ message: 'Booking for this payment reference was not found.' });
    }

    const isOwner =
      (booking.userId && booking.userId.toString() === req.user._id.toString()) ||
      (booking.userEmail && booking.userEmail.toLowerCase() === String(req.user.email || '').toLowerCase());
    if (!isOwner && !['Admin', 'TicketOfficer'].includes(req.user?.role)) {
      return res.status(403).json({
        message: 'You are not authorized to verify this payment.',
        diagnostic: {
          status: 403,
          source: 'HZTMS_OWNERSHIP_CHECK',
          reason: 'Authenticated user does not match the booking owner. Sign in with the same account used to create this booking.',
        },
      });
    }

    if (booking.paymentStatus === 'Paid' && booking.ticketCode) {
      return res.json({
        verified: true,
        outcome: 'ALREADY_PAID',
        chapaStatus: 'SUCCESS',
        message: 'Payment already verified and ticket generated.',
        booking,
      });
    }

    const verifyTargetRef = booking.paymentReference || ref;
    let verifyRes;
    try {
      verifyRes = await verifyPayment(verifyTargetRef);
    } catch (chapaErr) {
      // If paymentReference lookup fails on Chapa, try chapaReference once as fallback
      if (booking.chapaReference && booking.chapaReference !== verifyTargetRef) {
        try {
          verifyRes = await verifyPayment(booking.chapaReference);
        } catch (fallbackErr) {
          return res.status(fallbackErr.statusCode || 502).json({
            verified: false,
            outcome: booking.chapaStatus || 'PENDING',
            chapaStatus: booking.chapaStatus || 'PENDING',
            message: fallbackErr.message || 'Unable to verify payment with Chapa right now.',
            booking,
          });
        }
      } else {
        return res.status(chapaErr.statusCode || 502).json({
          verified: false,
          outcome: booking.chapaStatus || 'PENDING',
          chapaStatus: booking.chapaStatus || 'PENDING',
          message: chapaErr.message || 'Unable to verify payment with Chapa right now.',
          booking,
        });
      }
    }

    const result = await finalizeVerifiedBooking(booking, verifyRes, req.user);
    return res.status(result.outcome === 'MISMATCH' ? 400 : 200).json(result);
  } catch (error) {
    return res.status(500).json({ message: error.message || 'Failed to verify Chapa payment.' });
  }
};

const cancelChapaPayment = async (req, res) => {
  try {
    const ref = String(req.params.paymentReference || '').trim();
    if (!ref) {
      return res.status(400).json({ message: 'Payment reference is required.' });
    }

    const booking = await Booking.findOne({
      $or: [{ paymentReference: ref }, { chapaReference: ref }],
    }).populate('scheduleId');

    if (!booking) {
      return res.status(404).json({ message: 'Booking not found.' });
    }

    const isOwner =
      (booking.userId && booking.userId.toString() === req.user._id.toString()) ||
      (booking.userEmail && booking.userEmail.toLowerCase() === String(req.user.email || '').toLowerCase());
    if (!isOwner && !['Admin', 'TicketOfficer'].includes(req.user?.role)) {
      return res.status(403).json({ message: 'Unauthorized.' });
    }

    if (booking.paymentStatus === 'Paid' && booking.ticketCode) {
      return res.status(409).json({ message: 'Cannot cancel a booking that is already paid.', booking });
    }

    booking.chapaStatus = 'CANCELLED';
    booking.paymentStatus = 'Cancelled';
    booking.status = 'Cancelled';
    booking.auditLog.push({
      action: 'Chapa Payment Cancelled by Passenger',
      byName: req.user?.name || booking.passengerName,
      byEmail: req.user?.email || booking.userEmail,
      byRole: req.user?.role || 'Passenger',
      note: `Ref: ${booking.paymentReference}`,
    });
    await booking.save();

    return res.json({
      verified: false,
      outcome: 'CANCELLED',
      chapaStatus: 'CANCELLED',
      message: 'Pending Chapa payment cancelled. No ticket was generated.',
      booking,
    });
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
};

const chapaCallback = async (req, res) => {
  try {
    const payload = req.body?.data || req.body || {};
    const ref = String(payload.merchant_reference || payload.tx_ref || payload.chapa_reference || '').trim();
    if (!ref) {
      return res.status(200).json({ received: true, ignored: true });
    }

    const booking = await Booking.findOne({
      $or: [{ paymentReference: ref }, { chapaReference: ref }],
    });
    if (!booking) {
      return res.status(200).json({ received: true, bookingFound: false });
    }

    if (booking.paymentStatus === 'Paid' && booking.ticketCode) {
      return res.status(200).json({ received: true, alreadyPaid: true });
    }

    const verifyRes = await verifyPayment(booking.paymentReference || ref);
    await finalizeVerifiedBooking(booking, verifyRes, null);
    return res.status(200).json({ received: true, verified: true });
  } catch (error) {
    console.error('Chapa callback processing error:', error.message);
    return res.status(200).json({ received: true, error: error.message });
  }
};

module.exports = {
  createBooking,
  initializeChapaPayment,
  verifyChapaPayment,
  cancelChapaPayment,
  chapaCallback,
  finalizeVerifiedBooking,
  getBookings,
  getTicketOfficerOverview,
  getBookingReports,
  getMyBookings,
  getTakenSeats,
  updateBookingStatus,
  verifyBooking,
};
