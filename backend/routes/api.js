const fs = require('fs');
const path = require('path');
const crypto = require('crypto');
const multer = require('multer');
const BaseRouter = require('../core/BaseRouter');
const { AppError, ValidationError } = require('../core/AppError');
const { protect, adminOnly, approvedMechanicOnly } = require('../middleware/authMiddleware');
const { SecurityMiddleware } = require('../middleware/SecurityMiddleware');

const AuthService = require('../services/AuthService');
const RequestService = require('../services/RequestService');
const ProfileService = require('../services/ProfileService');
const AdminService = require('../services/AdminService');
const EngagementService = require('../services/EngagementService');

const uploadDir = (process.env.NODE_ENV === 'test' && process.env.TEST_UPLOAD_DIR) || path.join(__dirname, '..', 'uploads');
fs.mkdirSync(uploadDir, { recursive: true });

const DOCUMENT_EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
  'application/pdf': '.pdf',
};

const documentStorage = multer.diskStorage({
  destination: (_req, _file, callback) => callback(null, uploadDir),
  filename: (req, file, callback) => {
    const userId = String(req.user.id).replace(/[^A-Za-z0-9_-]/g, '_');
    const extension = DOCUMENT_EXTENSIONS[file.mimetype];
    callback(
      null,
      `${userId}-${file.fieldname}-${Date.now()}-${crypto.randomBytes(8).toString('hex')}${extension}`,
    );
  },
});

const documentUpload = multer({
  storage: documentStorage,
  limits: { fileSize: 10 * 1024 * 1024 },
  fileFilter: (_req, file, callback) => {
    const imageField = ['cnicFront', 'cnicBack', 'workshopPics', 'license', 'utilityBill'].includes(file.fieldname);
    const acceptedType = imageField
      ? ['image/jpeg', 'image/png', 'image/webp'].includes(file.mimetype)
      : ['image/jpeg', 'image/png', 'image/webp', 'application/pdf'].includes(file.mimetype);
    if (!acceptedType) {
      const error = new Error('Documents must be JPG, PNG, WebP images; police certificates may also be PDF.');
      error.status = 400;
      return callback(error);
    }
    return callback(null, true);
  },
});

const documentUploadFields = documentUpload.fields([
  { name: 'cnicFront', maxCount: 1 },
  { name: 'cnicBack', maxCount: 1 },
  { name: 'workshopPics', maxCount: 5 },
  { name: 'license', maxCount: 1 },
  { name: 'utilityBill', maxCount: 1 },
  { name: 'policeCert', maxCount: 1 },
]);

const parseDocumentUpload = (req, res, next) => {
  documentUploadFields(req, res, (error) => {
    if (!error) return next();
    const isMulterError = error instanceof multer.MulterError;
    if (!isMulterError && error.status !== 400) return next(error);
    const status = isMulterError && error.code === 'LIMIT_FILE_SIZE' ? 413 : 400;
    return res.status(status).json({
      message: isMulterError && error.code === 'LIMIT_FILE_SIZE'
        ? 'Each document must be 10 MB or smaller.'
        : error.message || 'Invalid document upload.',
    });
  });
};

const handleFirebaseOrAppError = (res, err, fallbackMessage) => {
  if (err instanceof AppError) {
    return res.status(err.status).json({ message: err.message, code: err.code });
  }
  if (err?.statusCode) {
    return res.status(err.statusCode).json({ message: err.message });
  }
  if (err?.code === 11000) {
    return res.status(409).json({ message: 'An account is already linked to this email or phone number.' });
  }
  console.error(fallbackMessage, err?.code || err?.name || 'UnknownError');
  return res.status(500).json({ message: fallbackMessage });
};

class AuthRoutes extends BaseRouter {
  constructor(authService = new AuthService(uploadDir)) {
    super();
    this.authService = authService;
    this.authLimiter = SecurityMiddleware.createAuthLimiter();
    this.registerRoutes();
  }

