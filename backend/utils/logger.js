const ActivityLog = require('../models/ActivityLog');

const logActivity = async ({ userId, role, action, details, ip, status = 'success' }) => {
  try {
    if (ActivityLog) {
      await ActivityLog.create({
        user: userId || null,
        role: role || 'guest',
        action,
        details: typeof details === 'object' ? JSON.stringify(details) : details,
        ip: ip || 'unknown',
        status,
        timestamp: new Date(),
      });
    }
  } catch (err) {
    console.error('Failed to log activity to database:', err.message);
  }
};

module.exports = {
  logActivity,
};
