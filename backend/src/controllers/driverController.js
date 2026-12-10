const TripAssignment = require('../models/TripAssignment');
const Booking = require('../models/Booking');
const Schedule = require('../models/Schedule');
const Route = require('../models/Route');
const Complaint = require('../models/Complaint');
const LostItem = require('../models/LostItem');
const FoundItem = require('../models/FoundItem');
const TripIncident = require('../models/TripIncident');
const Announcement = require('../models/Announcement');
const ActivityLog = require('../models/ActivityLog');
const User = require('../models/User');
const { notifyAdmin, notifyUser } = require('../services/notificationService');
const { logActivity } = require('../services/activityService');

const getDriverDashboard = async (req, res) => {
  try {
    const driver = req.user;
    const driverEmail = (driver.email || '').toLowerCase();

    const [
      assignedTrips,
      routes,
      myReports,
      myLostItems,
      myFoundItems,
      myIncidents,
      myScans,
      announcements,
    ] = await Promise.all([
      TripAssignment.find({ driverId: driver._id }).sort({ createdAt: -1 }),
      Route.find().sort({ createdAt: -1 }),
      Complaint.find({ userEmail: driverEmail }).sort({ createdAt: -1 }),
      LostItem.find({ userEmail: driverEmail }).sort({ createdAt: -1 }),
      FoundItem.find({ userEmail: driverEmail }).sort({ createdAt: -1 }),
      TripIncident.find({ driverId: driver._id }).sort({ createdAt: -1 }),
      ActivityLog.find({ userId: driver._id, category: 'Scan' }).sort({ createdAt: -1 }).limit(30),
      Announcement.find().sort({ createdAt: -1 }).limit(10),
    ]);

    const summary = {
      totalAssigned: assignedTrips.length,
      pendingAcceptance: assignedTrips.filter((t) => t.status === 'Pending Acceptance').length,
      accepted: assignedTrips.filter((t) => t.status === 'Accepted').length,
      active: assignedTrips.filter((t) => t.status === 'Active').length,
      completed: assignedTrips.filter((t) => t.status === 'Completed').length,
      declined: assignedTrips.filter((t) => t.status === 'Declined').length,
    };

    res.json({
      summary,
      assignedTrips,
      allRoutes: routes,
      myReports,
      myLostItems,
      myFoundItems,
      myIncidents,
      myScans,
      announcements,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const respondToTripAssignment = async (req, res) => {
  try {
    const assignment = await TripAssignment.findById(req.params.id);
    if (!assignment) {
      return res.status(404).json({ message: 'Assigned trip not found.' });
    }
    if (String(assignment.driverId) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Access denied. This trip is not assigned to you.' });
    }
    if (assignment.status === 'Cancelled' || assignment.status === 'Completed') {
      return res.status(400).json({ message: `Cannot respond to a ${assignment.status} trip.` });
    }

    const { response, declineReason = '' } = req.body;
    if (!['Accepted', 'Declined'].includes(response)) {
      return res.status(400).json({ message: 'Response must be either Accepted or Declined.' });
    }
    if (response === 'Declined' && !String(declineReason).trim()) {
      return res.status(400).json({ message: 'Please provide a reason when declining a trip.' });
    }

    assignment.driverResponse = response;
    assignment.status = response === 'Accepted' ? 'Accepted' : 'Declined';
    assignment.declineReason = response === 'Declined' ? String(declineReason).trim() : '';
    assignment.respondedAt = new Date();
    const saved = await assignment.save();

    await notifyAdmin({
      type: 'schedule',
      title_en: `Driver ${response} Trip (${saved.tripId})`,
      title_am: `ሹፌሩ ጉዞ ${response === 'Accepted' ? 'ተቀብሏል' : 'አልተቀበለም'} (${saved.tripId})`,
      message_en:
        response === 'Accepted'
          ? `${req.user.name} accepted trip ${saved.departureLocation} → ${saved.destination} on ${saved.travelDate}.`
          : `${req.user.name} declined trip ${saved.departureLocation} → ${saved.destination}. Reason: ${saved.declineReason}`,
      message_am:
        response === 'Accepted'
          ? `${req.user.name} ጉዞ ${saved.departureLocation} → ${saved.destination} ተቀብሏል።`
          : `${req.user.name} ጉዞውን አልተቀበለም። ምክንያት፡ ${saved.declineReason}`,
      status: response === 'Accepted' ? 'success' : 'warning',
      relatedId: saved._id.toString(),
      adminTab: 'drivers',
    });

    await logActivity({
      userId: req.user._id,
      userEmail: req.user.email,
      userRole: 'Driver',
      category: 'Trip',
      actionTitle_en: `Trip ${saved.tripId} ${response}`,
      actionTitle_am: `ጉዞ ${saved.tripId} ${response === 'Accepted' ? 'ተቀብለዋል' : 'አልተቀበሉም'}`,
      details_en: response === 'Declined' ? `Reason: ${saved.declineReason}` : `${saved.departureLocation} → ${saved.destination} (${saved.travelDate})`,
      status: saved.status,
      relatedId: saved.tripId,
    });

    res.json(saved);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const updateTripAssignmentProgress = async (req, res) => {
  try {
    const assignment = await TripAssignment.findById(req.params.id);
    if (!assignment) {
      return res.status(404).json({ message: 'Assigned trip not found.' });
    }
    if (String(assignment.driverId) !== String(req.user._id)) {
      return res.status(403).json({ message: 'Access denied. You may only update trips assigned to you.' });
    }

    const { action } = req.body;
    if (action === 'confirm_departure') {
      if (assignment.status !== 'Accepted') {
        return res.status(400).json({ message: 'You must accept the trip before confirming departure.' });
      }
      assignment.status = 'Active';
      assignment.departureConfirmedAt = new Date();
    } else if (action === 'confirm_arrival') {
      if (assignment.status !== 'Active') {
        return res.status(400).json({ message: 'Trip must be Active (departure confirmed) before confirming arrival.' });
      }
      assignment.status = 'Completed';
      assignment.arrivalConfirmedAt = new Date();
      assignment.completedAt = new Date();
    } else {
      return res.status(400).json({ message: 'Invalid action. Use confirm_departure or confirm_arrival.' });
    }

    const saved = await assignment.save();

    await notifyAdmin({
      type: 'schedule',
      title_en:
        saved.status === 'Active'
          ? `Departure Confirmed (${saved.tripId})`
          : `Arrival Confirmed — Completed (${saved.tripId})`,
      title_am:
        saved.status === 'Active'
          ? `መነሻ ተረጋግጧል (${saved.tripId})`
          : `መድረሻ ተረጋግጧል — ተጠናቋል (${saved.tripId})`,
      message_en: `Driver ${req.user.name} (${saved.busNumber}) updated ${saved.departureLocation} → ${saved.destination} to ${saved.status}.`,
      message_am: `ሹፌር ${req.user.name} (${saved.busNumber}) የ${saved.departureLocation} → ${saved.destination} ጉዞን ወደ ${saved.status} አዘምኗል።`,
      status: saved.status === 'Completed' ? 'success' : 'info',
      relatedId: saved._id.toString(),
      adminTab: 'drivers',
    });

    await logActivity({
      userId: req.user._id,
      userEmail: req.user.email,
      userRole: 'Driver',
      category: 'Trip',
      actionTitle_en: saved.status === 'Active' ? `Confirmed Departure (${saved.tripId})` : `Confirmed Arrival (${saved.tripId})`,
      actionTitle_am: saved.status === 'Active' ? `መነሻ ተረጋግጧል (${saved.tripId})` : `መድረሻ ተረጋግጧል (${saved.tripId})`,
      details_en: `${saved.departureLocation} → ${saved.destination} · Bus ${saved.busNumber}`,
      status: saved.status,
      relatedId: saved.tripId,
    });

    res.json(saved);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const reportTripIncident = async (req, res) => {
  try {
    const {
      tripAssignmentId,
      scheduleId,
      category,
      severity = 'Medium',
      incidentDate = '',
      location = '',
      description,
      evidenceUrl = '',
    } = req.body;

    if ((!tripAssignmentId && !scheduleId) || !category || !description) {
      return res.status(400).json({ message: 'Trip selection, incident category, and description are required.' });
    }

    let tripNumber = '';
    let busId = '';
    let routeLabel = '';
    let assignmentRef = null;
    let scheduleRef = null;

    if (tripAssignmentId) {
      const assignment = await TripAssignment.findById(tripAssignmentId);
      if (!assignment) return res.status(404).json({ message: 'Assigned trip not found.' });
      if (String(assignment.driverId) !== String(req.user._id)) {
        return res.status(403).json({ message: 'Access denied. You may only report incidents on trips assigned to you.' });
      }
      assignmentRef = assignment._id;
      tripNumber = assignment.tripId;
      busId = assignment.busNumber;
      routeLabel = `${assignment.departureLocation} → ${assignment.destination}`;
    } else if (scheduleId) {
      const schedule = await Schedule.findById(scheduleId);
      if (!schedule) return res.status(404).json({ message: 'Schedule not found.' });
      scheduleRef = schedule._id;
      tripNumber = schedule.tripNumber || `TRP-${schedule.busId}`;
      busId = schedule.busId;
      routeLabel = `${schedule.from || 'Hossana'} → ${schedule.to}`;
    }

    const incidentCode = `INC-${Math.floor(100000 + Math.random() * 900000)}`;
    const incident = await TripIncident.create({
      incidentCode,
      ...(assignmentRef ? { tripAssignmentId: assignmentRef } : {}),
      ...(scheduleRef ? { scheduleId: scheduleRef } : {}),
      tripNumber,
      busId,
      routeLabel,
      incidentDate: incidentDate || new Date().toISOString().slice(0, 10),
      evidenceUrl: evidenceUrl || '',
      driverId: req.user._id,
      driverName: req.user.name,
      driverEmail: req.user.email,
      category,
      severity,
      location: location.trim(),
      description: description.trim(),
    });

    await notifyAdmin({
      type: 'complaint',
      title_en: `Driver Incident [${severity}]: ${category} (${tripNumber || busId})`,
      title_am: `የሹፌር ክስተት ሪፖርት [${severity}]፡ ${category} (${tripNumber || busId})`,
      message_en: `${req.user.name} reported ${category} on ${routeLabel} (${tripNumber}): ${description.trim()}`,
      message_am: `ሹፌር ${req.user.name} በ${routeLabel} (${tripNumber}) ላይ ${category} ሪፖርት አድርጓል።`,
      status: ['High', 'Critical'].includes(severity) ? 'warning' : 'info',
      relatedId: incident._id.toString(),
      adminTab: 'drivers',
    });

    const complaintOfficers = await User.find({ role: 'ComplaintOfficer', status: 'Active' }).select('email');
    for (const off of complaintOfficers) {
      await notifyUser(off.email, {
        type: 'complaint',
        title_en: `Trip Incident (${incidentCode}): ${category}`,
        title_am: `የጉዞ ክስተት (${incidentCode})፡ ${category}`,
        message_en: `${routeLabel} (${busId}) by ${req.user.name} — ${description.trim()}`,
        message_am: `${routeLabel} (${busId}) በ${req.user.name}`,
        status: 'warning',
        relatedId: incident._id.toString(),
        link: '/complaint-officer-dashboard',
      });
    }

    await logActivity({
      userId: req.user._id,
      userEmail: req.user.email,
      userRole: 'Driver',
      category: 'Incident',
      actionTitle_en: `Reported Incident ${incidentCode}: ${category}`,
      actionTitle_am: `ክስተት ሪፖርት ተደርጓል ${incidentCode}: ${category}`,
      details_en: `${routeLabel} (${busId}) — ${description.trim()}`,
      status: incident.status,
      relatedId: incidentCode,
    });

    res.status(201).json(incident);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

function parseQrPayload(rawQr, explicitCode) {
  const result = {
    ticketCode: String(explicitCode || '').trim(),
    passengerName: '',
    travelDate: '',
    transactionId: '',
  };
  const raw = String(rawQr || '').trim();
  if (!raw) return result;

  if (raw.startsWith('{')) {
    try {
      const parsed = JSON.parse(raw);
      result.ticketCode = String(parsed.ticketCode || parsed.code || result.ticketCode).trim();
      result.passengerName = String(parsed.passengerName || parsed.name || '').trim();
      result.travelDate = String(parsed.travelDate || parsed.date || '').trim();
      result.transactionId = String(parsed.transactionId || '').trim();
      return result;
    } catch {
      // fall through
    }
  }

  if (raw.includes('|')) {
    const parts = raw.split('|').map((p) => p.trim());
    if (parts[0].toUpperCase() === 'HZTMS' && parts[1]) {
      result.ticketCode = parts[1];
      if (parts.length >= 5) {
        if (/^TXN-/i.test(parts[2])) {
          result.transactionId = parts[2];
          result.passengerName = parts[3] || '';
          result.travelDate = parts[4] || '';
        } else {
          result.passengerName = parts[2] || '';
          result.travelDate = parts[4] || '';
        }
      } else if (parts.length >= 3) {
        result.passengerName = parts[2] || '';
      }
    } else {
      result.ticketCode = parts[0];
    }
    return result;
  }

  result.ticketCode = raw;
  return result;
}

const scanAndVerifyTicket = async (req, res) => {
  try {
    const { qrData = '', ticketCode = '' } = req.body;
    const parsed = parseQrPayload(qrData, ticketCode);

    if (!parsed.ticketCode) {
      return res.status(400).json({ message: 'No QR code or Ticket ID detected.' });
    }

    const escaped = parsed.ticketCode.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const regex = new RegExp(`^${escaped}$`, 'i');
    const booking = await Booking.findOne({
      $or: [{ ticketCode: regex }, { transactionId: regex }],
    }).populate('scheduleId');

    if (!booking) {
      await logActivity({
        userId: req.user._id,
        userEmail: req.user.email,
        userRole: 'Driver',
        category: 'Scan',
        actionTitle_en: `Ticket Scan Failed (Invalid): ${parsed.ticketCode}`,
        actionTitle_am: `የቲኬት ፍተሻ አልተሳካም (ልክ ያልሆነ)፡ ${parsed.ticketCode}`,
        details_en: 'Ticket ID does not exist in database.',
        status: 'Invalid',
        relatedId: parsed.ticketCode,
      });
      return res.json({
        verificationStatus: 'Invalid',
        valid: false,
        reason: 'Ticket not found in database. This ticket is invalid or unrecognized.',
        scannedCode: parsed.ticketCode,
        scannedAt: new Date(),
      });
    }

    if (
      parsed.passengerName &&
      booking.passengerName &&
      parsed.passengerName.toLowerCase() !== booking.passengerName.trim().toLowerCase()
    ) {
      booking.scanHistory.push({
        driverId: req.user._id,
        driverName: req.user.name,
        result: 'Invalid',
        reason: 'QR passenger name mismatch',
      });
      await booking.save();
      await logActivity({
        userId: req.user._id,
        userEmail: req.user.email,
        userRole: 'Driver',
        category: 'Scan',
        actionTitle_en: `Ticket Scan Rejected (Invalid Mismatch): ${booking.ticketCode}`,
        actionTitle_am: `ቲኬት ተቀባይነት አላገኘም (የተሳፋሪ ስም አይዛመድም)፡ ${booking.ticketCode}`,
        details_en: 'QR code passenger name does not match database record.',
        status: 'Invalid',
        relatedId: booking.ticketCode,
      });
      return res.json({
        verificationStatus: 'Invalid',
        valid: false,
        reason: 'QR code information does not match the database record (Passenger Name mismatch).',
        ticket: booking,
        scannedAt: new Date(),
      });
    }

    if (
      parsed.travelDate &&
      booking.travelDate &&
      parsed.travelDate !== booking.travelDate.trim()
    ) {
      booking.scanHistory.push({
        driverId: req.user._id,
        driverName: req.user.name,
        result: 'Invalid',
        reason: 'QR travel date mismatch',
      });
      await booking.save();
      return res.json({
        verificationStatus: 'Invalid',
        valid: false,
        reason: 'QR code travel date does not match the database record.',
        ticket: booking,
        scannedAt: new Date(),
      });
    }

    if (booking.status === 'Cancelled') {
      booking.scanHistory.push({
        driverId: req.user._id,
        driverName: req.user.name,
        result: 'Cancelled',
        reason: 'Ticket was cancelled',
      });
      await booking.save();
      await logActivity({
        userId: req.user._id,
        userEmail: req.user.email,
        userRole: 'Driver',
        category: 'Scan',
        actionTitle_en: `Scanned Cancelled Ticket: ${booking.ticketCode}`,
        actionTitle_am: `የተሰረዘ ቲኬት ተፈትሿል፡ ${booking.ticketCode}`,
        details_en: `${booking.passengerName} — Ticket is Cancelled.`,
        status: 'Cancelled',
        relatedId: booking.ticketCode,
      });
      return res.json({
        verificationStatus: 'Cancelled',
        valid: false,
        reason: 'This ticket has been cancelled and cannot be used for travel.',
        ticket: booking,
        scannedAt: new Date(),
      });
    }

    if (booking.isUsed) {
      booking.scanHistory.push({
        driverId: req.user._id,
        driverName: req.user.name,
        result: 'Already Used',
        reason: `Previously used at ${booking.usedAt ? new Date(booking.usedAt).toISOString() : 'unknown time'}`,
      });
      await booking.save();
      await logActivity({
        userId: req.user._id,
        userEmail: req.user.email,
        userRole: 'Driver',
        category: 'Scan',
        actionTitle_en: `Duplicate Scan Blocked (Already Used): ${booking.ticketCode}`,
        actionTitle_am: `ድጋሚ የተነበበ ቲኬት ታግዷል (ቀድሞ ጥቅም ላይ ውሏል)፡ ${booking.ticketCode}`,
        details_en: `${booking.passengerName} — Already scanned on ${booking.usedAt ? new Date(booking.usedAt).toLocaleString() : 'earlier'}.`,
        status: 'Already Used',
        relatedId: booking.ticketCode,
      });
      return res.json({
        verificationStatus: 'Already Used',
        valid: false,
        reason: `This ticket has ALREADY been used on ${booking.usedAt ? new Date(booking.usedAt).toLocaleString() : 'an earlier scan'} (verified by ${booking.verifiedByDriverName || 'driver'}).`,
        ticket: booking,
        scannedAt: new Date(),
      });
    }

    booking.isUsed = true;
    booking.usedAt = new Date();
    booking.verifiedByDriverId = req.user._id;
    booking.verifiedByDriverName = req.user.name;
    booking.scanHistory.push({
      driverId: req.user._id,
      driverName: req.user.name,
      result: 'Valid',
      reason: 'Genuine ticket verified via camera/scanner',
    });
    booking.auditLog.push({
      action: 'Scanned & Verified by Driver',
      byName: req.user.name,
      byEmail: req.user.email,
      byRole: 'Driver',
      note: 'Ticket marked as used on boarding',
    });
    const saved = await booking.save();

    await logActivity({
      userId: req.user._id,
      userEmail: req.user.email,
      userRole: 'Driver',
      category: 'Scan',
      actionTitle_en: `Verified Valid Ticket: ${saved.ticketCode}`,
      actionTitle_am: `ትክክለኛ ቲኬት ተረጋግጧል፡ ${saved.ticketCode}`,
      details_en: `${saved.passengerName} · ${saved.scheduleId?.from || 'Hossana'} → ${saved.scheduleId?.to || ''} · Payment: ${saved.paymentStatus === 'Paid' ? 'PAID' : 'UNPAID'}`,
      status: 'Valid',
      relatedId: saved.ticketCode,
    });

    return res.json({
      verificationStatus: 'Valid',
      valid: true,
      reason: 'Ticket verified against database! Marked as used to prevent duplicate boarding.',
      ticket: saved,
      scannedAt: saved.usedAt,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = {
  getDriverDashboard,
  respondToTripAssignment,
  updateTripAssignmentProgress,
  reportTripIncident,
  scanAndVerifyTicket,
};