  registerRoutes() {
    this.router.post('/register', (_req, res) => {
      res.status(410).json({ message: 'Phone-verified signup is required.' });
    });

    for (const [route, method] of [['send', 'sendEmailCode'], ['verify', 'verifyEmailCode']]) {
      this.router.post('/email/' + route, this.authLimiter, async (req, res) => {
        res.set('Cache-Control', 'no-store');
        try {
          return res.json(await this.authService[method](req.body || {}));
        } catch (err) {
          return handleFirebaseOrAppError(res, err, 'Unable to complete email verification.');
        }
      });
    }

    this.router.post('/firebase-register', this.authLimiter, async (req, res) => {
      try {
        const result = await this.authService.firebaseRegister(req.body || {});
        return res.status(result.status).json(result.body);
      } catch (err) {
        return handleFirebaseOrAppError(res, err, 'Unable to complete phone-verified signup.');
      }
    });

    this.router.post('/login/verify-phone', this.authLimiter, async (req, res) => {
      try {
        return res.json(await this.authService.verifyLogin(req.body || {}));
      } catch (err) {
        return handleFirebaseOrAppError(res, err, 'Unable to verify login.');
      }
    });

    this.router.post('/login', this.authLimiter, this.handle(async (req, res) => {
      const { email, password } = req.body || {};
      const result = await this.authService.login(email, password);
      return res.json(result);
    }));

    this.router.post(
      '/upload-docs',
      protect,
      this.requireRole('MECHANIC'),
      parseDocumentUpload,
      this.handle(async (req, res) => {
        const result = await this.authService.uploadMechanicDocuments(req.user.id, req.files);
        return res.json(result);
      }),
    );

    this.router.get('/me', protect, this.handle(async (req, res) => {
      const result = await this.authService.getCurrentUser(req.user.id);
      return res.json(result);
    }));

    this.router.delete('/me', protect, this.handle(async (req, res) => {
      const result = await this.authService.deactivateOwnAccount(req.user.id, req.body?.currentPassword);
      return res.json(result);
    }));

    this.router.post('/forgot-password', (_req, res) => {
      res.status(410).json({ message: 'Phone-verified password recovery is required.' });
    });

    this.router.post('/firebase-recover-password', this.authLimiter, async (req, res) => {
      try {
        const result = await this.authService.firebaseRecoverPassword(req.body || {});
        return res.json(result);
      } catch (err) {
        return handleFirebaseOrAppError(res, err, 'Unable to complete phone-based password recovery.');
      }
    });

    this.router.patch('/change-password', protect, this.handle(async (req, res) => {
      const { currentPassword, newPassword } = req.body || {};
      const result = await this.authService.changePassword(req.user.id, currentPassword, newPassword);
      return res.json(result);
    }));

    this.router.post('/logout', protect, this.handle(async (req, res) => {
      const result = await this.authService.logout(req.user.id);
      return res.json(result);
    }));
  }
}

class RequestRoutes extends BaseRouter {
  constructor(requestService = new RequestService()) {
    super();
    this.requestService = requestService;
    this.registerRoutes();
  }

  registerRoutes() {
    this.router.patch('/dispatch', protect, approvedMechanicOnly, this.handle(async (req,res) =>
      res.json(await this.requestService.setDispatch(req.user.id,req.body || {}))));
    for (const [path,method] of [['decline','decline'],['arrival','arrive'],['receipt','receiveCash']]) {
      this.router.patch('/:id/' + path, protect, approvedMechanicOnly, this.validateId('id'),
        this.handle(async (req,res) => res.json(await this.requestService[method](req.params.id,req.user.id))));
    }
    this.router.patch('/:id/location', protect, this.validateId('id'), this.handle(async (req, res) => {
      if (req.user.role !== 'MECHANIC') {
        return res.status(403).json({ message: 'Only the assigned mechanic can share a request location.' });
      }
      const result = await this.requestService.updateMechanicLocation(
        req.params.id,
        req.user.id,
        req.body || {},
        req.app.get('io'),
      );
      return res.json(result);
    }));

    this.router.post('/', protect, this.handle(async (req, res) => {
      if (req.user.role !== 'DRIVER') {
        return res.status(403).json({ message: 'Only drivers can create requests' });
      }
      const result = await this.requestService.createRequest(req.user.id, req.body || {});
      return res.status(201).json(result);
    }));

    this.router.get('/driver', protect, this.handle(async (req, res) => {
      const result = await this.requestService.listDriverRequests(req.user.id, req.query);
      return res.json(result);
    }));

    this.router.get('/mechanic', protect, approvedMechanicOnly, this.handle(async (req, res) => {
      const result = await this.requestService.listMechanicRequests(req.user.id, req.query);
      return res.json(result);
    }));

    this.router.get('/pending', protect, approvedMechanicOnly, this.handle(async (req, res) => {
      const result = await this.requestService.listPendingRequests({
        unassignedOnly: false,
        query: req.query,
        mechanicId: req.user.id,
      });
      return res.json(result);
    }));

    this.router.get('/', protect, approvedMechanicOnly, this.handle(async (req, res) => {
      const result = await this.requestService.listPendingRequests({
        unassignedOnly: true,
        statusQuery: req.query.status,
        query: req.query,
        mechanicId: req.user.id,
      });
      return res.json(result);
    }));

    this.router.get('/:id', protect, this.validateId('id'), this.handle(async (req, res) => {
      const result = await this.requestService.getRequestById(req.params.id, req.user);
      return res.json(result);
    }));

    const confirmPaymentHandler = this.handle(async (req, res) => {
      if (req.user.role !== 'DRIVER') {
        return res.status(403).json({ message: 'Only the requesting driver can confirm cash payment.' });
      }
      const result = await this.requestService.confirmCashPayment(req.params.id, req.user.id);
      return res.json(result);
    });

    this.router.route('/:id/confirm-payment')
      .patch(protect, this.validateId('id'), confirmPaymentHandler)
      .post(protect, this.validateId('id'), confirmPaymentHandler);

    this.router.patch('/:id/status', protect, this.validateId('id'), this.handle(async (req, res) => {
      const result = await this.requestService.updateStatus(req.params.id, req.user, req.body || {});
      return res.json(result);
    }));
  }
}

