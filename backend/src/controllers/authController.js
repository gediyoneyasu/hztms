const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const User = require('../models/User');
const Booking = require('../models/Booking');
const Complaint = require('../models/Complaint');
const LostItem = require('../models/LostItem');
const FoundItem = require('../models/FoundItem');
const TripAssignment = require('../models/TripAssignment');
const TripIncident = require('../models/TripIncident');
const Message = require('../models/Message');
const ActivityLog = require('../models/ActivityLog');
const DriverInvitation = require('../models/DriverInvitation');
const { notifyAdmin } = require('../services/notificationService');
const { logActivity } = require('../services/activityService');
const { sendEmail, getClientBaseUrl } = require('../services/emailService');
const { isValidLettersName, isValidPhone, normalizeText } = require('../utils/validators');

const generateToken = (id) => {
  return jwt.sign({ id }, process.env.JWT_SECRET, { expiresIn: '30d' });
};

function sanitizeUser(user) {
  return {
    _id: user._id,
    name: user.name,
    username: user.username || '',
    email: user.email,
    role: user.role,
    phone: user.phone || '',
    licenseNumber: user.licenseNumber || '',
    address: user.address || '',
    assignedBusId: user.assignedBusId || '',
    assignedRoute: user.assignedRoute || '',
    status: user.status || 'Active',
    isVerified: user.isVerified !== false,
    mustChangePassword: Boolean(user.mustChangePassword),
  };
}

