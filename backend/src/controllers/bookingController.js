const Booking = require('../models/Booking');
const Schedule = require('../models/Schedule');
const { generateCode } = require('../utils/generateCode');
const { notifyAdmin, notifyUser } = require('../services/notificationService');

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
      bookingType = 'Online',
      servedBy = '',
    } = req.body;

    if (!scheduleId || !passengerName || !phone) {
      return res.status(400).json({ message: 'Missing required booking fields' });
    }

    const schedule = await Schedule.findById(scheduleId);
    if (!schedule) {
      return res.status(404).json({ message: 'Schedule not found' });
    }

    const seatCount = Number(seats) || (Array.isArray(seatLabels) && seatLabels.length > 0 ? seatLabels.length : 1);
    const totalPrice = Number(schedule.price || 0) * seatCount;
    const ticketCode = generateCode();
    const isWalkIn = bookingType === 'Walk-in';
    const initialStatus = isWalkIn ? 'Confirmed' : 'Pending';
    const normalizedEmail = (userEmail || 'guest@example.com').trim().toLowerCase();

    const booking = await Booking.create({
      ticketCode,
      scheduleId,
      passengerName,
      phone,
      userEmail: normalizedEmail,
      seats: seatCount,
      seatLabels: Array.isArray(seatLabels) ? seatLabels : [],
      travelDate,
      paymentMethod,
      totalPrice,
      bookingType: isWalkIn ? 'Walk-in' : 'Online',
      servedBy,
      status: initialStatus,
    });

    const routeLabel = `${schedule.from || 'Hossana'} → ${schedule.to}`;
    const routeLabelAm = `${schedule.from_am || schedule.from || 'ሆሳና'} → ${schedule.to_am || schedule.to}`;

    await notifyAdmin({
      type: 'booking',
      title_en: isWalkIn
        ? `Walk-in Ticket Issued: ${ticketCode}`
        : `New Booking Request: ${ticketCode}`,
      title_am: isWalkIn
        ? `በአካል ቲኬት ተሰጥቷል፡ ${ticketCode}`
        : `አዲስ የቦታ ማስያዣ ጥያቄ፡ ${ticketCode}`,
      message_en: `${passengerName} (${phone}) booked ${seatCount} seat(s) on ${routeLabel} (${schedule.busId}).${servedBy ? ` Counter officer: ${servedBy}.` : ''}`,
      message_am: `${passengerName} (${phone}) በ${routeLabelAm} (${schedule.busId}) ${seatCount} መቀመጫ(ዎች) አስይዟል።`,
      status: isWalkIn ? 'success' : 'info',
      relatedId: ticketCode,
      adminTab: 'bookings',
    });

    if (normalizedEmail && normalizedEmail !== 'guest@example.com') {
      await notifyUser(normalizedEmail, {
        type: 'booking',
        title_en: isWalkIn
          ? `Walk-in Ticket Confirmed (${ticketCode})`
          : `Booking Submitted (${ticketCode})`,
        title_am: isWalkIn
          ? `በአካል ቲኬትዎ ተረጋግጧል (${ticketCode})`
          : `ቦታ ማስያዝዎ ቀርቧል (${ticketCode})`,
        message_en: isWalkIn
          ? `Your walk-in booking for ${routeLabel} (${seatCount} seat(s), ETB ${totalPrice}) is confirmed.`
          : `Your booking for ${routeLabel} (${seatCount} seat(s), ETB ${totalPrice}) is pending admin approval.`,
        message_am: isWalkIn
          ? `ለ${routeLabelAm} (${seatCount} መቀመጫ፣ ${totalPrice} ብር) በአካል ያስያዙት ቲኬት ተረጋግጧል።`
          : `ለ${routeLabelAm} (${seatCount} መቀመጫ፣ ${totalPrice} ብር) የቦታ ማስያዝ ጥያቄዎ የአስተዳዳሪ ማረጋገጫ እየጠበቀ ነው።`,
        status: isWalkIn ? 'success' : 'info',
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
    res.json(await Booking.find().populate('scheduleId').sort({ createdAt: -1 }));
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getMyBookings = async (req, res) => {
  try {
    const email = (req.params.email || '').trim().toLowerCase();
    const bookings = await Booking.find({ userEmail: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i') })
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

    const { status } = req.body;
    booking.status = status;
    const saved = await booking.save();

    const routeLabel = booking.scheduleId
      ? `${booking.scheduleId.from || 'Hossana'} → ${booking.scheduleId.to}`
      : 'your trip';
    const routeLabelAm = booking.scheduleId
      ? `${booking.scheduleId.from_am || booking.scheduleId.from || 'ሆሳና'} → ${booking.scheduleId.to_am || booking.scheduleId.to}`
      : 'ጉዞዎ';

    if (booking.userEmail && booking.userEmail !== 'guest@example.com') {
      if (status === 'Confirmed') {
        await notifyUser(booking.userEmail, {
          type: 'booking',
          title_en: `Booking Approved! (${booking.ticketCode})`,
          title_am: `ቦታ ማስያዝዎ ጸድቋል! (${booking.ticketCode})`,
          message_en: `Great news! Your booking ${booking.ticketCode} for ${routeLabel} (${booking.seats} seat(s)) has been approved by Admin. You can view your ticket in your Dashboard.`,
          message_am: `መልካም ዜና! ለ${routeLabelAm} (${booking.seats} መቀመጫ) ያስያዙት ቲኬት ${booking.ticketCode} በአስተዳዳሪው ጸድቋል።`,
          status: 'success',
          relatedId: booking.ticketCode,
          link: '/dashboard',
        });
      } else if (status === 'Cancelled') {
        await notifyUser(booking.userEmail, {
          type: 'booking',
          title_en: `Booking Rejected / Cancelled (${booking.ticketCode})`,
          title_am: `ቦታ ማስያዝዎ ተሰርዟል / አልተቀበለም (${booking.ticketCode})`,
          message_en: `Your booking ${booking.ticketCode} for ${routeLabel} was rejected or cancelled by Admin. Please contact support or try another schedule.`,
          message_am: `ለ${routeLabelAm} ያስያዙት ቲኬት ${booking.ticketCode} በአስተዳዳሪው ተሰርዟል። እባክዎ ድጋፍን ያግኙ ወይም ሌላ መርሃ ግብር ይምረጡ።`,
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
  getMyBookings,
  getTakenSeats,
  updateBookingStatus,
  verifyBooking,
};
