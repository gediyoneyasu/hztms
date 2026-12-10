const Complaint = require('../models/Complaint');
const Booking = require('../models/Booking');
const User = require('../models/User');
const { notifyAdmin, notifyUser } = require('../services/notificationService');
const { logActivity } = require('../services/activityService');

const generateComplaintId = () => 'CMP-' + Math.random().toString(36).substr(2, 6).toUpperCase();

const createComplaint = async (req, res) => {
  try {
    const { bookingId, userEmail, subject, category, reporterName, reporterRole } = req.body;

    const isDriverOrStaff = ['Driver', 'TicketOfficer', 'LostFoundOfficer', 'Admin'].includes(reporterRole)
      || bookingId === 'DRIVER-REPORT'
      || bookingId === 'GENERAL';

    let booking = null;
    if (!isDriverOrStaff) {
      booking = await Booking.findOne({ ticketCode: bookingId });
      if (!booking) return res.status(404).json({ message: 'Invalid Ticket ID. No booking found.' });
    }

    const complaintId = generateComplaintId();
    const finalEmail = (userEmail || booking?.userEmail || 'guest@example.com').trim().toLowerCase();

    const complaint = await Complaint.create({
      ...req.body,
      bookingId: bookingId || 'GENERAL',
      reporterName: reporterName || booking?.passengerName || finalEmail,
      reporterRole: reporterRole || 'Passenger',
      userEmail: finalEmail,
      complaintId,
      status: 'New',
      activityLog: [
        {
          action: 'Submitted',
          byName: reporterName || booking?.passengerName || finalEmail,
          byRole: reporterRole || 'Passenger',
          note: `${category}: ${subject}`,
        },
      ],
    });

    await notifyAdmin({
      type: 'complaint',
      title_en: `New Complaint Filed: ${complaintId}`,
      title_am: `አዲስ ቅሬታ ቀርቧል፡ ${complaintId}`,
      message_en: `${complaint.reporterRole} (${complaint.reporterName}) · ${category}: "${subject}"`,
      message_am: `${category}: "${subject}" (${finalEmail})`,
      status: 'warning',
      relatedId: complaintId,
      adminTab: 'complaints',
    });

    // Also notify Complaint Officers
    const officers = await User.find({ role: 'ComplaintOfficer', status: 'Active' }).select('email');
    for (const off of officers) {
      await notifyUser(off.email, {
        type: 'complaint',
        title_en: `New Complaint Assigned/Received: ${complaintId}`,
        title_am: `አዲስ ቅሬታ ደርሷል፡ ${complaintId}`,
        message_en: `${category}: "${subject}" from ${complaint.reporterName}`,
        message_am: `${category}: "${subject}"`,
        status: 'warning',
        relatedId: complaintId,
        link: '/complaint-officer-dashboard',
      });
    }

    if (finalEmail && finalEmail !== 'guest@example.com') {
      await notifyUser(finalEmail, {
        type: 'complaint',
        title_en: `Complaint Submitted Successfully (${complaintId})`,
        title_am: `ቅሬታዎ በተሳካ ሁኔታ ቀርቧል (${complaintId})`,
        message_en: `Your complaint "${subject}" has been received. You will be notified when an officer or Admin responds.`,
        message_am: `ያቀረቡት "${subject}" ቅሬታ ደርሶናል። ምላሽ ሲሰጥ ማሳወቂያ ይደርስዎታል።`,
        status: 'info',
        relatedId: complaintId,
        link: '/dashboard',
      });
    }

    res.status(201).json(complaint);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const createComplaintAdmin = async (req, res) => {
  try {
    const complaintId = generateComplaintId();
    const complaint = await Complaint.create({
      ...req.body,
      complaintId,
      bookingId: req.body.bookingId || 'ADMIN-ADDED',
      reporterRole: req.body.reporterRole || 'Admin',
      userEmail: (req.body.userEmail || req.user.email).toLowerCase(),
      activityLog: [
        {
          action: 'Created by Admin',
          byName: req.user.name,
          byRole: 'Admin',
          note: req.body.subject,
        },
      ],
    });
    res.status(201).json(complaint);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getComplaints = async (req, res) => {
  try {
    const { status, category, q } = req.query;
    let list = await Complaint.find().sort({ createdAt: -1 });
    if (status && status !== 'ALL') list = list.filter((c) => c.status === status);
    if (category && category !== 'ALL') list = list.filter((c) => c.category === category);
    if (q) {
      const term = q.trim().toLowerCase();
      list = list.filter((c) =>
        [c.complaintId, c.bookingId, c.reporterName, c.contactPhone, c.userEmail, c.subject, c.category]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(term))
      );
    }
    res.json(list);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getComplaintOverviewAndReports = async (req, res) => {
  try {
    const period = req.query.period || 'all';
    const now = new Date();
    const cutoff = new Date(now);
    if (period === 'daily') cutoff.setDate(now.getDate() - 1);
    else if (period === 'weekly') cutoff.setDate(now.getDate() - 7);
    else if (period === 'monthly') cutoff.setMonth(now.getMonth() - 1);

    const query = period === 'all' ? {} : { createdAt: { $gte: cutoff } };
    const [complaints, officers] = await Promise.all([
      Complaint.find(query).sort({ createdAt: -1 }),
      User.find({ role: 'ComplaintOfficer', status: 'Active' }).select('name email'),
    ]);

    const stats = {
      total: complaints.length,
      newCount: complaints.filter((c) => c.status === 'New').length,
      pending: complaints.filter((c) => c.status === 'Pending').length,
      underReview: complaints.filter((c) => ['Under Review', 'In Progress'].includes(c.status)).length,
      resolved: complaints.filter((c) => c.status === 'Resolved').length,
      rejected: complaints.filter((c) => c.status === 'Rejected').length,
      escalated: complaints.filter((c) => c.status === 'Escalated' || c.escalatedToAdmin).length,
    };

    res.json({ stats, complaints, officers });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getMyComplaints = async (req, res) => {
  try {
    const email = (req.params.email || '').trim().toLowerCase();
    res.json(
      await Complaint.find({
        userEmail: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
      }).sort({ createdAt: -1 })
    );
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const updateComplaint = async (req, res) => {
  try {
    const complaint = await Complaint.findById(req.params.id);
    if (!complaint) return res.status(404).json({ message: 'Complaint not found' });

    const {
      status,
      priority,
      assignedDepartment,
      assignedToId,
      assignedToName,
      investigationNotes,
      adminResponse,
      escalatedToAdmin,
      escalationReason,
      subject,
      category,
      description,
    } = req.body;

    if (status !== undefined) complaint.status = status;
    if (priority !== undefined) complaint.priority = priority;
    if (assignedDepartment !== undefined) complaint.assignedDepartment = assignedDepartment;
    if (assignedToId !== undefined) complaint.assignedToId = assignedToId || undefined;
    if (assignedToName !== undefined) complaint.assignedToName = assignedToName;
    if (investigationNotes !== undefined) complaint.investigationNotes = investigationNotes;
    if (adminResponse !== undefined) complaint.adminResponse = adminResponse;
    if (subject !== undefined) complaint.subject = subject;
    if (category !== undefined) complaint.category = category;
    if (description !== undefined) complaint.description = description;

    if (escalatedToAdmin) {
      complaint.escalatedToAdmin = true;
      complaint.status = 'Escalated';
      complaint.escalationReason = escalationReason || 'Escalated for Admin review';
    }

    complaint.activityLog.push({
      action: escalatedToAdmin
        ? 'Escalated to Admin'
        : status
          ? `Status -> ${status}`
          : adminResponse
            ? 'Response Sent'
            : 'Updated',
      byName: req.user?.name || 'Officer',
      byRole: req.user?.role || 'Admin',
      note: escalationReason || adminResponse || investigationNotes || assignedDepartment || '',
    });

    const updated = await complaint.save();
    if (req.user) {
      await logActivity({
        userId: req.user._id,
        userEmail: req.user.email,
        userRole: req.user.role,
        category: 'Complaint',
        actionTitle_en: `Handled Complaint ${updated.complaintId}: ${updated.status}`,
        actionTitle_am: `ቅሬታ ተስተናግዷል ${updated.complaintId}: ${updated.status}`,
        details_en: `${updated.subject}${updated.adminResponse ? ` · Response: ${updated.adminResponse}` : ''}`,
        status: updated.status,
        relatedId: updated.complaintId,
      });
    }

    if (escalatedToAdmin) {
      await notifyAdmin({
        type: 'complaint',
        title_en: `Escalated Complaint: ${updated.complaintId}`,
        title_am: `ወደ አስተዳዳሪ የተላለፈ ቅሬታ፡ ${updated.complaintId}`,
        message_en: `Escalated by ${req.user?.name}: ${updated.escalationReason} (${updated.subject})`,
        message_am: `${updated.subject} — ${updated.escalationReason}`,
        status: 'warning',
        relatedId: updated.complaintId,
        adminTab: 'complaints',
      });
    }

    if (assignedToId) {
      const assignedUser = await User.findById(assignedToId).select('email');
      if (assignedUser?.email) {
        await notifyUser(assignedUser.email, {
          type: 'complaint',
          title_en: `Complaint Assigned to You (${updated.complaintId})`,
          title_am: `ቅሬታ ተመድቦልዎታል (${updated.complaintId})`,
          message_en: `${updated.category}: "${updated.subject}"`,
          message_am: `${updated.category}: "${updated.subject}"`,
          status: 'info',
          relatedId: updated.complaintId,
          link: '/complaint-officer-dashboard',
        });
      }
    }

    const isRejected = updated.status === 'Rejected';
    const isResolved = updated.status === 'Resolved';
    const notifStatus = isRejected ? 'rejected' : isResolved ? 'success' : 'info';

    if (updated.userEmail && updated.userEmail !== 'guest@example.com') {
      await notifyUser(updated.userEmail, {
        type: 'complaint',
        title_en: `Complaint Update (${updated.complaintId}): ${updated.status}`,
        title_am: `የቅሬታ ሁኔታ (${updated.complaintId})፡ ${updated.status}`,
        message_en: updated.adminResponse
          ? `Status: ${updated.status}. Response: "${updated.adminResponse}"`
          : `Your complaint "${updated.subject}" status is now: ${updated.status}.`,
        message_am: updated.adminResponse
          ? `ሁኔታ፡ ${updated.status}። ምላሽ፡ "${updated.adminResponse}"`
          : `የቅሬታዎ "${updated.subject}" ሁኔታ አሁን ${updated.status} ነው።`,
        status: notifStatus,
        relatedId: updated.complaintId,
        link: updated.reporterRole === 'Driver' ? '/driver-dashboard' : '/dashboard',
      });
    }

    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const deleteComplaint = async (req, res) => {
  try {
    await Complaint.findByIdAndDelete(req.params.id);
    res.json({ message: 'Complaint deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = {
  createComplaint,
  createComplaintAdmin,
  getComplaints,
  getComplaintOverviewAndReports,
  getMyComplaints,
  updateComplaint,
  deleteComplaint,
};
