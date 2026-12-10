const LostItem = require('../models/LostItem');
const FoundItem = require('../models/FoundItem');
const Booking = require('../models/Booking');
const User = require('../models/User');
const { notifyAdmin, notifyUser, notifyAllUsers } = require('../services/notificationService');
const { logActivity } = require('../services/activityService');

const EMPLOYEE_ROLES = ['Admin', 'Driver', 'TicketOfficer', 'LostFoundOfficer', 'ComplaintOfficer'];
const SYSTEM_PLACEHOLDER_IDS = ['ADMIN-OFFICE', 'ADMIN-ADDED', 'DIRECT-REPORT', 'DRIVER-REPORT', 'STAFF-REPORT', 'N/A', ''];

function isEmployeeRole(role) {
  return EMPLOYEE_ROLES.includes(role);
}

async function findBookingByCodeOrTxn(rawCode) {
  const code = String(rawCode || '').trim();
  if (!code) return null;
  const escaped = code.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  const regex = new RegExp(`^${escaped}$`, 'i');
  return Booking.findOne({
    $or: [{ ticketCode: regex }, { transactionId: regex }, { paymentReference: regex }],
  });
}

function inferLostCategory(item) {
  if (item.reportCategory && ['Passenger', 'Guest', 'Employee'].includes(item.reportCategory)) {
    return item.reportCategory;
  }
  if (isEmployeeRole(item.reporterRole)) return 'Employee';
  const ref = String(item.transactionId || item.bookingId || '').trim().toUpperCase();
  if (ref && !SYSTEM_PLACEHOLDER_IDS.includes(ref)) return 'Passenger';
  return 'Guest';
}

function inferFoundCategory(item) {
  if (item.reportCategory && ['Passenger', 'Guest', 'Employee'].includes(item.reportCategory)) {
    return item.reportCategory;
  }
  if (isEmployeeRole(item.postedByRole)) return 'Employee';
  const ref = String(item.transactionId || item.bookingId || '').trim().toUpperCase();
  if (ref && !SYSTEM_PLACEHOLDER_IDS.includes(ref)) return 'Passenger';
  return 'Guest';
}

