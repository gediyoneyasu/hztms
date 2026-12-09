const Schedule = require('../models/Schedule');
const ScheduleDocument = require('../models/ScheduleDocument');
const User = require('../models/User');
const { notifyAllUsers } = require('../services/notificationService');

const getSchedules = async (req, res) => {
  try {
    const { from, to, q } = req.query;
    const schedules = await Schedule.find()
      .populate('assignedDriverId', 'name phone licenseNumber email')
      .sort({ createdAt: -1 });
    let filtered = schedules;

    if (from) {
      const f = from.trim().toLowerCase();
      filtered = filtered.filter((s) =>
        (s.from || 'hossana').toLowerCase().includes(f) ||
        (s.from_am || '').toLowerCase().includes(f)
      );
    }
    if (to) {
      const t = to.trim().toLowerCase();
      filtered = filtered.filter((s) =>
        (s.to || '').toLowerCase().includes(t) ||
        (s.to_am || '').toLowerCase().includes(t)
      );
    }
    if (q) {
      const term = q.trim().toLowerCase();
      filtered = filtered.filter((s) =>
        [s.busId, s.from, s.from_am, s.to, s.to_am, s.busType, s.departure, s.assignedDriverName]
          .filter(Boolean)
          .some((v) => v.toLowerCase().includes(term))
      );
    }

    res.json(filtered);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const createSchedule = async (req, res) => {
  try {
    const payload = { ...req.body };
    if (payload.assignedDriverId) {
      const driver = await User.findById(payload.assignedDriverId).select('name phone');
      if (driver) {
        payload.assignedDriverName = driver.name;
        payload.assignedDriverPhone = driver.phone || '';
      }
    } else {
      delete payload.assignedDriverId;
    }

    const schedule = await Schedule.create(payload);
    await notifyAllUsers({
      type: 'schedule',
      title_en: `New Schedule: ${schedule.from || 'Hossana'} → ${schedule.to} (${schedule.departure})`,
      title_am: `አዲስ የጉዞ መርሃ ግብር፡ ${schedule.from_am || schedule.from || 'ሆሳና'} → ${schedule.to_am || schedule.to} (${schedule.departure})`,
      message_en: `Bus ${schedule.busId} · Departure: ${schedule.departure} · Arrival: ${schedule.arrival} · Fare: ETB ${schedule.price}`,
      message_am: `አውቶቡስ ${schedule.busId} · መነሻ፡ ${schedule.departure} · ዋጋ፡ ${schedule.price} ብር`,
      status: 'info',
      relatedId: schedule._id.toString(),
      link: '/schedules',
    });
    res.status(201).json(schedule);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const updateSchedule = async (req, res) => {
  try {
    const payload = { ...req.body };
    if (payload.assignedDriverId) {
      const driver = await User.findById(payload.assignedDriverId).select('name phone');
      if (driver) {
        payload.assignedDriverName = driver.name;
        payload.assignedDriverPhone = driver.phone || '';
      }
    }
    const updated = await Schedule.findByIdAndUpdate(req.params.id, payload, { new: true });
    if (!updated) return res.status(404).json({ message: 'Schedule not found' });
    res.json(updated);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const deleteSchedule = async (req, res) => {
  try {
    await Schedule.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const updateScheduleStatus = async (req, res) => {
  try {
    const s = await Schedule.findById(req.params.id);
    if (!s) return res.status(404).json({ message: 'Schedule not found' });
    if (req.body.status !== undefined) s.status = req.body.status;
    if (req.body.assignedDriverId !== undefined) {
      if (req.body.assignedDriverId) {
        const driver = await User.findById(req.body.assignedDriverId).select('name phone');
        s.assignedDriverId = req.body.assignedDriverId;
        s.assignedDriverName = driver?.name || '';
        s.assignedDriverPhone = driver?.phone || '';
      } else {
        s.assignedDriverId = undefined;
        s.assignedDriverName = '';
        s.assignedDriverPhone = '';
      }
    }
    res.json(await s.save());
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const getScheduleDocuments = async (req, res) => {
  try {
    const docs = await ScheduleDocument.find().sort({ createdAt: -1 });
    res.json(docs);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const createScheduleDocument = async (req, res) => {
  try {
    const doc = await ScheduleDocument.create(req.body);
    await notifyAllUsers({
      type: 'schedule',
      title_en: `Official Schedule Uploaded: ${doc.title_en}`,
      title_am: `ይፋዊ የመርሃ ግብር ሰነድ ተለጠፈ፡ ${doc.title_am || doc.title_en}`,
      message_en: doc.description_en || `Category: ${doc.category}. Check the Schedules page to view or download.`,
      message_am: doc.description_am || `መደብ፡ ${doc.category}። ለማየት ወይም ለማውረድ የመርሃ ግብሮች ገጽን ይጎብኙ።`,
      status: 'info',
      relatedId: doc._id.toString(),
      link: '/schedules',
    });
    res.status(201).json(doc);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const deleteScheduleDocument = async (req, res) => {
  try {
    await ScheduleDocument.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

module.exports = {
  getSchedules,
  createSchedule,
  updateSchedule,
  deleteSchedule,
  updateScheduleStatus,
  getScheduleDocuments,
  createScheduleDocument,
  deleteScheduleDocument,
};
