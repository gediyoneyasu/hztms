const LostItem = require('../models/LostItem');
const FoundItem = require('../models/FoundItem');
const Booking = require('../models/Booking');
const { notifyAdmin, notifyUser, notifyAllUsers } = require('../services/notificationService');

const createLostItem = async (req, res) => {
  try {
    let { bookingId, userEmail, itemName, lostLocation } = req.body;

    if (!bookingId || ['ADMIN-OFFICE', 'ADMIN-ADDED', 'DIRECT-REPORT'].includes(bookingId)) {
      bookingId = bookingId === 'ADMIN-ADDED' ? 'ADMIN-ADDED' : 'DIRECT-REPORT';
    } else {
      const booking = await Booking.findOne({ ticketCode: bookingId });
      if (!booking) return res.status(404).json({ message: 'Invalid Ticket ID. No booking found.' });
    }

    const finalEmail = (userEmail || 'guest@example.com').trim().toLowerCase();
    const item = await LostItem.create({ ...req.body, bookingId, userEmail: finalEmail });

    if (bookingId !== 'ADMIN-ADDED') {
      await notifyAdmin({
        type: 'lost_found',
        title_en: `Lost Item Reported: ${itemName}`,
        title_am: `የጠፋ እቃ ተመዝግቧል፡ ${itemName}`,
        message_en: `Reported by ${finalEmail} (${item.contactPhone}) at ${lostLocation}. Ticket: ${bookingId}.`,
        message_am: `በ${finalEmail} (${item.contactPhone}) በ${lostLocation} የጠፋ እቃ ሪፖርት ተደርጓል።`,
        status: 'warning',
        relatedId: item._id.toString(),
        adminTab: 'lostItems',
      });

      if (finalEmail !== 'guest@example.com') {
        await notifyUser(finalEmail, {
          type: 'lost_found',
          title_en: `Lost Item Report Received: ${itemName}`,
          title_am: `የጠፋ እቃ ሪፖርትዎ ደርሷል፡ ${itemName}`,
          message_en: `We received your lost item report for "${itemName}". We will notify you as soon as there is an update.`,
          message_am: `የ"${itemName}" የጠፋ እቃ ሪፖርትዎ ደርሶናል። አዲስ መረጃ ሲኖር እናሳውቅዎታለን።`,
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
    res.json(await LostItem.find().sort({ createdAt: -1 }));
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getMyLostItems = async (req, res) => {
  try {
    const email = (req.params.email || '').trim().toLowerCase();
    const items = await LostItem.find({
      userEmail: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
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

    if (item.userEmail && item.userEmail !== 'guest@example.com' && item.userEmail !== 'admin@hztms.com') {
      const notifStatus = item.status === 'Rejected' ? 'rejected' : ['Found', 'Returned'].includes(item.status) ? 'success' : 'info';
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
    const isAdminPost = req.body.postedByRole === 'Admin' || req.body.isPublished === true;
    const item = await FoundItem.create({
      ...req.body,
      postedByRole: isAdminPost ? 'Admin' : 'User',
      isPublished: isAdminPost,
      status: isAdminPost ? (req.body.status || 'Published') : 'Reported',
    });

    if (isAdminPost) {
      await notifyAllUsers({
        type: 'lost_found',
        title_en: `Found Item Posted: ${item.itemName}`,
        title_am: `የተገኘ እቃ ተለጠፈ፡ ${item.itemName_am || item.itemName}`,
        message_en: `Found at ${item.foundLocation} on ${item.foundDate}. Check Lost & Found to claim.`,
        message_am: `በ${item.foundLocation_am || item.foundLocation} በ${item.foundDate} ተገኝቷል። ለመጠየቅ የጠፋ እና የተገኘ ገጽን ይመልከቱ።`,
        status: 'info',
        relatedId: item._id.toString(),
        link: '/lost-found',
      });
    } else {
      await notifyAdmin({
        type: 'lost_found',
        title_en: `New Found Item Reported: ${item.itemName}`,
        title_am: `አዲስ የተገኘ እቃ ሪፖርት ተደርጓል፡ ${item.itemName}`,
        message_en: `Reported by ${item.foundBy} (${item.contactPhone}) at ${item.foundLocation}. Review to publish.`,
        message_am: `በ${item.foundBy} (${item.contactPhone}) በ${item.foundLocation} የተገኘ እቃ ቀርቧል።`,
        status: 'info',
        relatedId: item._id.toString(),
        adminTab: 'foundItems',
      });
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
    res.json(await FoundItem.find().sort({ createdAt: -1 }));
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
        message_am: `በ${item.foundLocation_am || item.foundLocation} የተገኘ እቃ። የእርስዎ ከሆነ ለመጠየቅ የጠፋ እና የተገኘ ገጽን ይጎብኙ።`,
        status: 'info',
        relatedId: item._id.toString(),
        link: '/lost-found',
      });
    }

    res.json(item);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const claimFoundItem = async (req, res) => {
  try {
    const { claimedBy, claimPhone, claimNote } = req.body;
    const item = await FoundItem.findById(req.params.id);
    if (!item) return res.status(404).json({ message: 'Item not found' });

    item.claimedBy = claimedBy || 'Passenger';
    item.claimPhone = claimPhone || '';
    item.claimNote = claimNote || '';
    item.status = 'Claim Pending';
    await item.save();

    await notifyAdmin({
      type: 'lost_found',
      title_en: `Found Item Claim Request: ${item.itemName}`,
      title_am: `የተገኘ እቃ መጠየቂያ ቀርቧል፡ ${item.itemName}`,
      message_en: `${item.claimedBy} (${item.claimPhone}) requested to claim "${item.itemName}". Note: ${item.claimNote}`,
      message_am: `${item.claimedBy} (${item.claimPhone}) "${item.itemName}" እቃን ለመውሰድ ጠይቋል።`,
      status: 'warning',
      relatedId: item._id.toString(),
      adminTab: 'foundItems',
    });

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
};
