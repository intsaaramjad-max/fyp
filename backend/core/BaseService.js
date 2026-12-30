const Notification = require('../models/Notification');
const { NotFoundError } = require('./AppError');

/**
 * Base service class providing shared domain helpers, sanitization, and logging.
 */
class BaseService {
  sanitizeUser(user) {
    const userJson = typeof user?.toJSON === 'function' ? user.toJSON() : { ...(user || {}) };
    delete userJson.password;
    if (user?.firebaseUid && user.firebasePhone) userJson.phoneVerified = true;
    delete userJson.firebaseUid;
    delete userJson.firebasePhone;
    delete userJson.avatarFilename;
    delete userJson.tokenVersion;
    return userJson;
  }

  isRequestParticipant(request, user) {
    if (!request || !user) return false;
    return (
      user.role === 'ADMIN'
      || request.driverId === user.id
      || (user.role === 'MECHANIC' && request.mechanicId === user.id)
    );
  }

  requireFound(record, message = 'Resource not found.') {
    if (!record) throw new NotFoundError(message);
    return record;
  }

  async notify(userId, title, body, type = 'info') {
    try {
      const notif = new Notification({ userId, title, body, type });
      await notif.save();
      return notif;
    } catch (error) {
      this.logError('Failed to save notification', error);
      return null;
    }
  }

  logError(context, error) {
    console.error(`${context}:`, error?.name || 'UnknownError', error?.code || 'unknown');
  }
}

module.exports = BaseService;