class FeedbackRoutes extends BaseRouter {
  constructor(engagementService = new EngagementService()) {
    super();
    this.service = engagementService;
    this.registerRoutes();
  }

  registerRoutes() {
    this.router.post('/', protect, this.handle(async (req, res) => {
      if (req.user.role !== 'DRIVER') {
        return res.status(403).json({ message: 'Only drivers can submit feedback' });
      }
      const result = await this.service.submitFeedback(req.user.id, req.body || {});
      return res.status(201).json(result);
    }));

    this.router.get('/mechanic/:mechanicId', protect, this.validateId('mechanicId'), this.handle(async (req, res) => {
      const result = await this.service.getMechanicFeedback(req.params.mechanicId);
      return res.json(result);
    }));

    this.router.get('/request/:requestId', protect, this.validateId('requestId'), this.handle(async (req, res) => {
      const result = await this.service.getRequestFeedback(req.params.requestId, req.user);
      return res.json(result);
    }));
  }
}

class ChatRoutes extends BaseRouter {
  constructor(engagementService = new EngagementService()) {
    super();
    this.service = engagementService;
    this.registerRoutes();
  }

  registerRoutes() {
    this.router.post('/', protect, this.handle(async (req, res) => {
      const result = await this.service.sendMessage(req.user, req.body || {}, req.app.get('io'));
      return res.status(201).json(result);
    }));

    this.router.get('/:requestId', protect, this.validateId('requestId'), this.handle(async (req, res) => {
      const result = await this.service.getMessages(req.params.requestId, req.user);
      return res.json(result);
    }));

    this.router.patch('/:requestId/read', protect, this.validateId('requestId'), this.handle(async (req, res) => {
      const result = await this.service.markMessagesRead(req.params.requestId, req.user, req.app.get('io'), req.body?.messageIds);
      return res.json(result);
    }));
  }
}

class NotificationRoutes extends BaseRouter {
  constructor(engagementService = new EngagementService()) {
    super();
    this.service = engagementService;
    this.registerRoutes();
  }

  registerRoutes() {
    this.router.get('/', protect, this.handle(async (req, res) => {
      return res.json(await this.service.listNotifications(req.user.id));
    }));

    this.router.patch('/read-all', protect, this.handle(async (req, res) => {
      return res.json(await this.service.markAllNotificationsRead(req.user.id));
    }));

    this.router.patch('/:id/read', protect, this.validateId('id'), this.handle(async (req, res) => {
      return res.json(await this.service.markNotificationRead(req.params.id, req.user.id));
    }));
  }
}

class ProfileRoutes extends BaseRouter {
  constructor(profileService = new ProfileService(uploadDir)) {
    super();
    this.profileService = profileService;
    this.avatarUpload = multer({
      storage: multer.memoryStorage(),
      limits: { fileSize: 5 * 1024 * 1024 },
    });
    this.registerRoutes();
  }

