const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const XLSX = require('xlsx');
const User = require('../models/User');
const DriverInvitation = require('../models/DriverInvitation');
const EmailConfig = require('../models/EmailConfig');
const {
  sendEmail,
  getClientBaseUrl,
  getActiveMailSettings,
  createTransporter,
} = require('../services/emailService');
const { notifyAdmin } = require('../services/notificationService');
const { isValidLettersName, isValidPhone } = require('../utils/validators');

const OFFICER_ROLES = ['LostFoundOfficer', 'TicketOfficer', 'ComplaintOfficer'];

function generateToken() {
  return crypto.randomBytes(24).toString('hex');
}

function generateTempPassword(prefix = 'HZ') {
  return `${prefix}-${crypto.randomBytes(3).toString('hex').toUpperCase()}`;
}

// ==========================================
// GMAIL / SMTP SETTINGS (ADMIN ONLY)
// ==========================================

const getEmailSettings = async (req, res) => {
  try {
    const cfg = await getActiveMailSettings();
    res.json({
      configured: Boolean(cfg.user && cfg.pass),
      smtpHost: cfg.host || 'smtp.gmail.com',
      smtpPort: cfg.port || 465,
      smtpUser: cfg.user || '',
      fromName: cfg.fromName || 'HZTMS Bus Terminal',
      hasPassword: Boolean(cfg.pass),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const saveEmailSettings = async (req, res) => {
  try {
    const { smtpUser, smtpPass, smtpHost = 'smtp.gmail.com', smtpPort = 465, fromName = 'HZTMS Bus Terminal' } = req.body;
    if (!smtpUser) {
      return res.status(400).json({ message: 'Gmail / SMTP email address is required.' });
    }

    let doc = await EmailConfig.findOne({ key: 'main' });
    if (!doc) doc = new EmailConfig({ key: 'main' });

    doc.smtpUser = smtpUser.trim();
    if (smtpPass && String(smtpPass).trim()) {
      doc.smtpPass = String(smtpPass).replace(/\s+/g, '');
    }
    doc.smtpHost = smtpHost.trim() || 'smtp.gmail.com';
    doc.smtpPort = Number(smtpPort) || 465;
    doc.fromName = fromName.trim() || 'HZTMS Bus Terminal';
    await doc.save();

    const { transporter } = await createTransporter();
    if (!transporter) {
      return res.status(400).json({ message: 'Please enter the Gmail App Password as well.' });
    }

    await transporter.verify();
    res.json({ ok: true, message: `Gmail SMTP connected and verified for ${doc.smtpUser}!` });
  } catch (err) {
    res.status(400).json({ message: `SMTP connection failed: ${err.message}` });
  }
};

const sendTestEmail = async (req, res) => {
  try {
    const to = (req.body.to || req.user.email || '').trim();
    if (!to) return res.status(400).json({ message: 'Recipient email is required.' });
    const result = await sendEmail({
      to,
      subject: 'HZTMS Gmail Delivery Test',
      text: 'Success! Your HZTMS system can now deliver invitation and verification links directly to Gmail.',
      html: '<p><strong>Success!</strong> Your HZTMS system can now deliver invitation and verification links directly to Gmail.</p>',
    });
    if (!result.sent) {
      return res.status(400).json({ message: result.error || 'Failed to send test email', result });
    }
    res.json({ ok: true, message: `Test email delivered to ${to}!` });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ==========================================
// DRIVER MANAGEMENT (DIRECT + EXCEL INVITE)
// ==========================================

const getDriversAndInvitations = async (req, res) => {
  try {
    const [drivers, invitations] = await Promise.all([
      User.find({ role: 'Driver' }).select('-password').sort({ createdAt: -1 }),
      DriverInvitation.find().sort({ createdAt: -1 }),
    ]);
    res.json({ drivers, invitations });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const registerDriverDirect = async (req, res) => {
  try {
    const {
      name,
      email,
      phone = '',
      licenseNumber = '',
      address = '',
      password,
      assignedBusId = '',
      assignedRoute = '',
    } = req.body;

    if (!name || !email || !licenseNumber) {
      return res.status(400).json({ message: 'Full name, email, and license number are required.' });
    }
    if (!isValidLettersName(name)) {
      return res.status(400).json({ message: 'Driver name must contain letters only.' });
    }
    if (phone && !isValidPhone(phone)) {
      return res.status(400).json({ message: 'Please enter a valid numeric phone number.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const exists = await User.findOne({ email: normalizedEmail });
    if (exists) {
      return res.status(400).json({ message: 'An account with this email already exists.' });
    }

    const initialPassword = password && String(password).length >= 6 ? password : generateTempPassword('DRV');
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(initialPassword, salt);

    const driver = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: passwordHash,
      role: 'Driver',
      phone: phone.trim(),
      licenseNumber: licenseNumber.trim(),
      address: address.trim(),
      assignedBusId: assignedBusId.trim(),
      assignedRoute: assignedRoute.trim(),
      status: 'Active',
      isVerified: true,
    });

    const loginUrl = `${getClientBaseUrl(req)}/auth`;
    const emailStatus = await sendEmail({
      to: driver.email,
      subject: 'HZTMS Driver Account Created',
      text: `Hello ${driver.name},\n\nYour HZTMS Driver account has been registered.\nLogin URL: ${loginUrl}\nEmail: ${driver.email}\nPassword: ${initialPassword}\nLicense: ${driver.licenseNumber}\n`,
      html: `<p>Hello <strong>${driver.name}</strong>,</p><p>Your HZTMS Driver account has been registered by Admin.</p><p><strong>Email:</strong> ${driver.email}<br/><strong>Password:</strong> ${initialPassword}<br/><strong>License:</strong> ${driver.licenseNumber}</p><p><a href="${loginUrl}">Log in to Driver Dashboard</a></p>`,
    });

    const out = driver.toObject();
    delete out.password;
    res.status(201).json({ driver: out, initialPassword, emailStatus });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const uploadDriversExcel = async (req, res) => {
  try {
    if (!req.file) {
      return res.status(400).json({ message: 'Please upload an Excel (.xlsx, .xls) or CSV file.' });
    }

    const workbook = XLSX.read(req.file.buffer, { type: 'buffer' });
    const firstSheetName = workbook.SheetNames[0];
    if (!firstSheetName) {
      return res.status(400).json({ message: 'Uploaded file contains no sheets.' });
    }

    const rows = XLSX.utils.sheet_to_json(workbook.Sheets[firstSheetName], { defval: '' });
    if (!rows.length) {
      return res.status(400).json({ message: 'Excel sheet is empty.' });
    }

    const clientBase = getClientBaseUrl(req);
    const createdInvitations = [];
    const skipped = [];

    for (const rawRow of rows) {
      const norm = {};
      for (const [k, v] of Object.entries(rawRow)) {
        norm[String(k).toLowerCase().replace(/[^a-z0-9]/g, '')] = String(v ?? '').trim();
      }

      const fullName = norm.fullname || norm.name || norm.drivername || '';
      const email = (norm.email || norm.emailaddress || '').toLowerCase();
      const phone = norm.phone || norm.phonenumber || norm.mobile || '';
      const licenseNumber = norm.licensenumber || norm.driverslicensenumber || norm.license || norm.licenseno || '';
      const address = norm.address || norm.city || '';
      const assignedBusId = norm.busid || norm.assignedbus || norm.bus || '';
      const assignedRoute = norm.route || norm.assignedroute || '';

      if (!fullName || !email || !licenseNumber) {
        skipped.push({ row: rawRow, reason: 'Missing Full Name, Email, or License Number' });
        continue;
      }

      const existingUser = await User.findOne({ email });
      if (existingUser) {
        skipped.push({ email, fullName, reason: 'User already exists with this email' });
        continue;
      }

      const token = generateToken();
      const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
      await DriverInvitation.deleteMany({ email, status: 'Invited' });

      const invite = await DriverInvitation.create({
        fullName,
        email,
        phone,
        licenseNumber,
        address,
        assignedBusId,
        assignedRoute,
        token,
        status: 'Invited',
        invitedBy: req.user._id,
        expiresAt,
      });

      const inviteLink = `${clientBase}/driver-register/${token}`;
      const emailStatus = await sendEmail({
        to: email,
        subject: 'HZTMS Driver Registration Invitation',
        text: `Hello ${fullName},\n\nYou have been invited to register as a Driver on HZTMS.\nOpen this link to create your username & password and verify your license details:\n${inviteLink}`,
        html: `<p>Hello <strong>${fullName}</strong>,</p><p>You have been invited to register as a Driver on <strong>HZTMS</strong>.</p><p><a href="${inviteLink}">Click here to complete your Driver Registration</a></p><p>Or copy this link: ${inviteLink}</p>`,
      });

      createdInvitations.push({
        ...invite.toObject(),
        inviteLink,
        emailStatus,
      });
    }

    const emailsSentCount = createdInvitations.filter((i) => i.emailStatus?.sent).length;
    res.status(201).json({
      invitedCount: createdInvitations.length,
      emailsSentCount,
      skippedCount: skipped.length,
      invitations: createdInvitations,
      skipped,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const updateDriver = async (req, res) => {
  try {
    const driver = await User.findOne({ _id: req.params.id, role: 'Driver' });
    if (!driver) return res.status(404).json({ message: 'Driver not found' });

    const { name, phone, licenseNumber, address, assignedBusId, assignedRoute, status } = req.body;
    if (name !== undefined) driver.name = String(name).trim();
    if (phone !== undefined) driver.phone = String(phone).trim();
    if (licenseNumber !== undefined) driver.licenseNumber = String(licenseNumber).trim();
    if (address !== undefined) driver.address = String(address).trim();
    if (assignedBusId !== undefined) driver.assignedBusId = String(assignedBusId).trim();
    if (assignedRoute !== undefined) driver.assignedRoute = String(assignedRoute).trim();
    if (status !== undefined && ['Active', 'Suspended'].includes(status)) {
      driver.status = status;
    }

    await driver.save();
    const out = driver.toObject();
    delete out.password;
    res.json(out);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const deleteDriver = async (req, res) => {
  try {
    await User.findOneAndDelete({ _id: req.params.id, role: 'Driver' });
    res.json({ message: 'Driver account deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const reviewDriverInvitation = async (req, res) => {
  try {
    const { action } = req.body;
    const invite = await DriverInvitation.findById(req.params.id);
    if (!invite) return res.status(404).json({ message: 'Invitation not found' });

    if (action === 'approve') {
      const sub = invite.submittedData || {};
      const email = (sub.email || invite.email).toLowerCase();
      const exists = await User.findOne({ email });
      if (exists) {
        return res.status(400).json({ message: 'Driver account already exists for this email.' });
      }

      const passwordHash =
        sub.passwordHash ||
        (await bcrypt.hash(generateTempPassword('DRV'), await bcrypt.genSalt(10)));

      const driver = await User.create({
        name: sub.fullName || invite.fullName,
        ...(sub.username ? { username: sub.username } : {}),
        email,
        password: passwordHash,
        role: 'Driver',
        phone: sub.phone || invite.phone || '',
        licenseNumber: sub.licenseNumber || invite.licenseNumber,
        address: sub.address || invite.address || '',
        assignedBusId: invite.assignedBusId || '',
        assignedRoute: invite.assignedRoute || '',
        status: 'Active',
        isVerified: true,
      });

      invite.status = 'Approved';
      await invite.save();

      const loginUrl = `${getClientBaseUrl(req)}/auth`;
      const emailStatus = await sendEmail({
        to: email,
        subject: 'HZTMS Driver Account Activated',
        text: `Hello ${driver.name},\n\nAdmin has cross-checked and activated your Driver account. You can now log in at ${loginUrl} using your username/email (${driver.username || email}) and password.`,
        html: `<p>Hello <strong>${driver.name}</strong>,</p><p>Admin has cross-checked and <strong>activated</strong> your Driver account. You can now <a href="${loginUrl}">log in</a> with your username/email and password.</p>`,
      });

      return res.json({ ok: true, status: 'Approved', driverId: driver._id, emailStatus });
    }

    invite.status = 'Rejected';
    await invite.save();
    return res.json({ ok: true, status: 'Rejected' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const deleteDriverInvitation = async (req, res) => {
  try {
    await DriverInvitation.findByIdAndDelete(req.params.id);
    res.json({ message: 'Invitation deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// ==========================================
// OFFICER MANAGEMENT (LostFound, Ticket, Complaint)
// ==========================================

const getOfficers = async (req, res) => {
  try {
    const { role } = req.query;
    const filter = role && OFFICER_ROLES.includes(role)
      ? { role }
      : { role: { $in: OFFICER_ROLES } };
    const officers = await User.find(filter).select('-password').sort({ createdAt: -1 });
    res.json(officers);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const createOfficer = async (req, res) => {
  try {
    const { name, email, role, password } = req.body;
    if (!name || !email || !role) {
      return res.status(400).json({ message: 'Name, email, and officer role are required.' });
    }
    if (!OFFICER_ROLES.includes(role)) {
      return res.status(400).json({ message: 'Invalid officer role.' });
    }
    if (!isValidLettersName(name)) {
      return res.status(400).json({ message: 'Officer full name must contain letters only.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = await User.findOne({ email: normalizedEmail });
    if (existing) {
      return res.status(400).json({ message: 'An account with this email address already exists.' });
    }

    const rolePrefix = role === 'TicketOfficer' ? 'TKT' : role === 'LostFoundOfficer' ? 'LFO' : 'CMP';
    const plainPassword = password && String(password).trim() ? String(password).trim() : generateTempPassword(rolePrefix);
    const salt = await bcrypt.genSalt(10);
    const passwordHash = await bcrypt.hash(plainPassword, salt);

    const verificationToken = generateToken();
    const verificationExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const officer = await User.create({
      name: name.trim(),
      email: normalizedEmail,
      password: passwordHash,
      role,
      status: 'PendingVerification',
      isVerified: false,
      verificationToken,
      verificationExpires,
      mustChangePassword: role === 'TicketOfficer',
    });

    const clientBase = getClientBaseUrl(req);
    const verificationLink = `${clientBase}/verify-account/${verificationToken}`;

    const emailStatus = await sendEmail({
      to: officer.email,
      subject: `HZTMS ${role} Invitation — Verify & Create Your Username/Password`,
      text: `Hello ${officer.name},\n\nAn administrator has invited you as a ${role} on HZTMS.\n\nOpen the link below to verify your Gmail and create your own username & password:\n${verificationLink}\n\nAfter you submit, Admin will cross-check your credentials and activate your account.`,
      html: `<p>Hello <strong>${officer.name}</strong>,</p><p>An administrator has invited you as a <strong>${role}</strong> on HZTMS.</p><p><a href="${verificationLink}">Click here to verify your Gmail and create your Username &amp; Password</a></p><p>After submission, the Admin will cross-check your credentials and activate your account.</p>`,
    });

    await notifyAdmin({
      type: 'user',
      title_en: `${role} Invited: ${officer.name}`,
      title_am: `${role} ተጋብዟል፡ ${officer.name}`,
      message_en: `Invitation link generated for ${officer.email}.`,
      message_am: `የማረጋገጫ ሊንክ ለ${officer.email} ተፈጥሯል።`,
      status: 'info',
      relatedId: officer._id.toString(),
    });

    const out = officer.toObject();
    delete out.password;
    res.status(201).json({
      officer: out,
      verificationLink,
      initialPassword: plainPassword,
      emailStatus,
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const updateOfficer = async (req, res) => {
  try {
    const officer = await User.findOne({ _id: req.params.id, role: { $in: OFFICER_ROLES } });
    if (!officer) return res.status(404).json({ message: 'Officer not found' });

    const prevStatus = officer.status;
    const { name, email, status, isVerified, password } = req.body;
    if (name !== undefined) {
      if (!isValidLettersName(name)) {
        return res.status(400).json({ message: 'Officer name must contain letters only.' });
      }
      officer.name = name.trim();
    }
    if (email !== undefined && email.trim().toLowerCase() !== officer.email) {
      const normalized = email.trim().toLowerCase();
      const dup = await User.findOne({ email: normalized, _id: { $ne: officer._id } });
      if (dup) return res.status(400).json({ message: 'Duplicate email address is not allowed.' });
      officer.email = normalized;
    }
    if (status !== undefined && ['PendingVerification', 'PendingReview', 'Active', 'Suspended'].includes(status)) {
      officer.status = status;
      if (status === 'Active') officer.isVerified = true;
    }
    if (isVerified !== undefined) {
      officer.isVerified = Boolean(isVerified);
      if (officer.isVerified && officer.status === 'PendingVerification') officer.status = 'Active';
    }
    if (password && String(password).length >= 6) {
      const salt = await bcrypt.genSalt(10);
      officer.password = await bcrypt.hash(String(password), salt);
      if (officer.role === 'TicketOfficer') officer.mustChangePassword = true;
    }

    await officer.save();

    let emailStatus = null;
    if (prevStatus !== 'Active' && officer.status === 'Active') {
      const loginUrl = `${getClientBaseUrl(req)}/auth`;
      emailStatus = await sendEmail({
        to: officer.email,
        subject: `HZTMS ${officer.role} Account Activated`,
        text: `Hello ${officer.name},\n\nAdmin has cross-checked your credentials and activated your ${officer.role} account.\nYou can now log in at ${loginUrl} using your username (${officer.username || officer.email}) or email (${officer.email}) and your password.`,
        html: `<p>Hello <strong>${officer.name}</strong>,</p><p>Admin has cross-checked your credentials and <strong>activated</strong> your ${officer.role} account.</p><p>You can now <a href="${loginUrl}">log in here</a> using your username (<code>${officer.username || officer.email}</code>) or email and password.</p>`,
      });
    }

    const out = officer.toObject();
    delete out.password;
    res.json({ officer: out, emailStatus });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const resendOfficerVerification = async (req, res) => {
  try {
    const officer = await User.findOne({ _id: req.params.id, role: { $in: OFFICER_ROLES } });
    if (!officer) return res.status(404).json({ message: 'Officer not found' });

    officer.verificationToken = generateToken();
    officer.verificationExpires = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    await officer.save();

    const clientBase = getClientBaseUrl(req);
    const verificationLink = `${clientBase}/verify-account/${officer.verificationToken}`;
    const emailStatus = await sendEmail({
      to: officer.email,
      subject: `HZTMS ${officer.role} Email Verification & Setup`,
      text: `Hello ${officer.name},\n\nOpen this link to verify your Gmail and create your username & password:\n${verificationLink}`,
      html: `<p>Hello <strong>${officer.name}</strong>,</p><p><a href="${verificationLink}">Verify Gmail &amp; Create Username/Password</a></p>`,
    });

    res.json({ ok: true, verificationLink, emailStatus });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const deleteOfficer = async (req, res) => {
  try {
    await User.findOneAndDelete({ _id: req.params.id, role: { $in: OFFICER_ROLES } });
    res.json({ message: 'Officer account deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = {
  getEmailSettings,
  saveEmailSettings,
  sendTestEmail,
  getDriversAndInvitations,
  registerDriverDirect,
  uploadDriversExcel,
  updateDriver,
  deleteDriver,
  reviewDriverInvitation,
  deleteDriverInvitation,
  getOfficers,
  createOfficer,
  updateOfficer,
  resendOfficerVerification,
  deleteOfficer,
};
