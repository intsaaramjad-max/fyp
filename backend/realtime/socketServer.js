const jwt = require('jsonwebtoken');
const { Server } = require('socket.io');
const User = require('../models/User');
const Request = require('../models/Request');
const Validator = require('../core/Validator');
const { JWT_SECRET } = require('../middleware/authMiddleware');

/**
 * OOP Socket.IO manager for authenticated request tracking and voice call relay.
 */
class SocketServerManager {
  constructor(httpServer, allowedOrigins) {
    this.activeCalls = new Map();
    this.io = new Server(httpServer, {
      cors: {
        origin: (origin, callback) => callback(null, !origin || allowedOrigins.has(origin)),
        methods: ['GET', 'POST'],
      },
      maxHttpBufferSize: 256 * 1024,
    });
    this.registerAuthMiddleware();
    this.registerConnectionHandlers();
  }

  roomForUser(userId) {
    return `user_${userId}`;
  }

  roomForRequest(requestId) {
    return `request_${requestId}`;
  }

  async getRequestParticipant(requestId, userId) {
    if (!Validator.isValidResourceId(requestId)) return null;
    const request = await Request.findOne({ id: requestId })
      .select('id driverId mechanicId status');
    if (!request || ![request.driverId, request.mechanicId].includes(userId)) {
      return null;
    }
    return request;
  }

  registerAuthMiddleware() {
    this.io.use(async (socket, next) => {
      const token = socket.handshake.auth?.token;
      if (typeof token !== 'string' || !token) {
        return next(new Error('Authentication required.'));
      }

      try {
        const claims = jwt.verify(token, JWT_SECRET, { algorithms: ['HS256'] });
        if (!claims || typeof claims.id !== 'string') {
          return next(new Error('Invalid authenticated user.'));
        }
        const user = await User.findOne({ id: claims.id }).select('id fullName role isActive tokenVersion');
        if (!user || user.isActive === false) {
          return next(new Error('User account is unavailable.'));
        }
        if (Number(user.tokenVersion || 0) !== (claims.tv ?? 0)) {
          return next(new Error('Session has been revoked.'));
        }
        socket.data.user = {
          id: user.id,
          fullName: user.fullName,
          role: user.role,
        };
        return next();
      } catch {
        return next(new Error('Authentication failed.'));
      }
    });
  }

  endCallSession(requestId, eventForCaller = 'call:ended', eventForRecipient = 'call:ended') {
    const call = this.activeCalls.get(requestId);
    if (!call) return;
    clearTimeout(call.ringTimeout);
    this.activeCalls.delete(requestId);
    this.io.to(this.roomForUser(call.callerId)).emit(eventForCaller, { requestId });
    this.io.to(this.roomForUser(call.recipientId)).emit(eventForRecipient, { requestId });
  }

