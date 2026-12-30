/**
 * ═══════════════════════════════════════════════════════════════════════════
 *  RoadRescue AI — Backend Server
 *  Port: 5000
 * ═══════════════════════════════════════════════════════════════════════════
 */

const path = require('path');
const http = require('http');
if (process.env.NODE_ENV !== 'test') require('dotenv').config({ path: path.join(__dirname, '.env'), quiet: true });
const express = require('express');
const cors = require('cors');
const connectDB = require('./config/db');
const errorHandler = require('./middleware/errorMiddleware');
const { SecurityMiddleware } = require('./middleware/SecurityMiddleware');
const {
  authRouter,
  requestRouter,
  feedbackRouter,
  chatRouter,
  notifRouter,
  profileRouter,
  earningsRouter,
  adminRouter,
  supportRouter,
  paymentRouter,
} = require('./routes/api');
const { initFirebaseAdmin } = require('./services/firebaseAdmin');
const aiRouter = require('./routes/ai');
const otpAuthRouter = require('./routes/auth');
const { attachSocketServer } = require('./realtime/socketServer');

class ApplicationServer {
  constructor() {
    this.app = express();
    this.httpServer = http.createServer(this.app);
    this.port = process.env.PORT || 5000;
    this.allowedOrigins = this.buildAllowedOrigins();

    this.configureMiddleware();
    this.configureRoutes();
  }

  buildAllowedOrigins() {
    const origins = new Set(
      (process.env.CORS_ORIGINS || '')
        .split(',')
        .map((origin) => origin.trim())
        .filter(Boolean),
    );
    if (process.env.NODE_ENV !== 'production') {
      ['http://127.0.0.1:8081', 'http://localhost:8081', 'http://localhost:19006', 'http://localhost:3000']
        .forEach((origin) => origins.add(origin));
    }
    return origins;
  }

  configureMiddleware() {
    this.app.disable('x-powered-by');
    this.app.use(SecurityMiddleware.securityHeaders());
    this.app.use(cors({
      origin: (origin, callback) => callback(null, !origin || this.allowedOrigins.has(origin)),
      methods: ['GET', 'POST', 'PATCH', 'DELETE', 'OPTIONS'],
      allowedHeaders: ['Authorization', 'Content-Type'],
    }));
    this.app.use(express.json({ limit: '1mb' }));
    this.app.use(SecurityMiddleware.sanitizeRequest());
    this.app.use('/api', SecurityMiddleware.createApiLimiter());
  }

  configureRoutes() {
    this.app.use('/api/auth', authRouter);
    this.app.use('/api/requests', requestRouter);
    this.app.use('/api/feedback', feedbackRouter);
    this.app.use('/api/chat', chatRouter);
    this.app.use('/api/notifications', notifRouter);
    this.app.use('/api/profile', profileRouter);
    this.app.use('/api/earnings', earningsRouter);
    this.app.use('/api/admin', adminRouter);
    this.app.use('/api/support', supportRouter);
    this.app.use('/api/payments', paymentRouter);
    this.app.use('/api/ai', aiRouter);
    this.app.use('/api/otp', otpAuthRouter);

    this.app.get('/', (_req, res) => res.json({
      status: '✅ Running',
      service: 'RoadRescue AI Backend',
      version: '2.0.0',
      routes: [
        '/api/auth',
        '/api/requests',
        '/api/feedback',
        '/api/chat',
        '/api/notifications',
        '/api/profile',
        '/api/earnings',
        '/api/admin',
        '/api/support',
        '/api/payments',
        '/api/ai',
        '/api/otp',
      ],
    }));

    this.app.use((_req, res) => res.status(404).json({
      message: 'Route not found.',
      code: 'ROUTE_NOT_FOUND',
    }));

    this.app.use(errorHandler);
  }

  async start() {
    await connectDB();
    const fbStatus = initFirebaseAdmin();
    if (!fbStatus.success) {
      console.warn(`Firebase Admin is not initialized (${fbStatus.error}); Firebase-authenticated operations will fail closed.`);
    } else {
      console.log('Firebase Admin initialized.');
    }

    this.app.set('io', attachSocketServer(this.httpServer, this.allowedOrigins));
    return new Promise((resolve) => {
      const listener = this.httpServer.listen(this.port, () => {
        console.log(`RoadRescue AI backend listening on port ${this.port}.`);
        resolve(listener);
      });
    });
  }
}

const serverInstance = new ApplicationServer();

if (require.main === module) {
  serverInstance.start().catch((error) => {
    console.error('Backend startup failed:', error.name || 'UnknownError');
    process.exitCode = 1;
  });
}

module.exports = serverInstance.app;
module.exports.ApplicationServer = ApplicationServer;
module.exports.startServer = () => serverInstance.start();
module.exports.httpServer = serverInstance.httpServer;
