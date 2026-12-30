const BaseService = require('../core/BaseService');
const Validator = require('../core/Validator');
const {
  ValidationError,
  ConflictError,
  AuthorizationError,
  NotFoundError,
} = require('../core/AppError');
const User = require('../models/User');
const Request = require('../models/Request');
const Feedback = require('../models/Feedback');
const Message = require('../models/Message');
const Notification = require('../models/Notification');
const SupportTicket = require('../models/SupportTicket');

class EngagementService extends BaseService {
  // ── Feedback ──────────────────────────────────────────────────────────────
  async submitFeedback(driverId, { requestId, mechanicId, rating, comment }) {
    if (
      !Validator.isValidResourceId(requestId)
      || !Validator.isValidResourceId(mechanicId)
      || !Number.isInteger(Number(rating))
    ) {
      throw new ValidationError('requestId, mechanicId, and an integer rating are required');
    }
    if (Number(rating) < 1 || Number(rating) > 5) {
      throw new ValidationError('Rating must be between 1 and 5');
    }
    if (comment !== undefined && (typeof comment !== 'string' || comment.length > 2000)) {
      throw new ValidationError('comment must be a string of at most 2000 characters.');
    }

    const request = await Request.findOne({ id: requestId, driverId });
    if (!request) throw new NotFoundError('Request not found or not authorized');
    if (request.status !== 'COMPLETED') throw new ValidationError('Can only review completed requests');
    if (request.mechanicId !== mechanicId) {
      throw new ValidationError('The mechanic does not match the completed request.');
    }

    const existingFeedback = await Feedback.findOne({ requestId });
    if (existingFeedback) {
      throw new ValidationError('Already submitted feedback for this request');
    }

    const newFeedback = new Feedback({
      requestId,
      mechanicId,
      driverId,
      rating: Number(rating),
      comment: comment || '',
      serviceType: request.serviceType,
    });
    try {
      await newFeedback.save();
    } catch (error) {
      if (error.code === 11000 && error.keyPattern?.requestId) {
        throw new ValidationError('Already submitted feedback for this request');
      }
      throw error;
    }

    await this.notify(
      mechanicId,
      '⭐ New Rating Received',
      `You received a ${rating}-star rating for ${request.serviceType}.`,
      'info',
    );
    return { message: 'Feedback submitted successfully', feedback: newFeedback };
  }

  async getMechanicFeedback(mechanicId) {
    const list = await Feedback.find({ mechanicId }).sort({ createdAt: -1 });
    const avg = list.length > 0 ? (list.reduce((sum, f) => sum + f.rating, 0) / list.length).toFixed(1) : 0;
    const completedJobs = await Request.countDocuments({ mechanicId, status: 'COMPLETED' });
    const trustScore = list.length ? Math.round(Number(avg) * 16 + Math.min(20, completedJobs)) : null;
    const breakdown = { 1: 0, 2: 0, 3: 0, 4: 0, 5: 0 };
    list.forEach((f) => {
      breakdown[f.rating] = (breakdown[f.rating] || 0) + 1;
    });
    return {
      feedback: list,
      stats: { completedJobs, trustScore, totalReviews: list.length, averageRating: Number(avg), ratingBreakdown: breakdown },
    };
  }

  async getRequestFeedback(requestId, actor) {
    const request = await Request.findOne({ id: requestId });
    if (!request || !this.isRequestParticipant(request, actor)) {
      throw new NotFoundError('Request not found');
    }
    const fb = await Feedback.findOne({ requestId });
    return { feedback: fb || null, hasReviewed: Boolean(fb) };
  }

  // ── Chat ──────────────────────────────────────────────────────────────────
  async sendMessage(actor, { requestId, text }, io = null) {
    if (!Validator.isValidResourceId(requestId) || typeof text !== 'string' || !text.trim()) {
      throw new ValidationError('requestId and text are required');
    }
    if (text.trim().length > 2000) {
      throw new ValidationError('Messages must be 2000 characters or fewer.');
    }

    const request = await Request.findOne({ id: requestId });
    if (!request || !this.isRequestParticipant(request, actor) || request.status === 'CANCELLED') {
      throw new NotFoundError('Chat not found');
    }

    if (!request.mechanicId) throw new ConflictError('Chat opens once a mechanic is assigned.');
    const msg = new Message({
      requestId,
      senderId: actor.id,
      senderRole: actor.role,
      text: text.trim(),
    });
    await msg.save();

    if (io) {
      const payload = {
        requestId,
        chatMessage: typeof msg.toJSON === 'function' ? msg.toJSON() : msg,
      };
      io.to(`request_${requestId}`).emit('chat:message', payload);
      const peerId = request.driverId === actor.id ? request.mechanicId : request.driverId;
      if (peerId) {
        io.to(`user_${peerId}`).emit('chat:message', payload);
      }
    }

    return { message: 'Message sent', chatMessage: msg };
  }

