const Announcement = require('../models/Announcement');
const { notifyAllUsers } = require('../services/notificationService');

const getAnnouncements = async (req, res) => {
  try {
    res.json(await Announcement.find().sort({ createdAt: -1 }));
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const createAnnouncement = async (req, res) => {
  try {
    const ann = await Announcement.create(req.body);
    await notifyAllUsers({
      type: 'announcement',
      title_en: ann.title_en || ann.title || 'New Station Announcement',
      title_am: ann.title_am || ann.title_en || ann.title || 'አዲስ የጣቢያ ማስታወቂያ',
      message_en: ann.body_en || ann.body || '',
      message_am: ann.body_am || ann.body_en || ann.body || '',
      status: 'info',
      relatedId: ann._id.toString(),
      link: '/announcements',
    });
    res.status(201).json(ann);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const updateAnnouncement = async (req, res) => {
  try {
    const updated = await Announcement.findByIdAndUpdate(req.params.id, req.body, { new: true });
    if (!updated) return res.status(404).json({ message: 'Announcement not found' });
    res.json(updated);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const deleteAnnouncement = async (req, res) => {
  try {
    await Announcement.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

module.exports = { getAnnouncements, createAnnouncement, updateAnnouncement, deleteAnnouncement };
