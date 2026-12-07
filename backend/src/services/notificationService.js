const Notification = require('../models/Notification');

async function createNotification(payload) {
  try {
    return await Notification.create(payload);
  } catch (err) {
    console.error('Notification creation error:', err.message);
    return null;
  }
}

async function notifyAdmin({
  type = 'system',
  title_en,
  title_am = '',
  message_en,
  message_am = '',
  status = 'info',
  relatedId = '',
  adminTab = '',
}) {
  return createNotification({
    recipientRole: 'Admin',
    recipientEmail: '',
    type,
    title_en,
    title_am,
    message_en,
    message_am,
    status,
    relatedId,
    adminTab,
    isRead: false,
  });
}

async function notifyUser(email, {
  type = 'system',
  title_en,
  title_am = '',
  message_en,
  message_am = '',
  status = 'info',
  relatedId = '',
  link = '/notifications',
}) {
  if (!email) return null;
  return createNotification({
    recipientRole: 'User',
    recipientEmail: email.toLowerCase(),
    type,
    title_en,
    title_am,
    message_en,
    message_am,
    status,
    relatedId,
    link,
    isRead: false,
  });
}

async function notifyAllUsers({
  type = 'system',
  title_en,
  title_am = '',
  message_en,
  message_am = '',
  status = 'info',
  relatedId = '',
  link = '/notifications',
}) {
  return createNotification({
    recipientRole: 'All',
    recipientEmail: 'ALL',
    type,
    title_en,
    title_am,
    message_en,
    message_am,
    status,
    relatedId,
    link,
    isRead: false,
  });
}

module.exports = {
  createNotification,
  notifyAdmin,
  notifyUser,
  notifyAllUsers,
};
