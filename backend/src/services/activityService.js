const ActivityLog = require('../models/ActivityLog');

async function logActivity({
  userId,
  userEmail = '',
  userRole = 'Passenger',
  category = 'System',
  actionTitle_en,
  actionTitle_am = '',
  details_en = '',
  details_am = '',
  status = 'Completed',
  relatedId = '',
}) {
  try {
    if (!actionTitle_en) return null;
    return await ActivityLog.create({
      ...(userId ? { userId } : {}),
      userEmail: String(userEmail || '').trim().toLowerCase(),
      userRole,
      category,
      actionTitle_en,
      actionTitle_am: actionTitle_am || actionTitle_en,
      details_en,
      details_am: details_am || details_en,
      status,
      relatedId: String(relatedId || ''),
    });
  } catch (err) {
    console.error('Activity log write skipped:', err.message);
    return null;
  }
}

module.exports = { logActivity };
