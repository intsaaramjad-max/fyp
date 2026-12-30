const fs = require('fs');
const path = require('path');
const BaseService = require('../core/BaseService');
const Validator = require('../core/Validator');
const { ValidationError, NotFoundError } = require('../core/AppError');
const User = require('../models/User');
const Request = require('../models/Request');
const Feedback = require('../models/Feedback');
const Notification = require('../models/Notification');

const DOCUMENT_FILENAME_RE = /^[A-Za-z0-9_-]+-(cnicFront|cnicBack|workshopPics|policeCert|license|utilityBill)-\d+-[a-f0-9]{16}\.(jpg|png|webp|pdf)$/;
const SUPPORTED_DOC_FIELDS = new Set(['cnicFront', 'cnicBack', 'workshopPics', 'policeCert', 'license', 'utilityBill']);

class AdminService extends BaseService {
  constructor(uploadDir = path.join(__dirname, '..', 'uploads')) {
    super();
    this.uploadDir = uploadDir;
  }

  async getStats() {
    const [users, requests, feedbacks] = await Promise.all([
      User.find(),
      Request.find(),
      Feedback.find(),
    ]);

    const drivers = users.filter((u) => u.role === 'DRIVER');
    const mechanics = users.filter((u) => u.role === 'MECHANIC');
    const completed = requests.filter((r) => r.status === 'COMPLETED');
    const active = requests.filter((r) => ['PENDING', 'ACCEPTED', 'IN_PROGRESS'].includes(r.status));
    const revenue = completed.reduce((sum, r) => sum + (parseFloat(r.cost) || 0), 0);
    const avgRating = feedbacks.length > 0
      ? (feedbacks.reduce((sum, f) => sum + f.rating, 0) / feedbacks.length).toFixed(1)
      : 0;
    const sevenAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);

