const Notification = require('../models/Notification');

const getUserNotifications = async (req, res) => {
  try {
    const email = (req.user?.email || req.query.email || '').trim().toLowerCase();
    const filter = email
      ? {
          $or: [
            { recipientRole: 'All' },
            { recipientRole: 'User', recipientEmail: email },
            { recipientRole: 'User', recipientEmail: 'ALL' },
          ],
        }
      : { recipientRole: 'All' };

    const items = await Notification.find(filter).sort({ createdAt: -1 }).limit(100);
    const readerKey = email || 'guest';

    const mapped = items.map((item) => {
      const obj = item.toObject();
      const readByUser =
        obj.recipientRole === 'User' && obj.recipientEmail === email
          ? obj.isRead || (obj.readBy || []).includes(readerKey)
          : (obj.readBy || []).includes(readerKey);
      return { ...obj, isReadByMe: readByUser };
    });

    const unreadCount = mapped.filter((n) => !n.isReadByMe).length;
    res.json({ notifications: mapped, unreadCount });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const getAdminNotifications = async (req, res) => {
  try {
    const notifications = await Notification.find({ recipientRole: 'Admin' })
      .sort({ createdAt: -1 })
      .limit(150);
    const unreadCount = notifications.filter((n) => !n.isRead).length;
    res.json({ notifications, unreadCount });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const markNotificationRead = async (req, res) => {
  try {
    const notif = await Notification.findById(req.params.id);
    if (!notif) return res.status(404).json({ message: 'Notification not found' });

    const email = (req.user?.email || req.body?.email || 'guest').trim().toLowerCase();
    if (notif.recipientRole === 'Admin' || (notif.recipientRole === 'User' && notif.recipientEmail === email)) {
      notif.isRead = true;
    }
    if (!notif.readBy.includes(email)) {
      notif.readBy.push(email);
    }
    await notif.save();
    res.json(notif);
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const markAllRead = async (req, res) => {
  try {
    const scope = req.body?.scope || 'user';
    if (scope === 'admin') {
      if (req.user?.role !== 'Admin') {
        return res.status(403).json({ message: 'Administrator access required' });
      }
      await Notification.updateMany({ recipientRole: 'Admin', isRead: false }, { $set: { isRead: true } });
      return res.json({ ok: true });
    }

    const email = (req.user?.email || req.body?.email || 'guest').trim().toLowerCase();
    const filter = email && email !== 'guest'
      ? {
          $or: [
            { recipientRole: 'All' },
            { recipientRole: 'User', recipientEmail: email },
            { recipientRole: 'User', recipientEmail: 'ALL' },
          ],
        }
      : { recipientRole: 'All' };

    await Notification.updateMany(filter, { $addToSet: { readBy: email } });
    if (email && email !== 'guest') {
      await Notification.updateMany(
        { recipientRole: 'User', recipientEmail: email },
        { $set: { isRead: true } }
      );
    }
    res.json({ ok: true });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

const deleteNotification = async (req, res) => {
  try {
    await Notification.findByIdAndDelete(req.params.id);
    res.json({ message: 'Notification deleted' });
  } catch (err) {
    res.status(500).json({ message: err.message });
  }
};

module.exports = {
  getUserNotifications,
  getAdminNotifications,
  markNotificationRead,
  markAllRead,
  deleteNotification,
};