  async getMessages(requestId, actor) {
    const request = await Request.findOne({ id: requestId });
    if (!request || !this.isRequestParticipant(request, actor)) {
      throw new NotFoundError('Chat not found');
    }
    const messages = await Message.find({ requestId }).sort({ createdAt: 1 });
    return { messages };
  }

  async markMessagesRead(requestId, actor, io, messageIds) {
    const request = await Request.findOne({ id: requestId });
    if (!request || !this.isRequestParticipant(request, actor)) {
      throw new NotFoundError('Chat not found');
    }
    if (actor.id !== request.driverId && actor.id !== request.mechanicId) {
      throw new AuthorizationError('Only a chat participant can acknowledge messages.');
    }
    if (messageIds !== undefined && (!Array.isArray(messageIds) || messageIds.length > 100 ||
        !messageIds.every(id => typeof id === 'string' && id.length <= 80))) {
      throw new ValidationError('Invalid message IDs.');
    }
    const peer = actor.id === request.driverId ? request.mechanicId : request.driverId;
    const filter = { requestId, senderId: peer, isRead: false };
    if (messageIds) filter.id = { $in: messageIds };
    if (peer) {
      const result = await Message.updateMany(filter, { $set: { isRead: true } });
      if (result?.modifiedCount && io) io.to('user_' + peer).emit('chat:read', { requestId });
    }
    return { message: 'Messages marked as read' };
  }

  // ── Notifications ─────────────────────────────────────────────────────────
  async listNotifications(userId) {
    const [notifications, unreadCount] = await Promise.all([
      Notification.find({ userId }).sort({ createdAt: -1 }).limit(50),
      Notification.countDocuments({ userId, isRead: false }),
    ]);
    return { notifications, unreadCount };
  }

  async markAllNotificationsRead(userId) {
    await Notification.updateMany({ userId }, { $set: { isRead: true } });
    return { message: 'All notifications marked as read' };
  }

  async markNotificationRead(notificationId, userId) {
    const notif = await Notification.findOneAndUpdate(
      { id: notificationId, userId },
      { $set: { isRead: true } },
      { returnDocument: 'after' },
    );
    this.requireFound(notif, 'Notification not found');
    return { message: 'Notification marked as read', notification: notif };
  }

  // ── Earnings ──────────────────────────────────────────────────────────────
  async getMechanicEarnings(mechanicId, actor) {
    if (actor.role !== 'ADMIN' && (actor.role !== 'MECHANIC' || actor.id !== mechanicId)) {
      throw new AuthorizationError("Not authorized to view this mechanic's earnings");
    }
    if (actor.role === 'MECHANIC') {
      const mechanic = await User.findOne({ id: actor.id }).select('verificationStatus isActive');
      if (!mechanic || mechanic.isActive === false || mechanic.verificationStatus !== 'APPROVED') {
        throw new AuthorizationError('Admin approval is required to view mechanic earnings.');
      }
    }

    const completed = await Request.find({ mechanicId, status: 'COMPLETED' });
    const totalEarnings = completed.reduce((sum, r) => sum + (parseFloat(r.cost) || 0), 0);
    const today = new Date().toISOString().slice(0, 10);
    const weekAgo = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
    const monthStart = new Date();
    monthStart.setDate(1);
    monthStart.setHours(0, 0, 0, 0);

    const todayJobs = completed.filter((r) => r.completedAt?.startsWith(today));
    const weekJobs = completed.filter((r) => new Date(r.completedAt) >= weekAgo);
    const monthJobs = completed.filter((r) => new Date(r.completedAt) >= monthStart);

    const dailyData = [];
    for (let i = 6; i >= 0; i -= 1) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const ds = d.toISOString().slice(0, 10);
      const dj = completed.filter((r) => r.completedAt?.startsWith(ds));
      dailyData.push({
        date: ds,
        label: d.toLocaleDateString('en-US', { weekday: 'short' }),
        earnings: dj.reduce((sum, r) => sum + (parseFloat(r.cost) || 0), 0),
        jobs: dj.length,
      });
    }

    const mFeedback = await Feedback.find({ mechanicId });
    const avgRating = mFeedback.length > 0
      ? (mFeedback.reduce((sum, f) => sum + f.rating, 0) / mFeedback.length).toFixed(1)
      : 0;