const createLostItem = async (req, res) => {
  try {
    let { bookingId, transactionId, userEmail, itemName, lostLocation, reporterName, reporterRole } = req.body;
    const effectiveRole = req.user?.role || reporterRole || 'Passenger';
    const isStaff = isEmployeeRole(effectiveRole);
    const rawRef = String(transactionId || bookingId || '').trim().toUpperCase();

    let resolvedBookingId = rawRef;
    let resolvedTxnId = rawRef;
    let reportCategory = 'Passenger';

    if (isStaff) {
      reportCategory = 'Employee';
      if (!rawRef || SYSTEM_PLACEHOLDER_IDS.includes(rawRef)) {
        resolvedBookingId = rawRef === 'ADMIN-ADDED' ? 'ADMIN-ADDED' : (rawRef || 'DRIVER-REPORT');
        resolvedTxnId = '';
      } else {
        const booking = await findBookingByCodeOrTxn(rawRef);
        if (booking) {
          resolvedBookingId = booking.ticketCode;
          resolvedTxnId = booking.transactionId || rawRef;
        }
      }
    } else {
      if (!rawRef || SYSTEM_PLACEHOLDER_IDS.includes(rawRef)) {
        return res.status(400).json({ message: 'Transaction ID / Ticket ID is required to report a lost item.' });
      }
      const booking = await findBookingByCodeOrTxn(rawRef);
      if (!booking) {
        return res.status(404).json({ message: 'Invalid Transaction ID / Ticket ID. No matching booking found.' });
      }
      resolvedBookingId = booking.ticketCode;
      resolvedTxnId = booking.transactionId || rawRef;
      reportCategory = 'Passenger';
    }

    const finalEmail = (userEmail || req.user?.email || 'guest@example.com').trim().toLowerCase();
    const item = await LostItem.create({
      ...req.body,
      bookingId: resolvedBookingId,
      transactionId: resolvedTxnId,
      reporterName: reporterName || req.user?.name || finalEmail,
      reporterRole: effectiveRole,
      reportCategory,
      userEmail: finalEmail,
    });

    if (resolvedBookingId !== 'ADMIN-ADDED') {
      await notifyAdmin({
        type: 'lost_found',
        title_en: `Lost Item Reported (${reportCategory}): ${itemName}`,
        title_am: `የጠፋ እቃ ተመዝግቧል (${reportCategory})፡ ${itemName}`,
        message_en: `Reported by ${finalEmail} (${item.contactPhone}) at ${lostLocation}. Ref: ${resolvedTxnId || resolvedBookingId}.`,
        message_am: `በ${finalEmail} (${item.contactPhone}) በ${lostLocation} የጠፋ እቃ ሪፖርት ተደርጓል።`,
        status: 'warning',
        relatedId: item._id.toString(),
        adminTab: 'lostFoundPanel',
      });

      const officers = await User.find({ role: 'LostFoundOfficer', status: 'Active' }).select('email');
      for (const off of officers) {
        await notifyUser(off.email, {
          type: 'lost_found',
          title_en: `New Lost Item Report (${reportCategory}): ${itemName}`,
          title_am: `አዲስ የጠፋ እቃ ሪፖርት (${reportCategory})፡ ${itemName}`,
          message_en: `Location: ${lostLocation} · Contact: ${item.contactPhone} · Ref: ${resolvedTxnId || resolvedBookingId}`,
          message_am: `ቦታ፡ ${lostLocation} · ስልክ፡ ${item.contactPhone}`,
          status: 'warning',
          relatedId: item._id.toString(),
          link: '/lost-found-dashboard',
        });
      }

      if (finalEmail !== 'guest@example.com') {
        await notifyUser(finalEmail, {
          type: 'lost_found',
          title_en: `Lost Item Report Received: ${itemName}`,
          title_am: `የጠፋ እቃ ሪፖርትዎ ደርሷል፡ ${itemName}`,
          message_en: `We received your lost item report for "${itemName}" (Ref: ${resolvedTxnId || resolvedBookingId}). We will notify you on updates.`,
          message_am: `የ"${itemName}" የጠፋ እቃ ሪፖርትዎ ደርሶናል።`,
          status: 'info',
          relatedId: item._id.toString(),
          link: '/lost-found',
        });
      }
    }

    res.status(201).json(item);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getLostItems = async (req, res) => {
  try {
    const items = await LostItem.find().sort({ createdAt: -1 });
    res.json(items.map((doc) => ({ ...doc.toObject(), reportCategory: inferLostCategory(doc) })));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getMyLostItems = async (req, res) => {
  try {
    const email = (req.params.email || '').trim().toLowerCase();
    const items = await LostItem.find({
      userEmail: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i'),
    }).sort({ createdAt: -1 });
    res.json(items);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const updateLostItemStatus = async (req, res) => {
  try {
    const item = await LostItem.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!item) return res.status(404).json({ message: 'Lost item not found' });

    if (item.userEmail && !['guest@example.com', 'admin@hztms.com'].includes(item.userEmail)) {
      const notifStatus = item.status === 'Rejected'
        ? 'rejected'
        : ['Found', 'Matched', 'Returned'].includes(item.status)
          ? 'success'
          : 'info';
      await notifyUser(item.userEmail, {
        type: 'lost_found',
        title_en: `Lost Item Update (${item.itemName}): ${item.status}`,
        title_am: `የጠፋ እቃ ሁኔታ (${item.itemName_am || item.itemName})፡ ${item.status}`,
        message_en: item.adminNote
          ? `Status: ${item.status}. Note: ${item.adminNote}`
          : `Your lost item "${item.itemName}" status is now ${item.status}.`,
        message_am: item.adminNote
          ? `ሁኔታ፡ ${item.status}። ማስታወሻ፡ ${item.adminNote}`
          : `የጠፋው እቃዎ "${item.itemName_am || item.itemName}" ሁኔታ አሁን ${item.status} ነው።`,
        status: notifStatus,
        relatedId: item._id.toString(),
        link: '/lost-found',
      });
    }

    res.json(item);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const deleteLostItem = async (req, res) => {
  try {
    await LostItem.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const createFoundItem = async (req, res) => {
  try {
    const effectiveRole = req.user?.role || req.body.postedByRole || 'Guest';
    const isStaff = isEmployeeRole(effectiveRole);
    const isStaffPost = ['Admin', 'LostFoundOfficer'].includes(effectiveRole) || req.body.isPublished === true;

    const rawRef = String(req.body.bookingId || req.body.transactionId || '').trim().toUpperCase();
    let resolvedBookingId = '';
    let resolvedTxnId = '';
    let reportCategory = 'Guest';

    if (isStaff) {
      reportCategory = 'Employee';
      if (rawRef && !SYSTEM_PLACEHOLDER_IDS.includes(rawRef)) {
        const booking = await findBookingByCodeOrTxn(rawRef);
        resolvedBookingId = booking ? booking.ticketCode : rawRef;
        resolvedTxnId = booking ? (booking.transactionId || rawRef) : rawRef;
      }
    } else if (rawRef && !SYSTEM_PLACEHOLDER_IDS.includes(rawRef)) {
      const booking = await findBookingByCodeOrTxn(rawRef);
      if (!booking) {
        return res.status(404).json({
          message: 'Invalid Ticket / Transaction ID. Please enter a valid Ticket/Transaction ID or leave it blank for Guest reporting.',
        });
      }
      resolvedBookingId = booking.ticketCode;
      resolvedTxnId = booking.transactionId || rawRef;
      reportCategory = 'Passenger';
    } else {
      reportCategory = 'Guest';
    }

    const allowedRoles = ['Passenger', 'Guest', 'User', 'Driver', 'TicketOfficer', 'LostFoundOfficer', 'ComplaintOfficer', 'Admin'];
    const safeRole = allowedRoles.includes(effectiveRole) ? effectiveRole : 'Passenger';

    const item = await FoundItem.create({
      ...req.body,
      bookingId: resolvedBookingId,
      transactionId: resolvedTxnId,
      userEmail: (req.body.userEmail || req.user?.email || '').trim().toLowerCase(),
      postedByRole: safeRole,
      reportCategory,
      isPublished: isStaffPost,
      status: isStaffPost ? (req.body.status || 'Published') : 'Reported',
    });

    if (isStaffPost) {
      await notifyAllUsers({
        type: 'lost_found',
        title_en: `Found Item Posted: ${item.itemName}`,
        title_am: `የተገኘ እቃ ተለጠፈ፡ ${item.itemName_am || item.itemName}`,
        message_en: `Found at ${item.foundLocation} on ${item.foundDate}. Check Lost & Found to claim.`,
        message_am: `በ${item.foundLocation_am || item.foundLocation} በ${item.foundDate} ተገኝቷል።`,
        status: 'info',
        relatedId: item._id.toString(),
        link: '/lost-found',
      });
    } else {
      await notifyAdmin({
        type: 'lost_found',
        title_en: `New Found Item Reported (${reportCategory}): ${item.itemName}`,
        title_am: `አዲስ የተገኘ እቃ ሪፖርት ተደርጓል (${reportCategory})፡ ${item.itemName}`,
        message_en: `Reported by ${item.foundBy} (${item.contactPhone}) at ${item.foundLocation}.${resolvedBookingId ? ` Ticket: ${resolvedBookingId}` : ' (Guest Report)'}`,
        message_am: `በ${item.foundBy} (${item.contactPhone}) በ${item.foundLocation} የተገኘ እቃ ቀርቧል።`,
        status: 'info',
        relatedId: item._id.toString(),
        adminTab: 'lostFoundPanel',
      });

      const officers = await User.find({ role: 'LostFoundOfficer', status: 'Active' }).select('email');
      for (const off of officers) {
        await notifyUser(off.email, {
          type: 'lost_found',
          title_en: `New Found Item Report (${reportCategory}): ${item.itemName}`,
          title_am: `አዲስ የተገኘ እቃ ሪፖርት (${reportCategory})፡ ${item.itemName}`,
          message_en: `Found at ${item.foundLocation} by ${item.foundBy}.`,
          message_am: `በ${item.foundLocation} ተገኝቷል።`,
          status: 'info',
          relatedId: item._id.toString(),
          link: '/lost-found-dashboard',
        });
      }
    }

    res.status(201).json(item);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getFoundItems = async (req, res) => {
  try {
    const foundItems = await FoundItem.find({ isPublished: true }).sort({ createdAt: -1 });
    const lostItemsFound = await LostItem.find({ status: 'Found' }).sort({ createdAt: -1 });

    const combined = [...foundItems, ...lostItemsFound].sort(
      (a, b) => new Date(b.createdAt) - new Date(a.createdAt)
    );
    res.json(combined);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getAdminFoundItems = async (req, res) => {
  try {
    const items = await FoundItem.find().sort({ createdAt: -1 });
    res.json(items.map((doc) => ({ ...doc.toObject(), reportCategory: inferFoundCategory(doc) })));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const updateFoundItemStatus = async (req, res) => {
  try {
    const existing = await FoundItem.findById(req.params.id);
    if (!existing) return res.status(404).json({ message: 'Found item not found' });

    const wasPublished = existing.isPublished;
    const item = await FoundItem.findByIdAndUpdate(req.params.id, req.body, { new: true });

    if (!wasPublished && item.isPublished) {
      await notifyAllUsers({
        type: 'lost_found',
        title_en: `Found Item Published: ${item.itemName}`,
        title_am: `የተገኘ እቃ ይፋ ሆኗል፡ ${item.itemName_am || item.itemName}`,
        message_en: `Category: ${item.category} · Found at ${item.foundLocation}. Visit Lost & Found to claim if yours.`,
        message_am: `በ${item.foundLocation_am || item.foundLocation} የተገኘ እቃ።`,
        status: 'info',
        relatedId: item._id.toString(),
        link: '/lost-found',
      });
    }

    if (req.user) {
      await logActivity({
        userId: req.user._id,
        userEmail: req.user.email,
        userRole: req.user.role,
        category: 'LostFound',
        actionTitle_en: `Updated Found Item: ${item.itemName}`,
        actionTitle_am: `የተገኘ እቃ ዘምኗል: ${item.itemName}`,
        details_en: `Status: ${item.status}${item.isPublished ? ' (Published)' : ''}`,
        status: item.status,
        relatedId: item._id.toString(),
      });
    }

    res.json(item);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const claimFoundItem = async (req, res) => {
  try {
    const { claimedBy, claimPhone, claimNote, transactionId, claimTransactionId } = req.body;
    const rawTxn = String(transactionId || claimTransactionId || '').trim().toUpperCase();
    if (!rawTxn) {
      return res.status(400).json({ message: 'Transaction ID / Ticket ID is required to claim a found item.' });
    }
    const booking = await findBookingByCodeOrTxn(rawTxn);
    if (!booking) {
      return res.status(404).json({ message: 'Invalid Transaction ID / Ticket ID. Please provide a valid booking reference.' });
    }

    const item = await FoundItem.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found' });

    item.claimedBy = claimedBy || req.user?.name || 'Passenger';
    item.claimPhone = claimPhone || '';
    item.claimTransactionId = booking.transactionId || rawTxn;
    item.claimNote = claimNote || '';
    item.status = 'Claim Pending';
    await item.save();

    await notifyAdmin({
      type: 'lost_found',
      title_en: `Found Item Claim Request: ${item.itemName}`,
      title_am: `የተገኘ እቃ መጠየቂያ ቀርቧል፡ ${item.itemName}`,
      message_en: `${item.claimedBy} (${item.claimPhone}, Txn ID: ${item.claimTransactionId}) requested to claim "${item.itemName}". Note: ${item.claimNote}`,
      message_am: `${item.claimedBy} (${item.claimPhone} · ${item.claimTransactionId}) "${item.itemName}" እቃን ለመውሰድ ጠይቋል።`,
      status: 'warning',
      relatedId: item._id.toString(),
      adminTab: 'lostFoundPanel',
    });

    const officers = await User.find({ role: 'LostFoundOfficer', status: 'Active' }).select('email');
    for (const off of officers) {
      await notifyUser(off.email, {
        type: 'lost_found',
        title_en: `Claim Request: ${item.itemName}`,
        title_am: `የእቃ መጠየቂያ፡ ${item.itemName}`,
        message_en: `${item.claimedBy} (${item.claimPhone}) · Txn ID: ${item.claimTransactionId} — ${item.claimNote}`,
        message_am: `${item.claimedBy} (${item.claimPhone}) · ${item.claimTransactionId}`,
        status: 'warning',
        relatedId: item._id.toString(),
        link: '/lost-found-dashboard',
      });
    }

    res.json(item);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const deleteFoundItem = async (req, res) => {
  try {
    await FoundItem.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

// Officer overview, smart matching & communication
const getLostFoundOfficerOverview = async (req, res) => {
  try {
    const [lostItems, foundItems, officers] = await Promise.all([
      LostItem.find().sort({ createdAt: -1 }),
      FoundItem.find().sort({ createdAt: -1 }),
      User.find({ role: 'LostFoundOfficer', status: 'Active' }).select('name email'),
    ]);

    const stats = {
      totalLost: lostItems.length,
      totalFound: foundItems.length,
      pendingReports:
        lostItems.filter((l) => ['Reported', 'Under Review', 'Under Verification'].includes(l.status)).length +
        foundItems.filter((f) => ['Reported', 'Claim Pending', 'Under Verification'].includes(f.status)).length,
      matchedItems:
        lostItems.filter((l) => l.status === 'Matched').length +
        foundItems.filter((f) => f.status === 'Matched').length,
      returnedItems:
        lostItems.filter((l) => l.status === 'Returned').length +
        foundItems.filter((f) => f.status === 'Returned').length,
    };

    // Simple keyword/category matching suggestions
    const suggestedMatches = [];
    for (const lost of lostItems) {
      if (['Returned', 'Closed', 'Matched'].includes(lost.status)) continue;
      for (const found of foundItems) {
        if (['Returned', 'Closed', 'Matched'].includes(found.status)) continue;
        let score = 0;
        if (lost.category && found.category && lost.category.toLowerCase() === found.category.toLowerCase()) score += 40;
        const lWords = `${lost.itemName} ${lost.description}`.toLowerCase().split(/\W+/).filter((w) => w.length > 2);
        const fText = `${found.itemName} ${found.description}`.toLowerCase();
        const wordHits = lWords.filter((w) => fText.includes(w)).length;
        score += Math.min(wordHits * 20, 60);
        if (score >= 40) {
          suggestedMatches.push({ lost, found, score });
        }
      }
    }
    suggestedMatches.sort((a, b) => b.score - a.score);

    res.json({
      stats,
      lostItems: lostItems.map((doc) => ({ ...doc.toObject(), reportCategory: inferLostCategory(doc) })),
      foundItems: foundItems.map((doc) => ({ ...doc.toObject(), reportCategory: inferFoundCategory(doc) })),
      officers,
      suggestedMatches: suggestedMatches.slice(0, 20),
    });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const matchLostAndFound = async (req, res) => {
  try {
    const { lostItemId, foundItemId, note } = req.body;
    const [lost, found] = await Promise.all([
      LostItem.findById(lostItemId),
      FoundItem.findById(foundItemId),
    ]);
    if (!lost || !found) return res.status(404).json({ message: 'Lost or Found item not found.' });

    lost.status = 'Matched';
    lost.matchedFoundItemId = found._id;
    if (note) lost.adminNote = note;
    await lost.save();

    found.status = 'Matched';
    found.matchedLostItemId = lost._id;
    found.isPublished = true;
    await found.save();

    if (lost.userEmail && lost.userEmail !== 'guest@example.com') {
      await notifyUser(lost.userEmail, {
        type: 'lost_found',
        title_en: `Possible Match Found for "${lost.itemName}"!`,
        title_am: `ለ"${lost.itemName}" ተመሳሳይ እቃ ተገኝቷል!`,
        message_en: `Our Lost & Found Officer matched your report with found item "${found.itemName}" (Found at ${found.foundLocation}). Contact ${found.contactPhone} to verify ownership.`,
        message_am: `የጠፋና የተገኘ ክፍል "${found.itemName}" ከሪፖርትዎ ጋር አመሳስሎታል።`,
        status: 'success',
        relatedId: lost._id.toString(),
        link: '/lost-found',
      });
    }

    if (req.user) {
      await logActivity({
        userId: req.user._id,
        userEmail: req.user.email,
        userRole: req.user.role,
        category: 'LostFound',
        actionTitle_en: `Matched Lost (${lost.itemName}) & Found (${found.itemName})`,
        actionTitle_am: `የጠፋ (${lost.itemName}) እና የተገኘ (${found.itemName}) ተዛምደዋል`,
        details_en: `Notified ${lost.userEmail}`,
        status: 'Matched',
        relatedId: lost._id.toString(),
      });
    }

    res.json({ ok: true, lost, found });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const communicateLostFound = async (req, res) => {
  try {
    const { target, recipientEmail, subject, message } = req.body;
    if (!message) return res.status(400).json({ message: 'Message is required' });

    if (target === 'admin') {
      await notifyAdmin({
        type: 'lost_found',
        title_en: `Lost & Found Officer Note: ${subject || 'Update'}`,
        title_am: `ከጠፋ እና የተገኘ ኦፊሰር መልእክት`,
        message_en: `${req.user.name}: ${message}`,
        message_am: `${req.user.name}: ${message}`,
        status: 'info',
        adminTab: 'lostFoundPanel',
      });
    } else if (recipientEmail) {
      await notifyUser(recipientEmail, {
        type: 'lost_found',
        title_en: subject || 'Update from Lost & Found Office',
        title_am: subject || 'ከጠፋ እና የተገኘ ቢሮ መልእክት',
        message_en: `${req.user.name} (Lost & Found Officer): ${message}`,
        message_am: `${req.user.name}: ${message}`,
        status: 'info',
        link: '/notifications',
      });
    } else {
      return res.status(400).json({ message: 'Provide recipientEmail or select Admin.' });
    }

    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = {
  createLostItem,
  getLostItems,
  getMyLostItems,
  updateLostItemStatus,
  deleteLostItem,
  createFoundItem,
  getFoundItems,
  getAdminFoundItems,
  updateFoundItemStatus,
  claimFoundItem,
  deleteFoundItem,
  getLostFoundOfficerOverview,
  matchLostAndFound,
  communicateLostFound,
};