  registerRoutes() {
    this.router.get('/avatar/:userId', this.validateId('userId'), this.handle(async (req, res) => {
      const filePath = await this.profileService.getAvatarPath(req.params.userId);
      res.set({
        'Cache-Control': 'public, max-age=3600',
        'X-Content-Type-Options': 'nosniff',
      });
      return res.sendFile(filePath, (error) => {
        if (error && !res.headersSent) res.status(404).json({ message: 'Avatar not found.' });
      });
    }));

    this.router.post(
      '/avatar',
      protect,
      this.avatarUpload.single('avatar'),
      this.handle(async (req, res) => {
        return res.json(await this.profileService.uploadAvatar(req.user.id, req.file));
      }),
    );
    this.router.get('/', protect, this.handle(async (req, res) => {
      return res.json(await this.profileService.getProfile(req.user.id));
    }));

    this.router.patch('/', protect, this.handle(async (req, res) => {
      return res.json(await this.profileService.updateProfile(req.user.id, req.body || {}));
    }));

    this.router.get('/bank', protect, this.requireRole('MECHANIC'), this.handle(async (req, res) => {
      res.set('Cache-Control','no-store');
      res.json(await this.profileService.getBank(req.user.id));
    }));
    this.router.patch('/bank', protect, this.requireRole('MECHANIC'), this.handle(async (req, res) => {
      res.json(await this.profileService.saveBank(req.user.id, req.body || {}));
    }));
    this.router.delete('/bank', protect, this.requireRole('MECHANIC'), this.handle(async (req, res) => {
      await this.profileService.removeBank(req.user.id);
      res.json({ bank: null });
    }));
    this.router.get('/contacts', protect, this.handle(async (req, res) => {
      res.set('Cache-Control', 'no-store');
      return res.json(await this.profileService.listContacts(req.user.id));
    }));
    this.router.post('/contacts', protect, this.handle(async (req, res) => {
      return res.status(201).json(await this.profileService.addContact(req.user.id, req.body || {}));
    }));
    this.router.delete('/contacts/:id', protect, this.validateId('id'), this.handle(async (req, res) => {
      return res.json(await this.profileService.removeContact(req.user.id, req.params.id));
    }));

    this.router.get('/vehicles', protect, this.handle(async (req, res) => {
      return res.json(await this.profileService.listVehicles(req.user.id));
    }));

    this.router.post('/vehicles', protect, this.handle(async (req, res) => {
      return res.status(201).json(await this.profileService.addVehicle(req.user.id, req.body || {}));
    }));

    this.router.patch('/vehicles/:vehicleId', protect, this.validateId('vehicleId'), this.handle(async (req, res) => {
      return res.json(await this.profileService.updateVehicle(req.user.id, req.params.vehicleId, req.body || {}));
    }));

    this.router.delete('/vehicles/:vehicleId', protect, this.validateId('vehicleId'), this.handle(async (req, res) => {
      return res.json(await this.profileService.deleteVehicle(req.user.id, req.params.vehicleId));
    }));

    this.router.patch('/availability', protect, this.handle(async (req, res) => {
      if (req.user.role !== 'MECHANIC') {
        return res.status(403).json({ message: 'Only mechanics can toggle availability' });
      }
      return res.json(await this.profileService.setAvailability(req.user.id, req.body?.isAvailable));
    }));

    this.router.patch('/vehicles/:vehicleId/primary', protect, this.validateId('vehicleId'), this.handle(async (req, res) => {
      return res.json(await this.profileService.setPrimaryVehicle(req.user.id, req.params.vehicleId));
    }));
  }
}

class EarningsRoutes extends BaseRouter {
  constructor(engagementService = new EngagementService()) {
    super();
    this.service = engagementService;
    this.registerRoutes();
  }

  registerRoutes() {
    this.router.get('/:mechanicId', protect, this.validateId('mechanicId'), this.handle(async (req, res) => {
      return res.json(await this.service.getMechanicEarnings(req.params.mechanicId, req.user));
    }));
  }
}

class AdminRoutes extends BaseRouter {
  constructor(adminService = new AdminService(uploadDir)) {
    super();
    this.adminService = adminService;
    this.registerRoutes();
  }