  registerConnectionHandlers() {
    this.io.on('connection', (socket) => {
      const user = socket.data.user;
      socket.join(this.roomForUser(user.id));

      socket.on('request:join', async ({ requestId } = {}) => {
        try {
          if (!Validator.isValidResourceId(requestId)) {
            return socket.emit('call:error', { message: 'A valid request ID is required.' });
          }
          const request = await this.getRequestParticipant(requestId, user.id);
          if (!request) {
            return socket.emit('call:error', { message: 'You are not a participant in this request.' });
          }
          socket.join(this.roomForRequest(requestId));
        } catch (error) {
          console.error('Socket request-room join failed:', error.name || 'UnknownError');
          socket.emit('call:error', { message: 'Unable to join this request.' });
        }
      });

      socket.on('call:initiate', async ({ requestId, targetUserId } = {}) => {
        try {
          if (!Validator.isValidResourceId(requestId) || !Validator.isValidResourceId(targetUserId)) {
            return socket.emit('call:error', { message: 'A request and call recipient are required.' });
          }
          const request = await this.getRequestParticipant(requestId, user.id);
          if (!request || !targetUserId || targetUserId === user.id) {
            return socket.emit('call:error', { message: 'Call is not permitted for this request.' });
          }
          const peerId = request.driverId === user.id ? request.mechanicId : request.driverId;
          if (!peerId || peerId !== targetUserId || ['CANCELLED', 'COMPLETED'].includes(request.status)) {
            return socket.emit('call:error', { message: 'The other request participant cannot be called.' });
          }
          if (this.activeCalls.has(requestId)) {
            return socket.emit('call:error', { message: 'A call for this request is already in progress.' });
          }
          const peer = await User.findOne({ id: peerId }).select('fullName');
          const peerRoom = this.io.sockets.adapter.rooms.get(this.roomForUser(peerId));
          if (!peer || !peerRoom?.size) {
            return socket.emit('call:error', { message: 'The other participant is not connected right now.' });
          }
          const call = { requestId, callerId: user.id, recipientId: peerId, status: 'ringing' };
          this.activeCalls.set(requestId, call);
          call.ringTimeout = setTimeout(() => {
            if (this.activeCalls.get(requestId) !== call || call.status !== 'ringing') return;
            this.endCallSession(requestId, 'call:timeout', 'call:ended');
          }, 45_000);
          socket.emit('call:ringing', {
            requestId,
            peerId,
            peerName: peer?.fullName || 'Roadside assistance participant',
          });
          this.io.to(this.roomForUser(peerId)).emit('call:incoming', {
            requestId,
            callerId: user.id,
            callerName: user.fullName,
            peerName: user.fullName,
          });
        } catch (error) {
          console.error('Socket call initiation failed:', error.name || 'UnknownError');
          socket.emit('call:error', { message: 'Unable to start the call.' });
        }
      });

      socket.on('call:accept', ({ requestId } = {}) => {
        const call = this.activeCalls.get(requestId);
        if (!call || call.recipientId !== user.id || call.status !== 'ringing') {
          return socket.emit('call:error', { message: 'This call is no longer available.' });
        }
        call.status = 'connected';
        clearTimeout(call.ringTimeout);
        this.io.to(this.roomForUser(call.callerId)).emit('call:accepted', { requestId, peerId: user.id });
        this.io.to(this.roomForUser(call.recipientId)).emit('call:accepted', { requestId, peerId: call.callerId });
      });

      socket.on('call:reject', ({ requestId } = {}) => {
        const call = this.activeCalls.get(requestId);
        if (!call || call.recipientId !== user.id || call.status !== 'ringing') return;
        this.endCallSession(requestId, 'call:rejected', 'call:ended');
      });

      socket.on('call:end', ({ requestId } = {}) => {
        const call = this.activeCalls.get(requestId);
        if (!call || ![call.callerId, call.recipientId].includes(user.id)) return;
        this.endCallSession(requestId);
      });

      socket.on('call:audio-chunk', ({ requestId, base64, extension } = {}) => {
        const call = this.activeCalls.get(requestId);
        if (
          !call
          || call.status !== 'connected'
          || ![call.callerId, call.recipientId].includes(user.id)
          || typeof base64 !== 'string'
          || base64.length === 0
          || base64.length > 160_000
          || !['m4a', 'webm', '3gp'].includes(extension)
        ) {
          return;
        }
        const peerId = call.callerId === user.id ? call.recipientId : call.callerId;
        this.io.to(this.roomForUser(peerId)).emit('call:audio-chunk', { requestId, base64, extension });
      });

      socket.on('disconnect', () => {
        for (const [requestId, call] of this.activeCalls.entries()) {
          if (![call.callerId, call.recipientId].includes(user.id)) continue;
          this.endCallSession(requestId);
        }
      });
    });
  }
}

module.exports = {
  SocketServerManager,
  attachSocketServer: (httpServer, allowedOrigins) => new SocketServerManager(httpServer, allowedOrigins).io,
};
