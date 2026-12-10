const TripAssignment = require('../models/TripAssignment');
const TripIncident = require('../models/TripIncident');
const User = require('../models/User');
const { notifyUser } = require('../services/notificationService');

async function generateUniqueTripId() {
  for (let i = 0; i < 8; i++) {
    const code = `TRP-${Math.floor(100000 + Math.random() * 900000)}`;
    const exists = await TripAssignment.findOne({ tripId: code }).select('_id');
    if (!exists) return code;
  }
  return `TRP-${Date.now().toString().slice(-6)}`;
}

const getTripAssignments = async (req, res) => {
  try {
    const assignments = await TripAssignment.find()
      .populate('driverId', 'name email phone licenseNumber status')
      .sort({ createdAt: -1 });
    res.json(assignments);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const createTripAssignment = async (req, res) => {
  try {
    const {
      driverId,
      departureLocation,
      destination,
      travelDate,
      departureTime,
      busNumber,
      busType = 'Standard',
      passengerCount,
      instructions = '',
    } = req.body;

    if (!driverId || !departureLocation || !destination || !travelDate || !departureTime || !busNumber) {
      return res.status(400).json({
        message: 'Driver, Departure Location, Destination, Travel Date, Departure Time, and Bus Number are required.',
      });
    }

    const countNum = Number(passengerCount);
    if (!Number.isInteger(countNum) || countNum < 1) {
      return res.status(400).json({ message: 'Passenger Count must be at least 1.' });
    }

    const driver = await User.findOne({ _id: driverId, role: 'Driver' }).select('name email phone licenseNumber status');
    if (!driver) {
      return res.status(404).json({ message: 'Selected registered Driver not found.' });
    }

    const tripId = await generateUniqueTripId();
    const assignment = await TripAssignment.create({
      tripId,
      driverId: driver._id,
      driverName: driver.name,
      driverEmail: driver.email,
      departureLocation: departureLocation.trim(),
      destination: destination.trim(),
      travelDate: travelDate.trim(),
      departureTime: departureTime.trim(),
      busNumber: busNumber.trim(),
      busType: (busType || 'Standard').trim(),
      passengerCount: countNum,
      instructions: (instructions || '').trim(),
      driverResponse: 'Pending',
      status: 'Pending Acceptance',
      assignedBy: req.user?.name || 'Admin',
    });

    await notifyUser(driver.email, {
      type: 'schedule',
      title_en: `New Trip Assigned (${tripId}): ${assignment.departureLocation} → ${assignment.destination}`,
      title_am: `አዲስ የጉዞ ምደባ (${tripId})፡ ${assignment.departureLocation} → ${assignment.destination}`,
      message_en: `Date: ${assignment.travelDate} at ${assignment.departureTime} · Bus: ${assignment.busNumber} (${assignment.busType}) · Passengers: ${assignment.passengerCount}. Please accept or decline in Assigned Trips.`,
      message_am: `ቀን፡ ${assignment.travelDate} ${assignment.departureTime} · አውቶቡስ፡ ${assignment.busNumber} · ተሳፋሪዎች፡ ${assignment.passengerCount}። እባክዎ ይቀበሉ ወይም ይመልሱ።`,
      status: 'info',
      relatedId: assignment._id.toString(),
      link: '/driver-dashboard',
    });

    const populated = await TripAssignment.findById(assignment._id)
      .populate('driverId', 'name email phone licenseNumber status');
    res.status(201).json(populated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const updateTripAssignment = async (req, res) => {
  try {
    const existing = await TripAssignment.findById(req.params.id);
    if (!existing) {
      return res.status(404).json({ message: 'Trip assignment not found.' });
    }

    const {
      driverId,
      departureLocation,
      destination,
      travelDate,
      departureTime,
      busNumber,
      busType,
      passengerCount,
      instructions,
      status,
    } = req.body;

    const prevDriverEmail = existing.driverEmail;
    let targetDriverEmail = existing.driverEmail;

    if (driverId && String(driverId) !== String(existing.driverId)) {
      const newDriver = await User.findOne({ _id: driverId, role: 'Driver' }).select('name email');
      if (!newDriver) return res.status(404).json({ message: 'Selected Driver not found.' });
      existing.driverId = newDriver._id;
      existing.driverName = newDriver.name;
      existing.driverEmail = newDriver.email;
      existing.driverResponse = 'Pending';
      existing.declineReason = '';
      existing.status = 'Pending Acceptance';
      targetDriverEmail = newDriver.email;
    }

    if (departureLocation !== undefined) existing.departureLocation = departureLocation.trim();
    if (destination !== undefined) existing.destination = destination.trim();
    if (travelDate !== undefined) existing.travelDate = travelDate.trim();
    if (departureTime !== undefined) existing.departureTime = departureTime.trim();
    if (busNumber !== undefined) existing.busNumber = busNumber.trim();
    if (busType !== undefined) existing.busType = busType.trim();
    if (passengerCount !== undefined) {
      const n = Number(passengerCount);
      if (!Number.isInteger(n) || n < 1) {
        return res.status(400).json({ message: 'Passenger Count must be at least 1.' });
      }
      existing.passengerCount = n;
    }
    if (instructions !== undefined) existing.instructions = instructions.trim();
    if (status !== undefined) existing.status = status;

    const saved = await existing.save();
    const isCancelled = saved.status === 'Cancelled';

    if (targetDriverEmail) {
      await notifyUser(targetDriverEmail, {
        type: 'schedule',
        title_en: isCancelled
          ? `Trip Assignment Cancelled (${saved.tripId})`
          : `Trip Assignment Updated (${saved.tripId})`,
        title_am: isCancelled
          ? `የጉዞ ምደባ ተሰርዟል (${saved.tripId})`
          : `የጉዞ ምደባ ተዘምኗል (${saved.tripId})`,
        message_en: isCancelled
          ? `Your assigned trip ${saved.departureLocation} → ${saved.destination} on ${saved.travelDate} was cancelled by Admin.`
          : `Updated trip details: ${saved.departureLocation} → ${saved.destination} on ${saved.travelDate} (${saved.departureTime}), Bus ${saved.busNumber}.`,
        message_am: isCancelled
          ? `ለ${saved.travelDate} የነበረው ${saved.departureLocation} → ${saved.destination} ጉዞ ተሰርዟል።`
          : `የተዘመነ ጉዞ፡ ${saved.departureLocation} → ${saved.destination} (${saved.travelDate} ${saved.departureTime})።`,
        status: isCancelled ? 'rejected' : 'info',
        relatedId: saved._id.toString(),
        link: '/driver-dashboard',
      });
    }

    if (prevDriverEmail && prevDriverEmail !== targetDriverEmail) {
      await notifyUser(prevDriverEmail, {
        type: 'schedule',
        title_en: `Trip Reassigned (${saved.tripId})`,
        title_am: `ጉዞው ለሌላ ሹፌር ተላልፏል (${saved.tripId})`,
        message_en: `Trip ${saved.departureLocation} → ${saved.destination} (${saved.travelDate}) was reassigned to another driver.`,
        message_am: `ጉዞ ${saved.departureLocation} → ${saved.destination} ለሌላ ሹፌር ተመድቧል።`,
        status: 'info',
        relatedId: saved._id.toString(),
        link: '/driver-dashboard',
      });
    }

    const populated = await TripAssignment.findById(saved._id)
      .populate('driverId', 'name email phone licenseNumber status');
    res.json(populated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getAdminDriverIncidents = async (req, res) => {
  try {
    const incidents = await TripIncident.find().sort({ createdAt: -1 });
    res.json(incidents);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const updateAdminDriverIncident = async (req, res) => {
  try {
    const { status, adminNote } = req.body;
    const inc = await TripIncident.findById(req.params.id);
    if (!inc) return res.status(404).json({ message: 'Incident not found' });

    if (status) inc.status = status;
    if (adminNote !== undefined) inc.adminNote = adminNote;
    await inc.save();

    if (inc.driverEmail) {
      await notifyUser(inc.driverEmail, {
        type: 'complaint',
        title_en: `Incident Update (${inc.incidentCode}): ${inc.status}`,
        title_am: `የክስተት ሪፖርት ሁኔታ (${inc.incidentCode})፡ ${inc.status}`,
        message_en: inc.adminNote
          ? `Status: ${inc.status}. Admin Note: ${inc.adminNote}`
          : `Your incident report ${inc.incidentCode} status is now ${inc.status}.`,
        message_am: inc.adminNote
          ? `ሁኔታ፡ ${inc.status}። ማስታወሻ፡ ${inc.adminNote}`
          : `የክስተት ሪፖርትዎ ${inc.incidentCode} አሁን ${inc.status} ላይ ነው።`,
        status: inc.status === 'Resolved' ? 'success' : 'info',
        relatedId: inc._id.toString(),
        link: '/driver-dashboard',
      });
    }

    res.json(inc);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = {
  getTripAssignments,
  createTripAssignment,
  updateTripAssignment,
  getAdminDriverIncidents,
  updateAdminDriverIncident,
};