  registerRoutes() {
    this.router.get('/stats', protect, adminOnly, this.handle(async (_req, res) => {
      return res.json(await this.adminService.getStats());
    }));

    this.router.get('/users', protect, adminOnly, this.handle(async (req, res) => {
      return res.json(await this.adminService.listUsers(req.query));
    }));

    this.router.get(
      '/users/:id/documents/:field/:index?',
      protect,
      adminOnly,
      this.validateId('id'),
      this.handle(async (req, res) => {
        const filePath = await this.adminService.getMechanicDocumentPath(
          req.params.id,
          req.params.field,
          req.params.index,
        );
        res.set({
          'Cache-Control': 'private, no-store',
          'X-Content-Type-Options': 'nosniff',
        });
        return res.sendFile(filePath, (error) => {
          if (!error) return;
          if (!res.headersSent) res.status(404).json({ message: 'Document file is unavailable.' });
        });
      }),
    );

    this.router.patch('/users/:id/verify', protect, adminOnly, this.validateId('id'), this.handle(async (req, res) => {
      return res.json(await this.adminService.verifyMechanic(req.params.id, req.body?.verificationStatus));
    }));

    this.router.delete('/users/:id', protect, adminOnly, this.validateId('id'), this.handle(async (req, res) => {
      return res.json(await this.adminService.deactivateUser(req.params.id, req.user.id));
    }));

    this.router.patch('/users/:id/status', protect, adminOnly, this.validateId('id'), this.handle(async (req, res) => {
      return res.json(await this.adminService.setUserActiveStatus(req.params.id, req.body?.isActive, req.user.id));
    }));

    this.router.get('/users/:id/requests', protect, adminOnly, this.validateId('id'), this.handle(async (req, res) => {
      return res.json(await this.adminService.getUserRequests(req.params.id));
    }));

    this.router.get('/requests', protect, adminOnly, this.handle(async (req, res) => {
      return res.json(await this.adminService.listRequests(req.query.status, req.query));
    }));

    this.router.get('/payments', protect, adminOnly, this.handle(async (_req, res) => {
      return res.json(await this.adminService.getPaymentsSummary());
    }));

    this.router.get('/feedback', protect, adminOnly, this.handle(async (req, res) => {
      return res.json(await this.adminService.listFeedback(req.query));
    }));

    this.router.post('/notifications', protect, adminOnly, this.handle(async (req, res) => {
      return res.status(201).json(await this.adminService.sendNotification(req.body || {}));
    }));
  }
}

class SupportRoutes extends BaseRouter {
  constructor(engagementService = new EngagementService()) {
    super();
    this.service = engagementService;
    this.registerRoutes();
  }

  registerRoutes() {
    this.router.post('/', protect, this.handle(async (req, res) => {
      return res.status(201).json(await this.service.createSupportTicket(req.user, req.body || {}));
    }));

    this.router.get('/my', protect, this.handle(async (req, res) => {
      return res.json(await this.service.listUserTickets(req.user.id));
    }));

    this.router.get('/all', protect, adminOnly, this.handle(async (req, res) => {
      return res.json(await this.service.listAllTickets(req.query));
    }));

    this.router.patch('/:id/status', protect, adminOnly, this.validateId('id'), this.handle(async (req, res) => {
      return res.json(await this.service.updateTicketStatus(req.params.id, req.body?.status));
    }));
  }
}

const sandbox = require('../services/SafepaySandbox');

class PaymentRoutes extends BaseRouter {
  constructor(engagementService = new EngagementService()) {
    super();
    this.service = engagementService;
    this.registerRoutes();
  }

  registerRoutes() {
    const driver = [protect, this.requireRole('DRIVER')];
    this.router.get('/sandbox', ...driver, (_req, res) => {
      res.json({ available: sandbox.available() });
    });
    for (const action of ['checkout', 'verify']) {
      this.router.post('/sandbox/:id/' + action, ...driver, this.validateId('id'), this.handle(async (req, res) => {
        res.set('Cache-Control', 'no-store');
        return res.json(await sandbox[action](req.user.id, req.params.id));
      }));
    }
    this.router.get('/wallet', protect, this.handle(async (req, res) => {
      return res.json(await this.service.getWallet(req.user.id));
    }));

    this.router.post('/wallet/topup', protect, (_req, res) => {
      return res.status(501).json({
        message: 'Wallet top-ups are unavailable until a payment provider is configured.',
      });
    });

    this.router.get('/transactions', protect, this.handle(async (req, res) => {
      return res.json(await this.service.getTransactions(req.user));
    }));
  }
}

const sharedEngagementService = new EngagementService();

module.exports = {
  authRouter: new AuthRoutes().router,
  requestRouter: new RequestRoutes().router,
  feedbackRouter: new FeedbackRoutes(sharedEngagementService).router,
  chatRouter: new ChatRoutes(sharedEngagementService).router,
  notifRouter: new NotificationRoutes(sharedEngagementService).router,
  profileRouter: new ProfileRoutes().router,
  earningsRouter: new EarningsRoutes(sharedEngagementService).router,
  adminRouter: new AdminRoutes().router,
  supportRouter: new SupportRoutes(sharedEngagementService).router,
  paymentRouter: new PaymentRoutes(sharedEngagementService).router,
};
