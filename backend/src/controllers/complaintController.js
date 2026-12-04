const Complaint = require('../models/Complaint');
const Booking = require('../models/Booking');
const { notifyAdmin, notifyUser } = require('../services/notificationService');

const generateComplaintId = () => 'CMP-' + Math.random().toString(36).substr(2, 6).toUpperCase();

const createComplaint = async (req, res) => {
  try {
    const { bookingId, userEmail, subject, category } = req.body;
    const booking = await Booking.findOne({ ticketCode: bookingId });
    if (!booking) return res.status(404).json({ message: 'Invalid Ticket ID. No booking found.' });

    const complaintId = generateComplaintId();
    const finalEmail = (userEmail || booking.userEmail || 'guest@example.com').trim().toLowerCase();

    const complaint = await Complaint.create({
      ...req.body,
      userEmail: finalEmail,
      complaintId,
    });

    await notifyAdmin({
      type: 'complaint',
      title_en: `New Complaint Filed: ${complaintId}`,
      title_am: `አዲስ ቅሬታ ቀርቧል፡ ${complaintId}`,
      message_en: `Ticket ${bookingId} · ${category}: "${subject}" (by ${finalEmail})`,
      message_am: `ቲኬት ${bookingId} · ${category}: "${subject}" (${finalEmail})`,
      status: 'warning',
      relatedId: complaintId,
      adminTab: 'complaints',
    });

    if (finalEmail && finalEmail !== 'guest@example.com') {
      await notifyUser(finalEmail, {
        type: 'complaint',
        title_en: `Complaint Submitted Successfully (${complaintId})`,
        title_am: `ቅሬታዎ በተሳካ ሁኔታ ቀርቧል (${complaintId})`,
        message_en: `Your complaint "${subject}" regarding ticket ${bookingId} has been received. Our Admin team will review and respond soon.`,
        message_am: `ስለ ቲኬት ${bookingId} ያቀረቡት "${subject}" ቅሬታ ደርሶናል። አስተዳደሩ በቅርቡ መልስ ይሰጥበታል።`,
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

const getComplaints = async (req, res) => {
  try {
    res.json(await Complaint.find().sort({ createdAt: -1 }));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getMyComplaints = async (req, res) => {
  try {
    const email = (req.params.email || '').trim().toLowerCase();
    res.json(
      await Complaint.find({
        userEmail: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
      }).sort({ createdAt: -1 })
    );
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const updateComplaint = async (req, res) => {
  try {
    const updated = await Complaint.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!updated) return res.status(404).json({ message: 'Complaint not found' });

    const isRejected = updated.status === 'Rejected';
    const isResolved = updated.status === 'Resolved';
    const notifStatus = isRejected ? 'rejected' : isResolved ? 'success' : 'info';

    if (updated.userEmail && updated.userEmail !== 'guest@example.com') {
      await notifyUser(updated.userEmail, {
        type: 'complaint',
        title_en: `Complaint Update (${updated.complaintId}): ${updated.status}`,
        title_am: `የቅሬታ ሁኔታ (${updated.complaintId})፡ ${updated.status}`,
        message_en: updated.adminResponse
          ? `Status: ${updated.status}. Admin response: "${updated.adminResponse}"`
          : `Your complaint "${updated.subject}" status is now: ${updated.status}.`,
        message_am: updated.adminResponse
          ? `ሁኔታ፡ ${updated.status}። የአስተዳዳሪ ምላሽ፡ "${updated.adminResponse}"`
          : `የቅሬታዎ "${updated.subject}" ሁኔታ አሁን ${updated.status} ነው።`,
        status: notifStatus,
        relatedId: updated.complaintId,
        link: '/dashboard',
      });
    }

    res.json(updated);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = { createComplaint, getComplaints, getMyComplaints, updateComplaint };