const registerUser = async (req, res) => {
  const { name, email, password, phone = '', username = '' } = req.body;
  try {
    if (req.body.role && req.body.role !== 'Passenger') {
      return res.status(403).json({ message: 'Public registration is restricted to Passengers only.' });
    }
    if (!name || !email || !password) {
      return res.status(400).json({ message: 'Name, email, and password are required' });
    }
    if (!isValidLettersName(name)) {
      return res.status(400).json({ message: 'Full name must contain letters only (no numbers).' });
    }
    if (phone && !isValidPhone(phone)) {
      return res.status(400).json({ message: 'Please enter a valid numeric phone number.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const userExists = await User.findOne({ email: normalizedEmail });
    if (userExists) return res.status(400).json({ message: 'User already exists with this email' });

    const cleanUsername = username.trim().toLowerCase();
    if (cleanUsername) {
      const unameExists = await User.findOne({ username: cleanUsername });
      if (unameExists) return res.status(400).json({ message: 'Username is already taken.' });
    }

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const user = await User.create({
      name: name.trim(),
      ...(cleanUsername ? { username: cleanUsername } : {}),
      email: normalizedEmail,
      password: hashedPassword,
      phone: phone.trim(),
      role: 'Passenger',
      status: 'Active',
      isVerified: true,
    });

    await notifyAdmin({
      type: 'user',
      title_en: `New Passenger Registered: ${user.name}`,
      title_am: `አዲስ ተሳፋሪ ተመዝግቧል፡ ${user.name}`,
      message_en: `${user.name} (${user.email}) registered as Passenger.`,
      message_am: `${user.name} (${user.email}) እንደ ተሳፋሪ ተመዝግቧል።`,
      status: 'info',
      relatedId: user._id.toString(),
      adminTab: 'users',
    });

    res.status(201).json({
      ...sanitizeUser(user),
      token: generateToken(user._id),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const loginUser = async (req, res) => {
  const { email, username, password } = req.body;
  try {
    const identifier = String(email || username || '').trim().toLowerCase();
    if (!identifier || !password) {
      return res.status(400).json({ message: 'Email/Username and password are required' });
    }

    const user = await User.findOne({
      $or: [{ email: identifier }, { username: identifier }],
    });

    if (!user || !(await bcrypt.compare(password, user.password))) {
      return res.status(401).json({ message: 'Invalid email/username or password' });
    }

    if (user.status === 'Suspended') {
      return res.status(403).json({ message: 'Your account is suspended. Please contact the administrator.' });
    }

    if (!user.isVerified || user.status === 'PendingVerification') {
      return res.status(403).json({
        message: 'Email verification required. Open the activation link sent to your Gmail to create your username and password.',
      });
    }

    if (user.status === 'PendingReview') {
      return res.status(403).json({
        message: 'Your credentials have been submitted and are awaiting Admin cross-check and activation.',
      });
    }

    res.json({
      ...sanitizeUser(user),
      token: generateToken(user._id),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Step 1 of officer link: inspect token (returns invited name, email, role without activating yet)
const verifyEmailToken = async (req, res) => {
  try {
    const { token } = req.params;
    if (!token) return res.status(400).json({ message: 'Verification token is required' });

    const user = await User.findOne({ verificationToken: token });
    if (!user) {
      return res.status(404).json({ message: 'Invalid or already used verification link.' });
    }
    if (user.verificationExpires && user.verificationExpires < new Date()) {
      return res.status(400).json({ message: 'Verification link has expired. Ask Admin to resend the invitation link.' });
    }

    res.json({
      ok: true,
      name: user.name,
      email: user.email,
      role: user.role,
      status: user.status,
      requiresCredentialSetup: true,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

// Step 2 of officer link: officer sets their own username & password -> awaits Admin cross-check & activation
const completeOfficerSetup = async (req, res) => {
  try {
    const { token } = req.params;
    const { username, password } = req.body;

    const user = await User.findOne({ verificationToken: token });
    if (!user) {
      return res.status(404).json({ message: 'Invalid or already used verification link.' });
    }
    if (user.verificationExpires && user.verificationExpires < new Date()) {
      return res.status(400).json({ message: 'Verification link has expired. Ask Admin to resend the link.' });
    }

    const cleanUsername = String(username || '').trim().toLowerCase();
    if (!/^[a-z0-9._-]{3,30}$/.test(cleanUsername)) {
      return res.status(400).json({
        message: 'Username must be 3-30 characters (letters, numbers, dots, underscores, or hyphens).',
      });
    }
    if (!password || String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    const existingUname = await User.findOne({ username: cleanUsername, _id: { $ne: user._id } });
    if (existingUname) {
      return res.status(400).json({ message: 'This username is already taken. Please choose another.' });
    }

    const salt = await bcrypt.genSalt(10);
    user.username = cleanUsername;
    user.password = await bcrypt.hash(String(password), salt);
    user.isVerified = true;
    user.status = 'PendingReview';
    user.verificationToken = '';
    user.verificationExpires = undefined;
    user.mustChangePassword = false;
    await user.save();

    const adminTab =
      user.role === 'TicketOfficer'
        ? 'ticketOfficers'
        : user.role === 'LostFoundOfficer'
          ? 'lostFoundPanel'
          : user.role === 'ComplaintOfficer'
            ? 'complaintsPanel'
            : 'users';

    await notifyAdmin({
      type: 'user',
      title_en: `${user.role} Credentials Ready for Cross-Check: ${user.name}`,
      title_am: `${user.role} መለያ ለማረጋገጫ ቀርቧል፡ ${user.name}`,
      message_en: `${user.name} (${user.email}) verified their Gmail link and created username "${cleanUsername}". Cross-check and activate their account.`,
      message_am: `${user.name} (${user.email}) የኢሜይል ማረጋገጫውን አጠናቅቆ የተጠቃሚ ስም "${cleanUsername}" ፈጥሯል። እባክዎ አረጋግጠው ያንቁት።`,
      status: 'warning',
      relatedId: user._id.toString(),
      adminTab,
    });

    res.json({
      ok: true,
      pendingAdminActivation: true,
      name: user.name,
      username: user.username,
      email: user.email,
      role: user.role,
      message:
        'Your email is verified and your username & password have been saved! Admin will cross-check your credentials and activate your account.',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getDriverInvitation = async (req, res) => {
  try {
    const invite = await DriverInvitation.findOne({ token: req.params.token });
    if (!invite) return res.status(404).json({ message: 'Invitation link not found or invalid.' });
    if (invite.expiresAt && invite.expiresAt < new Date()) {
      return res.status(400).json({ message: 'Invitation link has expired.' });
    }
    res.json({
      email: invite.email,
      status: invite.status,
      assignedRoute: invite.assignedRoute,
      assignedBusId: invite.assignedBusId,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const completeDriverInvitation = async (req, res) => {
  try {
    const invite = await DriverInvitation.findOne({ token: req.params.token });
    if (!invite) return res.status(404).json({ message: 'Invitation link not found.' });
    if (invite.expiresAt && invite.expiresAt < new Date()) {
      return res.status(400).json({ message: 'Invitation link has expired.' });
    }
    if (invite.status === 'Approved') {
      return res.status(400).json({ message: 'This invitation has already been approved. Please log in.' });
    }

    const { fullName, username = '', phone, email, licenseNumber, address, password } = req.body;
    if (!fullName || !phone || !email || !licenseNumber || !address || !password) {
      return res.status(400).json({
        message: 'Full Name, Phone Number, Email Address, Driver License Number, Address, and Password are all required.',
      });
    }
    if (!isValidLettersName(fullName)) {
      return res.status(400).json({ message: 'Full Name must contain letters only.' });
    }
    if (!isValidPhone(phone)) {
      return res.status(400).json({ message: 'Phone Number must be a valid numeric phone number.' });
    }
    if (String(password).length < 6) {
      return res.status(400).json({ message: 'Password must be at least 6 characters.' });
    }

    const cleanUsername = String(username || '').trim().toLowerCase();
    if (cleanUsername) {
      if (!/^[a-z0-9._-]{3,30}$/.test(cleanUsername)) {
        return res.status(400).json({ message: 'Username must be 3-30 characters (letters, numbers, ., _, -).' });
      }
      const unameExists = await User.findOne({ username: cleanUsername });
      if (unameExists) return res.status(400).json({ message: 'Username is already taken.' });
    }

    const existingUser = await User.findOne({ email: email.trim().toLowerCase() });
    if (existingUser) {
      return res.status(400).json({ message: 'An account with this email already exists.' });
    }

    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(password, salt);

    const nameMatches = normalizeText(fullName) === normalizeText(invite.fullName);
    const licenseMatches = normalizeText(licenseNumber) === normalizeText(invite.licenseNumber);

    if (nameMatches && licenseMatches) {
      const driver = await User.create({
        name: fullName.trim(),
        ...(cleanUsername ? { username: cleanUsername } : {}),
        email: email.trim().toLowerCase(),
        password: passwordHash,
        role: 'Driver',
        phone: phone.trim(),
        licenseNumber: licenseNumber.trim(),
        address: address.trim(),
        assignedBusId: invite.assignedBusId || '',
        assignedRoute: invite.assignedRoute || '',
        status: 'Active',
        isVerified: true,
      });

      invite.status = 'Approved';
      invite.mismatchReason = '';
      invite.submittedData = {
        fullName: fullName.trim(),
        username: cleanUsername,
        phone: phone.trim(),
        email: email.trim().toLowerCase(),
        licenseNumber: licenseNumber.trim(),
        address: address.trim(),
        passwordHash,
      };
      await invite.save();

      await notifyAdmin({
        type: 'user',
        title_en: `Driver Auto-Approved: ${driver.name}`,
        title_am: `ሹፌር በራስ-ሰር ጸድቋል፡ ${driver.name}`,
        message_en: `${driver.name} (${driver.email}) matched the uploaded Excel record (License: ${driver.licenseNumber}) and was automatically approved.`,
        message_am: `${driver.name} ከኤክሴል መረጃ ጋር ተመሳስሎ በራስ-ሰር ጸድቋል።`,
        status: 'success',
        relatedId: driver._id.toString(),
        adminTab: 'drivers',
      });

      return res.status(201).json({
        approved: true,
        message: 'Details matched! Your Driver registration has been automatically approved. You can now log in with your username/email and password.',
      });
    }

    const reasons = [];
    if (!nameMatches) reasons.push(`Name mismatch (Submitted: "${fullName.trim()}" vs Excel: "${invite.fullName}")`);
    if (!licenseMatches) reasons.push(`License mismatch (Submitted: "${licenseNumber.trim()}" vs Excel: "${invite.licenseNumber}")`);
    const reasonText = reasons.join('; ');

    invite.status = 'RejectedReview';
    invite.mismatchReason = reasonText;
    invite.submittedData = {
      fullName: fullName.trim(),
      username: cleanUsername,
      phone: phone.trim(),
      email: email.trim().toLowerCase(),
      licenseNumber: licenseNumber.trim(),
      address: address.trim(),
      passwordHash,
    };
    await invite.save();

    await notifyAdmin({
      type: 'user',
      title_en: `Driver Registration Mismatch (Review Required): ${fullName.trim()}`,
      title_am: `የሹፌር መረጃ አልተመሳሰለም (ግምገማ ያስፈልጋል)፡ ${fullName.trim()}`,
      message_en: `Automatic approval rejected for ${email.trim()}. ${reasonText}. Cross-check and activate in Driver Management Panel.`,
      message_am: `ለ${email.trim()} የቀረበው መረጃ ከኤክሴል ጋር አልተመሳሰለም።`,
      status: 'warning',
      relatedId: invite._id.toString(),
      adminTab: 'drivers',
    });

    return res.status(200).json({
      approved: false,
      pendingReview: true,
      message: 'Your Full Name or Driver License Number did not match the Admin Excel record. Automatic approval was rejected and Admin has been notified to cross-check and activate your account.',
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getProfile = async (req, res) => {
  res.json(sanitizeUser(req.user));
};

const updateProfile = async (req, res) => {
  try {
    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    const { name, phone, address, licenseNumber } = req.body;
    if (name !== undefined) {
      if (!isValidLettersName(name)) {
        return res.status(400).json({ message: 'Name must contain letters only.' });
      }
      user.name = name.trim();
    }
    if (phone !== undefined) {
      if (phone && !isValidPhone(phone)) {
        return res.status(400).json({ message: 'Please enter a valid numeric phone number.' });
      }
      user.phone = phone.trim();
    }
    if (address !== undefined) user.address = String(address).trim();
    if (licenseNumber !== undefined && user.role === 'Driver') {
      user.licenseNumber = String(licenseNumber).trim();
    }

    await user.save();
    await logActivity({
      userId: user._id,
      userEmail: user.email,
      userRole: user.role,
      category: 'Profile',
      actionTitle_en: 'Profile details updated',
      actionTitle_am: 'የመገለጫ መረጃ ተዘምኗል',
      details_en: `Name: ${user.name}${user.phone ? ` · Phone: ${user.phone}` : ''}`,
      status: 'Completed',
    });
    res.json({
      ...sanitizeUser(user),
      token: generateToken(user._id),
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const changePassword = async (req, res) => {
  try {
    const { currentPassword, newPassword } = req.body;
    if (!newPassword || String(newPassword).length < 6) {
      return res.status(400).json({ message: 'New password must be at least 6 characters.' });
    }

    const user = await User.findById(req.user._id);
    if (!user) return res.status(404).json({ message: 'User not found' });

    if (currentPassword) {
      const ok = await bcrypt.compare(currentPassword, user.password);
      if (!ok) return res.status(401).json({ message: 'Current password is incorrect.' });
    } else if (!user.mustChangePassword) {
      return res.status(400).json({ message: 'Current password is required.' });
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    user.mustChangePassword = false;
    await user.save();
    await logActivity({
      userId: user._id,
      userEmail: user.email,
      userRole: user.role,
      category: 'Profile',
      actionTitle_en: 'Account password changed',
      actionTitle_am: 'የመለያ የይለፍ ቃል ተቀይሯል',
      details_en: 'Password updated securely via profile settings.',
      status: 'Completed',
    });
    res.json({
      ok: true,
      message: 'Password updated successfully.',
      user: {
        ...sanitizeUser(user),
        token: generateToken(user._id),
      },
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getUsers = async (req, res) => {
  try {
    const users = await User.find().select('-password').sort({ createdAt: -1 });
    const bookingStats = await Booking.aggregate([
      { $group: { _id: { $toLower: '$userEmail' }, count: { $sum: 1 } } }
    ]);
    const countsByEmail = new Map(bookingStats.map((b) => [b._id, b.count]));

    const enriched = users.map((u) => {
      const obj = u.toObject();
      return {
        ...obj,
        bookingsCount: countsByEmail.get((obj.email || '').toLowerCase()) || 0,
      };
    });

    res.json(enriched);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const updateUserRole = async (req, res) => {
  try {
    const { role } = req.body;
    const validRoles = ['Passenger', 'Driver', 'TicketOfficer', 'LostFoundOfficer', 'ComplaintOfficer', 'Admin'];
    if (!validRoles.includes(role)) {
      return res.status(400).json({ message: 'Invalid role' });
    }
    const user = await User.findByIdAndUpdate(req.params.id, { role }, { new: true }).select('-password');
    if (!user) return res.status(404).json({ message: 'User not found' });
    res.json(user);
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

const getProfileHistory = async (req, res) => {
  try {
    const user = req.user;
    const email = String(user.email || '').trim().toLowerCase();
    const emailRegex = new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i');

    const [
      bookings,
      officerBookings,
      driverScans,
      complaints,
      lostItems,
      foundItems,
      tripAssignments,
      tripIncidents,
      messages,
      activityLogs,
    ] = await Promise.all([
      Booking.find({ $or: [{ userId: user._id }, { userEmail: emailRegex }] }).populate('scheduleId').sort({ createdAt: -1 }),
      ['TicketOfficer', 'Admin'].includes(user.role)
        ? Booking.find({ $or: [{ servedBy: user.name }, { 'auditLog.byEmail': emailRegex }] }).populate('scheduleId').sort({ createdAt: -1 }).limit(40)
        : Promise.resolve([]),
      user.role === 'Driver'
        ? Booking.find({ 'scanHistory.driverId': user._id }).populate('scheduleId').sort({ updatedAt: -1 }).limit(40)
        : Promise.resolve([]),
      Complaint.find({ $or: [{ userEmail: emailRegex }, { assignedToId: user._id }] }).sort({ createdAt: -1 }),
      LostItem.find({ $or: [{ userEmail: emailRegex }, { assignedOfficerName: user.name }] }).sort({ createdAt: -1 }),
      FoundItem.find({ $or: [{ userEmail: emailRegex }, { assignedOfficerName: user.name }] }).sort({ createdAt: -1 }),
      user.role === 'Driver'
        ? TripAssignment.find({ driverId: user._id }).sort({ createdAt: -1 })
        : Promise.resolve([]),
      user.role === 'Driver'
        ? TripIncident.find({ driverId: user._id }).sort({ createdAt: -1 })
        : Promise.resolve([]),
      Message.find({ email: emailRegex }).sort({ createdAt: -1 }),
      ActivityLog.find({ $or: [{ userId: user._id }, { userEmail: emailRegex }] }).sort({ createdAt: -1 }).limit(80),
    ]);

    const items = [];
    const seenKeys = new Set();
    const pushUnique = (entry) => {
      if (seenKeys.has(entry.key)) return;
      seenKeys.add(entry.key);
      items.push(entry);
    };

    for (const b of bookings) {
      const route = b.scheduleId ? `${b.scheduleId.from || 'Hossana'} → ${b.scheduleId.to}` : 'Trip';
      const refLabel = b.ticketCode || b.paymentReference || String(b._id).slice(-6).toUpperCase();
      const payLabel = b.paymentStatus === 'Paid' ? 'PAID' : String(b.paymentStatus || 'UNPAID').toUpperCase();
      pushUnique({
        key: `booking-${b._id}`,
        category: 'Ticket',
        title_en: b.ticketCode ? `Ticket ${b.ticketCode} (${route})` : `Booking ${refLabel} (${route})`,
        title_am: b.ticketCode ? `ቲኬት ${b.ticketCode} (${route})` : `ቦታ ማስያዝ ${refLabel} (${route})`,
        details_en: `Booking ID: ${String(b._id).slice(-8).toUpperCase()} · Seats: ${b.seatLabels?.join(', ') || b.seats} · Payment: ${payLabel} · ETB ${b.totalPrice || 0}`,
        details_am: `መለያ: ${String(b._id).slice(-8).toUpperCase()} · መቀመጫ: ${b.seatLabels?.join(', ') || b.seats} · ክፍያ: ${b.paymentStatus === 'Paid' ? 'ተከፍሏል (PAID)' : payLabel} · ETB ${b.totalPrice || 0}`,
        status: b.isUsed ? 'Used' : b.status,
        relatedId: refLabel,
        createdAt: b.createdAt,
      });
    }

    for (const ob of officerBookings) {
      const route = ob.scheduleId ? `${ob.scheduleId.from || 'Hossana'} → ${ob.scheduleId.to}` : 'Trip';
      const obRef = ob.ticketCode || ob.paymentReference || String(ob._id).slice(-6).toUpperCase();
      pushUnique({
        key: `staff-booking-${ob._id}`,
        category: 'Ticket',
        title_en: `Processed Booking ${obRef} (${ob.passengerName})`,
        title_am: `ቲኬት ተሰርቷል ${obRef} (${ob.passengerName})`,
        details_en: `${route} · ${ob.bookingType} · ETB ${ob.totalPrice || 0} (${ob.paymentStatus === 'Paid' ? 'PAID' : 'UNPAID'})`,
        details_am: `${route} · ${ob.bookingType} · ETB ${ob.totalPrice || 0}`,
        status: ob.status,
        relatedId: obRef,
        createdAt: ob.createdAt,
      });
    }

    for (const sb of driverScans) {
      const myEntry = (sb.scanHistory || []).filter((s) => String(s.driverId) === String(user._id)).pop();
      pushUnique({
        key: `scan-${sb._id}-${myEntry?.scannedAt || sb.updatedAt}`,
        category: 'Scan',
        title_en: `Scanned Ticket ${sb.ticketCode} (${myEntry?.result || 'Verified'})`,
        title_am: `ቲኬት ተፈትሿል ${sb.ticketCode} (${myEntry?.result || 'Verified'})`,
        details_en: `${sb.passengerName} · ${sb.scheduleId?.from || 'Hossana'} → ${sb.scheduleId?.to || ''} · ${sb.paymentStatus === 'Paid' ? 'PAID' : 'UNPAID'}`,
        details_am: `${sb.passengerName} · ${sb.scheduleId?.from || 'Hossana'} → ${sb.scheduleId?.to || ''}`,
        status: myEntry?.result || 'Valid',
        relatedId: sb.ticketCode,
        createdAt: myEntry?.scannedAt || sb.updatedAt,
      });
    }

    for (const t of tripAssignments) {
      pushUnique({
        key: `trip-${t._id}`,
        category: 'Trip',
        title_en: `Assigned Trip ${t.tripId}: ${t.departureLocation} → ${t.destination}`,
        title_am: `የተመደበ ጉዞ ${t.tripId}: ${t.departureLocation} → ${t.destination}`,
        details_en: `${t.travelDate} ${t.departureTime} · Bus ${t.busNumber} · Response: ${t.driverResponse}`,
        details_am: `${t.travelDate} ${t.departureTime} · አውቶቡስ ${t.busNumber} · ምላሽ: ${t.driverResponse}`,
        status: t.status,
        relatedId: t.tripId,
        createdAt: t.updatedAt || t.createdAt,
      });
    }

    for (const inc of tripIncidents) {
      pushUnique({
        key: `inc-${inc._id}`,
        category: 'Incident',
        title_en: `Incident ${inc.incidentCode}: ${inc.category}`,
        title_am: `ክስተት ${inc.incidentCode}: ${inc.category}`,
        details_en: `${inc.tripNumber} (${inc.routeLabel}) — ${inc.description}`,
        details_am: `${inc.tripNumber} (${inc.routeLabel}) — ${inc.description}`,
        status: inc.status,
        relatedId: inc.incidentCode,
        createdAt: inc.createdAt,
      });
    }

    for (const c of complaints) {
      pushUnique({
        key: `cmp-${c._id}`,
        category: 'Complaint',
        title_en: `Complaint ${c.complaintId}: ${c.subject}`,
        title_am: `ቅሬታ ${c.complaintId}: ${c.subject}`,
        details_en: `${c.category}${c.adminResponse ? ` · Reply: ${c.adminResponse}` : ''}`,
        details_am: `${c.category}${c.adminResponse ? ` · ምላሽ: ${c.adminResponse}` : ''}`,
        status: c.status,
        relatedId: c.complaintId,
        createdAt: c.createdAt,
      });
    }

    for (const l of lostItems) {
      pushUnique({
        key: `lost-${l._id}`,
        category: 'LostFound',
        title_en: `Lost Item: ${l.itemName}`,
        title_am: `የጠፋ እቃ: ${l.itemName}`,
        details_en: `${l.lostLocation} (${l.lostDate}) · Ref: ${l.transactionId || l.bookingId}`,
        details_am: `${l.lostLocation} (${l.lostDate}) · መለያ: ${l.transactionId || l.bookingId}`,
        status: l.status,
        relatedId: l.transactionId || l.bookingId,
        createdAt: l.createdAt,
      });
    }

    for (const f of foundItems) {
      pushUnique({
        key: `found-${f._id}`,
        category: 'LostFound',
        title_en: `Found Item: ${f.itemName}`,
        title_am: `የተገኘ እቃ: ${f.itemName}`,
        details_en: `${f.foundLocation} (${f.foundDate})`,
        details_am: `${f.foundLocation} (${f.foundDate})`,
        status: f.status,
        relatedId: f.transactionId || f.bookingId || '',
        createdAt: f.createdAt,
      });
    }

    for (const m of messages) {
      pushUnique({
        key: `msg-${m._id}`,
        category: 'Message',
        title_en: `Message: ${m.subject || 'Support Request'}`,
        title_am: `መልእክት: ${m.subject || 'የድጋፍ ጥያቄ'}`,
        details_en: m.adminResponse ? `${m.message} · Reply: ${m.adminResponse}` : m.message,
        details_am: m.adminResponse ? `${m.message} · ምላሽ: ${m.adminResponse}` : m.message,
        status: m.status || 'Unread',
        relatedId: '',
        createdAt: m.createdAt,
      });
    }

    for (const al of activityLogs) {
      if (al.category === 'Scan' && seenKeys.size > 0) {
        const dupScan = items.some((it) => it.category === 'Scan' && it.relatedId === al.relatedId && Math.abs(new Date(it.createdAt) - new Date(al.createdAt)) < 5000);
        if (dupScan) continue;
      }
      pushUnique({
        key: `log-${al._id}`,
        category: al.category,
        title_en: al.actionTitle_en,
        title_am: al.actionTitle_am || al.actionTitle_en,
        details_en: al.details_en,
        details_am: al.details_am || al.details_en,
        status: al.status,
        relatedId: al.relatedId,
        createdAt: al.createdAt,
      });
    }

    items.sort((a, b) => new Date(b.createdAt) - new Date(a.createdAt));

    res.json({
      total: items.length,
      items,
    });
  } catch (error) {
    res.status(500).json({ message: error.message });
  }
};

function generateRandomToken() {
  return crypto.randomBytes(24).toString('hex');
}

module.exports = {
  registerUser,
  loginUser,
  verifyEmailToken,
  completeOfficerSetup,
  getDriverInvitation,
  completeDriverInvitation,
  getProfile,
  updateProfile,
  changePassword,
  getProfileHistory,
  getUsers,
  updateUserRole,
  generateRandomToken,
  sendEmail,
  getClientBaseUrl,
};