    return {
      stats: {
        totalUsers: users.length,
        totalDrivers: drivers.length,
        totalMechanics: mechanics.length,
        pendingVerification: mechanics.filter((m) => m.verificationStatus === 'PENDING').length,
        approvedMechanics: mechanics.filter((m) => m.verificationStatus === 'APPROVED').length,
        totalRequests: requests.length,
        completedRequests: completed.length,
        activeRequests: active.length,
        totalRevenue: revenue.toFixed(2),
        averageRating: Number(avgRating),
        recentRequests: requests.filter((r) => new Date(r.createdAt) >= sevenAgo).length,
      },
    };
  }

  async listUsers(query = {}) {
    const { role, status } = query;
    const pagination = Validator.parsePagination(query);
    const filter = {};

    if (role !== undefined) {
      if (typeof role !== 'string' || !['DRIVER', 'MECHANIC', 'ADMIN'].includes(role.toUpperCase())) {
        throw new ValidationError('role must be DRIVER, MECHANIC, or ADMIN.');
      }
      filter.role = role.toUpperCase();
    }
    if (status !== undefined) {
      if (typeof status !== 'string' || !['PENDING', 'APPROVED', 'REJECTED'].includes(status.toUpperCase())) {
        throw new ValidationError('status must be PENDING, APPROVED, or REJECTED.');
      }
      filter.verificationStatus = status.toUpperCase();
    }

    let usersQuery = User.find(filter);
    if (pagination) {
      usersQuery = usersQuery.skip(pagination.skip).limit(pagination.limit);
    }
    const users = await usersQuery;
    const safeUsers = users.map((u) => this.sanitizeUser(u));
    const total = pagination ? await User.countDocuments(filter) : users.length;

    return {
      users: safeUsers,
      total,
      ...(pagination ? { page: pagination.page, limit: pagination.limit } : {}),
    };
  }

  async getMechanicDocumentPath(userId, field, index) {
    if (!SUPPORTED_DOC_FIELDS.has(field)) {
      throw new ValidationError('Invalid document field.');
    }

    const user = await User.findOne({ id: userId });
    if (!user || user.role !== 'MECHANIC') {
      throw new NotFoundError('Mechanic not found.');
    }

    let filename;
    if (field === 'workshopPics') {
      if (index === undefined || !/^[0-4]$/.test(index)) {
        throw new ValidationError('A valid workshop photo index is required.');
      }
      filename = user.documents?.workshopPics?.[Number(index)];
    } else {
      if (index !== undefined) {
        throw new ValidationError('Document index is not valid for this field.');
      }
      filename = user.documents?.[field];
    }

    if (
      typeof filename !== 'string'
      || path.basename(filename) !== filename
      || !DOCUMENT_FILENAME_RE.test(filename)
    ) {
      throw new NotFoundError('Document not found.');
    }

    const filePath = path.join(this.uploadDir, filename);
    if (!fs.existsSync(filePath)) {
      throw new NotFoundError('Document file is unavailable.');
    }

    return filePath;
  }

  async verifyMechanic(userId, verificationStatus) {
    if (!['APPROVED', 'REJECTED'].includes(verificationStatus)) {
      throw new ValidationError('Invalid verification status');
    }

    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    if (user.role !== 'MECHANIC') {
      throw new ValidationError('Can only verify mechanics');
    }

    if (verificationStatus === 'APPROVED' && user.verificationStatus !== 'APPROVED') {
      const docs = user.documents;
      if (!docs?.cnicFront || !docs.cnicBack || !docs.license || !docs.utilityBill || !docs.policeCert ||
          docs.workshopPics?.length !== 5 || !user.faceVerified || user.biometricMatchStatus !== 'MATCH') {
        throw new ValidationError('All documents and a successful CNIC face check are required.');
      }
    }
    user.verificationStatus = verificationStatus;
    user.verifiedAt = verificationStatus === 'APPROVED' ? new Date().toISOString() : null;
    await user.save();
    await this.notify(user.id, 'Mechanic application', 'Your verification was ' + verificationStatus.toLowerCase() + '.');

    return {
      message: `Mechanic ${verificationStatus.toLowerCase()} successfully`,
      user: this.sanitizeUser(user),
    };
  }

  async deactivateUser(userId, actorId) {
    if (userId === actorId) {
      throw new ValidationError('Admins cannot deactivate their own active account.');
    }
    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.isActive = false;
    user.deletedAt = new Date().toISOString();
    await user.save();
    return { message: 'User deactivated successfully' };
  }

  async setUserActiveStatus(userId, isActive, actorId) {
    if (typeof isActive !== 'boolean') {
      throw new ValidationError('isActive must be a boolean.');
    }
    if (!isActive && userId === actorId) {
      throw new ValidationError('Admins cannot block their own active account.');
    }
    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    if (!isActive) user.tokenVersion = (user.tokenVersion || 0) + 1;
    user.isActive = isActive;
    user.deletedAt = user.isActive ? null : new Date().toISOString();
    await user.save();
    return {
      message: user.isActive ? 'User unblocked successfully' : 'User blocked successfully',
      user: this.sanitizeUser(user),
    };
  }

  async getUserRequests(userId) {
    const requests = await Request.find({
      $or: [{ driverId: userId }, { mechanicId: userId }],
    }).sort({ createdAt: -1 });
    return { requests };
  }

  async listRequests(requestedStatus, query = {}) {
    if (requestedStatus !== undefined && typeof requestedStatus !== 'string') {
      throw new ValidationError('Status must be a single value');
    }

    const pagination = Validator.parsePagination(query);
    const status = (requestedStatus || 'ALL').toUpperCase();
    const statusFilters = {
      ALL: null,
      PENDING: 'PENDING',
      ACTIVE: { $in: ['ACCEPTED', 'IN_PROGRESS'] },
      COMPLETED: 'COMPLETED',
    };
    if (!Object.prototype.hasOwnProperty.call(statusFilters, status)) {
      throw new ValidationError('Status must be ALL, PENDING, ACTIVE, or COMPLETED');
    }

    const requestFilter = statusFilters[status] ? { status: statusFilters[status] } : {};
    let dbQuery = Request.find(requestFilter).sort({ createdAt: -1 });
    if (pagination && typeof dbQuery.skip === 'function') {
      dbQuery = dbQuery.skip(pagination.skip).limit(pagination.limit);
    }
    const requests = await dbQuery.lean();
    const participantIds = [...new Set(
      requests.flatMap((request) => [request.driverId, request.mechanicId]).filter(Boolean),
    )];
    const participants = await User.find({ id: { $in: participantIds } })
      .select('id fullName role')
      .lean();
    const usersById = new Map(participants.map((participant) => [participant.id, participant]));

    const enrichedRequests = requests.map((request) => {
      const { _id, __v, ...safeRequest } = request;
      const driver = usersById.get(request.driverId);
      const mechanic = usersById.get(request.mechanicId);
      return {
        ...safeRequest,
        driverName: driver?.role === 'DRIVER' ? driver.fullName : null,
        mechanicName: mechanic?.role === 'MECHANIC' ? mechanic.fullName : request.mechanicName || null,
      };
    });

    const total = pagination && typeof Request.countDocuments === 'function'
      ? await Request.countDocuments(requestFilter)
      : enrichedRequests.length;
    return {
      requests: enrichedRequests,
      total,
      ...(pagination ? { page: pagination.page, limit: pagination.limit } : {}),
    };
  }

  async getPaymentsSummary() {
    const completed = await Request.find({ status: 'COMPLETED' }).sort({ completedAt: -1 });
    const totalRevenue = completed.reduce((sum, item) => sum + (parseFloat(item.cost) || 0), 0);
    const platformCommission = completed.reduce((sum, item) => sum + (Number(item.securityFee) || 0), 0);
    return {
      summary: {
        totalTransactions: completed.length,
        totalRevenue: totalRevenue.toFixed(2),
        serviceCharges: totalRevenue.toFixed(2),
        mechanicEarnings: totalRevenue.toFixed(2),
        customerTotal: (totalRevenue + platformCommission).toFixed(2),
        platformCommission: platformCommission.toFixed(2),
        paymentStatus: 'DIRECT_PAYMENT',
        refunds: 0,
      },
      payments: completed,
    };
  }

  async listFeedback(query = {}) {
    const pagination = Validator.parsePagination(query);
    let dbQuery = Feedback.find().sort({ createdAt: -1 });
    if (pagination && typeof dbQuery.skip === 'function') {
      dbQuery = dbQuery.skip(pagination.skip).limit(pagination.limit);
    }
    const feedback = await dbQuery;
    const total = pagination && typeof Feedback.countDocuments === 'function'
      ? await Feedback.countDocuments()
      : feedback.length;
    return {
      feedback,
      total,
      ...(pagination ? { page: pagination.page, limit: pagination.limit } : {}),
    };
  }

  async sendNotification({ userId, title, body, type }) {
    if (
      !Validator.isStringWithin(userId, 1, 128)
      || !Validator.isStringWithin(title, 1, 120)
      || !Validator.isStringWithin(body, 1, 1000)
      || (type !== undefined && !Validator.isStringWithin(type, 1, 40))
    ) {
      throw new ValidationError('userId, title and body are required');
    }

    this.requireFound(await User.findOne({ id: userId }), 'Recipient not found');
    const notification = await Notification.create({
      userId,
      title: title.trim(),
      body: body.trim(),
      type: type || 'admin',
    });
    return { message: 'Notification sent', notification };
  }
}

module.exports = AdminService;
