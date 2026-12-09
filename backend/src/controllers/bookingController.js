const Booking = require('../models/Booking');
const Schedule = require('../models/Schedule');
const User = require('../models/User');
const { generateCode } = require('../utils/generateCode');
const { notifyAdmin, notifyUser } = require('../services/notificationService');
const { isValidLettersName, isValidPhone, isValidDateString } = require('../utils/validators');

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

    const seatCount = Number(seats) || (Array.isArray(seatLabels) && seatLabels.length > 0 ? seatLabels.length : 1);
    if (!Number.isInteger(seatCount) || seatCount < 1 || seatCount > 10) {
      return res.status(400).json({ message: 'Seats must be between 1 and 10.' });
    }

    const totalPrice = Number(schedule.price || 0) * seatCount;
    const ticketCode = generateCode();
    const initialStatus = isStaffWalkIn ? 'Confirmed' : 'Pending';
    const finalPaymentStatus = paymentStatus || (isStaffWalkIn ? 'Paid' : 'Pending');
    const normalizedEmail = (userEmail || req.user?.email || 'guest@example.com').trim().toLowerCase();

    const booking = await Booking.create({
      ticketCode,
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
        [b.ticketCode, b.passengerName, b.phone, b.userEmail, b.scheduleId?.to, b.scheduleId?.busId]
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
      p.tickets.push(b.ticketCode);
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
    const email = (req.params.email || '').trim().toLowerCase();
    const bookings = await Booking.find({
      userEmail: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    })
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
    const query = { scheduleId, status: { $ne: 'Cancelled' } };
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

    if (status) booking.status = status;
    if (paymentStatus) booking.paymentStatus = paymentStatus;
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
          title_en: `Booking Approved! (${booking.ticketCode})`,
          title_am: `ቦታ ማስያዝዎ ጸድቋል! (${booking.ticketCode})`,
          message_en: `Great news! Your booking ${booking.ticketCode} for ${routeLabel} (${booking.seats} seat(s)) has been confirmed.`,
          message_am: `መልካም ዜና! ለ${routeLabelAm} (${booking.seats} መቀመጫ) ያስያዙት ቲኬት ${booking.ticketCode} ጸድቋል።`,
          status: 'success',
          relatedId: booking.ticketCode,
          link: '/dashboard',
        });
      } else if (status === 'Cancelled') {
        await notifyUser(booking.userEmail, {
          type: 'booking',
          title_en: `Booking Cancelled (${booking.ticketCode})`,
          title_am: `ቦታ ማስያዝዎ ተሰርዟል (${booking.ticketCode})`,
          message_en: `Your booking ${booking.ticketCode} for ${routeLabel} was cancelled.`,
          message_am: `ለ${routeLabelAm} ያስያዙት ቲኬት ${booking.ticketCode} ተሰርዟል።`,
          status: 'rejected',
          relatedId: booking.ticketCode,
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

module.exports = {
  createBooking,
  getBookings,
  getTicketOfficerOverview,
  getBookingReports,
  getMyBookings,
  getTakenSeats,
  updateBookingStatus,
  verifyBooking,
};
