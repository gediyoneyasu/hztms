const Message = require('../models/Message');
const { notifyAdmin, notifyUser } = require('../services/notificationService');

const getMessages = async (req, res) => {
  try {
    res.json(await Message.find().sort({ createdAt: -1 }));
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const getMyMessages = async (req, res) => {
  try {
    const email = (req.params.email || '').trim().toLowerCase();
    const msgs = await Message.find({
      email: new RegExp(`^${email.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`, 'i')
    }).sort({ createdAt: -1 });
    res.json(msgs);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const createMessage = async (req, res) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    const msg = await Message.create({ ...req.body, email });

    await notifyAdmin({
      type: 'contact',
      title_en: `New Contact Message from ${msg.name}`,
      title_am: `አዲስ የመገናኛ መልእክት ከ${msg.name}`,
      message_en: `${msg.subject ? `[${msg.subject}] ` : ''}${msg.message} (${msg.email})`,
      message_am: `${msg.message} (${msg.email})`,
      status: 'info',
      relatedId: msg._id.toString(),
      adminTab: 'messages',
    });

    if (email) {
      await notifyUser(email, {
        type: 'contact',
        title_en: 'Contact Message Received',
        title_am: 'መልእክትዎ ደርሶናል',
        message_en: `Thank you ${msg.name}. Your message has been delivered to HZTMS Admin. Replies will appear in your Dashboard & Notifications.`,
        message_am: `አመሰግናለሁ ${msg.name}። መልእክትዎ ለአስተዳዳሪው ደርሷል። ምላሹን በዳሽቦርድ እና በማሳወቂያ ገጽዎ ላይ ያገኙታል።`,
        status: 'info',
        relatedId: msg._id.toString(),
        link: '/dashboard',
      });
    }

    res.status(201).json(msg);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const replyMessage = async (req, res) => {
  try {
    const { adminResponse, status } = req.body;
    const msg = await Message.findById(req.params.id);
    if (!msg) return res.status(404).json({ message: 'Message not found' });

    msg.adminResponse = adminResponse ?? msg.adminResponse;
    msg.status = status || 'Replied';
    msg.repliedAt = new Date();
    const saved = await msg.save();

    if (msg.email) {
      await notifyUser(msg.email, {
        type: 'contact',
        title_en: `Reply from HZTMS Admin${msg.subject ? `: ${msg.subject}` : ''}`,
        title_am: `ከHZTMS አስተዳዳሪ የተላከ ምላሽ`,
        message_en: `Admin replied to your message: "${msg.adminResponse}"`,
        message_am: `አስተዳዳሪው ለመልእክትዎ ምላሽ ሰጥቷል፡ "${msg.adminResponse}"`,
        status: 'success',
        relatedId: msg._id.toString(),
        link: '/dashboard',
      });
    }

    res.json(saved);
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

const deleteMessage = async (req, res) => {
  try {
    await Message.findByIdAndDelete(req.params.id);
    res.json({ message: 'Deleted' });
  } catch (e) {
    res.status(500).json({ message: e.message });
  }
};

module.exports = { getMessages, getMyMessages, createMessage, replyMessage, deleteMessage };