    const recentJobs = completed
      .sort((a, b) => new Date(b.completedAt) - new Date(a.completedAt))
      .slice(0, 10)
      .map((r) => ({
        id: r.id,
        serviceType: r.serviceType,
        cost: r.cost,
        completedAt: r.completedAt,
        location: r.location,
      }));

    return {
      summary: {
        totalEarnings: totalEarnings.toFixed(2),
        todayEarnings: todayJobs.reduce((sum, r) => sum + (parseFloat(r.cost) || 0), 0).toFixed(2),
        weekEarnings: weekJobs.reduce((sum, r) => sum + (parseFloat(r.cost) || 0), 0).toFixed(2),
        monthEarnings: monthJobs.reduce((sum, r) => sum + (parseFloat(r.cost) || 0), 0).toFixed(2),
        totalJobs: completed.length,
        todayJobs: todayJobs.length,
        weekJobs: weekJobs.length,
        avgRating: Number(avgRating),
        totalReviews: mFeedback.length,
      },
      dailyBreakdown: dailyData,
      recentJobs,
    };
  }

  // ── Support ───────────────────────────────────────────────────────────────
  async createSupportTicket(actor, { message, subject = '', category = 'General' }) {
    if (!Validator.isStringWithin(subject, 0, 150) || !Validator.isStringWithin(category, 1, 80)) {
      throw new ValidationError('Check the support subject and category.');
    }
    if (!Validator.isStringWithin(message, 1, 4000)) {
      throw new ValidationError('Message must contain 1 to 4000 characters.');
    }

    const user = await User.findOne({ id: actor.id });
    const ticket = new SupportTicket({
      userId: actor.id,
      userEmail: actor.email,
      userName: user ? user.fullName : '',
      message: message.trim(),
      subject: subject.trim(),
      category: category.trim(),
    });
    await ticket.save();
    return {
      message: 'Support ticket submitted. We will get back to you within 24 hours.',
      ticket,
    };
  }

  async listUserTickets(userId) {
    const tickets = await SupportTicket.find({ userId }).sort({ createdAt: -1 });
    return { tickets };
  }

  async listAllTickets(query = {}) {
    const pagination = Validator.parsePagination(query);
    let dbQuery = SupportTicket.find().sort({ createdAt: -1 });
    if (pagination && typeof dbQuery.skip === 'function') {
      dbQuery = dbQuery.skip(pagination.skip).limit(pagination.limit);
    }
    const tickets = await dbQuery;
    const total = pagination && typeof SupportTicket.countDocuments === 'function'
      ? await SupportTicket.countDocuments()
      : tickets.length;
    return {
      tickets,
      total,
      ...(pagination ? { page: pagination.page, limit: pagination.limit } : {}),
    };
  }

  async updateTicketStatus(ticketId, status) {
    if (!['OPEN', 'IN_PROGRESS', 'RESOLVED'].includes(status)) {
      throw new ValidationError('Invalid status');
    }
    const ticket = await SupportTicket.findOneAndUpdate(
      { id: ticketId },
      { $set: { status } },
      { returnDocument: 'after' },
    );
    this.requireFound(ticket, 'Ticket not found');
    return { message: 'Ticket updated', ticket };
  }

  // ── Payments (legacy cash summary) ────────────────────────────────────────
  async getWallet(userId) {
    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    return { walletBalance: user.walletBalance || 0 };
  }

  async getTransactions(actor) {
    const filter = actor.role === 'DRIVER'
      ? { driverId: actor.id, status: 'COMPLETED' }
      : actor.role === 'MECHANIC'
        ? { mechanicId: actor.id, status: 'COMPLETED' }
        : { status: 'COMPLETED' };

    let query = Request.find(filter).sort({ completedAt: -1 });
    if (actor.role === 'ADMIN' && typeof query.limit === 'function') {
      query = query.limit(50);
    }
    const completedReqs = await query;

    const transactions = completedReqs.map((r) => ({
      id: r.id,
      description: r.serviceType,
      amount: actor.role === 'DRIVER' && r.totalAmount > 0 ? r.totalAmount : Number(r.cost || 0),
      date: r.receivedAt || r.completedAt || r.createdAt,
      paymentStatus: r.paymentStatus, receivedAt: r.receivedAt,
      type: actor.role === 'MECHANIC' ? 'CREDIT' : 'DEBIT',
    }));

    const user = await User.findOne({ id: actor.id });
    return { transactions, walletBalance: user ? (user.walletBalance || 0) : 0 };
  }
}

module.exports = EngagementService;
