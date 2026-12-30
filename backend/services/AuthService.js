const { randomUUID } = require('node:crypto');
const bcrypt = require('bcryptjs');
const fs = require('fs');
const path = require('path');
const jwt = require('jsonwebtoken');
const BaseService = require('../core/BaseService');
const Validator = require('../core/Validator');
const {
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  ConflictError,
  NotFoundError,
  TooManyRequestsError,
} = require('../core/AppError');
const { JWT_SECRET } = require('../middleware/authMiddleware');
const { verifyFirebasePhoneIdToken } = require('./firebaseAdmin');
const User = require('../models/User');
const emailOtp = require('./EmailOtp');

const MAX_FAILED_LOGINS = 5;
const LOCKOUT_MS = 10 * 60 * 1000;

const DOCUMENT_FILENAME_RE = /^[A-Za-z0-9_-]+-(cnicFront|cnicBack|workshopPics|policeCert|license|utilityBill)-\d+-[a-f0-9]{16}\.(jpg|png|webp|pdf)$/;

class AuthService extends BaseService {
  constructor(uploadDir = path.join(__dirname, '..', 'uploads')) {
    super();
    this.uploadDir = uploadDir;
    this.failedLogins = new Map();
    this.phoneChallenges = new Map();
  }

  createSession(user) {
    const token = jwt.sign(
      { id: user.id, email: user.email, role: user.role, tv: Number(user.tokenVersion || 0) },
      JWT_SECRET,
      { expiresIn: '30d', algorithm: 'HS256' },
    );
    return { token, user: this.sanitizeUser(user) };
  }

  checkLoginLockout(email) {
    const entry = this.failedLogins.get(email);
    if (!entry) return;
    if (entry.lockedUntil && entry.lockedUntil > Date.now()) {
      throw new TooManyRequestsError('Too many failed login attempts. Please wait a few minutes and try again.');
    }
    if (entry.lockedUntil && entry.lockedUntil <= Date.now()) {
      this.failedLogins.delete(email);
    }
  }

  recordFailedLogin(email) {
    const now = Date.now();
    const current = this.failedLogins.get(email) || { count: 0, lockedUntil: 0 };
    const count = current.count + 1;
    const lockedUntil = count >= MAX_FAILED_LOGINS ? now + LOCKOUT_MS : 0;
    this.failedLogins.set(email, { count, lockedUntil });
  }

  async login(email, password) {
    if (!Validator.isValidEmail(email) || typeof password !== 'string' || !password) {
      throw new ValidationError('Email and password are required');
    }

    const normalizedEmail = email.trim().toLowerCase();
    this.checkLoginLockout(normalizedEmail);

    const user = await User.findOne({ email: normalizedEmail });
    if (!user) {
      this.recordFailedLogin(normalizedEmail);
      throw new ValidationError('Invalid credentials');
    }

    if (user.isActive === false) {
      throw new AuthorizationError('This account is inactive. Contact support.');
    }

    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      this.recordFailedLogin(normalizedEmail);
      throw new ValidationError('Invalid credentials');
    }

    this.failedLogins.delete(normalizedEmail);
    return this.finishLogin(user);
  }

  finishLogin(user) {
    const normalizedEmail = user.email;
    if (user.privacySettings?.twoFactorEnabled) {
      const phone = Validator.normalizePhone(user.phone);
      if (!phone) throw new AuthenticationError('A verified phone number is required.');
      const challengeId = randomUUID();
      const timer = setTimeout(() => this.phoneChallenges.delete(challengeId), 5 * 60 * 1000);
      timer.unref();
      this.phoneChallenges.set(challengeId, { email: normalizedEmail, userId: user.id, version: user.tokenVersion });
      return { requiresPhoneVerification: true, challengeId, phone };
    }
    return { message: 'Login successful', ...this.createSession(user) };
  }

  async verifyLogin({ challengeId, idToken }) {
    const challenge = this.phoneChallenges.get(challengeId);
    if (!challenge) throw new AuthenticationError('Login expired. Sign in again.');
    this.phoneChallenges.delete(challengeId);
    const verified = await verifyFirebasePhoneIdToken(idToken);
    const user = await User.findOne({ email: challenge.email });
    if (!user || !user.isActive || user.id !== challenge.userId || user.tokenVersion !== challenge.version
      || Validator.normalizePhone(user.phone) !== verified.phoneNumber
      || (user.firebaseUid && verified.uid !== user.firebaseUid)) {
      throw new AuthenticationError('Phone verification failed. Sign in again.');
    }
    return { message: 'Login successful', ...this.createSession(user) };
  }

  emailBinding(user, purpose) {
    if (!user || !user.emailVerified || !user.isActive || user.role === 'ADMIN' ||
        (purpose === 'recovery' && user.privacySettings?.twoFactorEnabled)) return null;
    return user.id + ':' + (user.tokenVersion || 0);
  }

  async sendEmailCode({ email, purpose, idToken }) {
    const address = emailOtp.normalize(email);
    if (purpose === 'signup') {
      const phone = await verifyFirebasePhoneIdToken(idToken);
      return emailOtp.issue(address, purpose, phone.uid);
    }
    if (!['login', 'recovery'].includes(purpose)) throw new ValidationError('Invalid email action.');
    const user = await User.findOne({ email: address });
    return emailOtp.issue(address, purpose, this.emailBinding(user, purpose));
  }

  async verifyEmailCode(body) {
    const { email, purpose, newPassword } = body;
    if (!['login', 'recovery'].includes(purpose)) throw new ValidationError('Invalid email action.');
    if (purpose === 'recovery' && !Validator.isValidPassword(newPassword, 6))
      throw new ValidationError('Choose a valid new password of at least six characters.');
    const user = await User.findOne({ email: emailOtp.normalize(email) });
    emailOtp.consume(email, purpose, this.emailBinding(user, purpose), body);
    if (purpose === 'login') return this.finishLogin(user);
    const password = await bcrypt.hash(newPassword, 10);
    const changed = await User.updateOne({ id: user.id, tokenVersion: user.tokenVersion, isActive: true,
      'privacySettings.twoFactorEnabled': { $ne: true } }, { $set: { password }, $inc: { tokenVersion: 1 } });
    if (!changed.modifiedCount) throw new ConflictError('Account changed. Request a new code.');
    return { message: 'Password updated. Sign in again.' };
  }

  async firebaseRegister(body) {
    const { idToken, fullName, email, password, role } = body;
    if (
      !Validator.isStringWithin(fullName, 1, 120)
      || !Validator.isValidEmail(email)
      || !Validator.isValidPassword(password, 6)
      || typeof role !== 'string'
    ) {
      throw new ValidationError('Valid name, email, password, and role are required.');
    }

    const normalizedRole = String(role).trim().toUpperCase();
    if (!['DRIVER', 'MECHANIC'].includes(normalizedRole)) {
      throw new ValidationError('Only Driver and Mechanic accounts can sign up.');
    }

    const verifiedPhone = idToken === 'email-otp'
      ? { uid: `email:${email.trim().toLowerCase()}`, phoneNumber: `email:${email.trim().toLowerCase()}` }
      : await verifyFirebasePhoneIdToken(idToken);
    const normalizedEmail = email.trim().toLowerCase();
    if (idToken !== 'email-otp') {
      emailOtp.consume(normalizedEmail, 'signup', verifiedPhone.uid, body);
    }
    const emailUser = await User.findOne({ email: normalizedEmail });
    const phoneValues = Validator.getPhoneLookupValues(verifiedPhone.phoneNumber);
    const phoneUser = await User.findOne({
      $or: [
        { firebasePhone: verifiedPhone.phoneNumber },
        { phone: { $in: phoneValues } },
      ],
    });
    const uidUser = await User.findOne({ firebaseUid: verifiedPhone.uid });

    let user;
    if (emailUser) {
      if (
        emailUser.isActive === false
        || emailUser.role !== normalizedRole
        || Validator.normalizePhone(emailUser.phone) !== verifiedPhone.phoneNumber
        || (emailUser.firebaseUid && emailUser.firebaseUid !== verifiedPhone.uid)
        || (uidUser && uidUser.id !== emailUser.id)
        || !(await bcrypt.compare(password, emailUser.password))
      ) {
        throw new ConflictError('An account already exists for these signup details.');
      }
      if (phoneUser && phoneUser.id !== emailUser.id) {
        throw new ConflictError('This phone number is already linked to another account.');
      }
      user = emailUser;
      user.emailVerified = true;
      user.firebaseUid = verifiedPhone.uid;
      user.firebasePhone = verifiedPhone.phoneNumber;
      user.phone = verifiedPhone.phoneNumber;
      await user.save();
    } else {
      if (phoneUser || uidUser) {
        throw new ConflictError('An account is already linked to this email or phone number.');
      }

      const salt = await bcrypt.genSalt(10);
      const hashedPassword = await bcrypt.hash(password, salt);
      user = new User({
        fullName: fullName.trim(),
        phone: verifiedPhone.phoneNumber,
        email: normalizedEmail,
        emailVerified: true,
        password: hashedPassword,
        role: normalizedRole,
        firebaseUid: verifiedPhone.uid,
        firebasePhone: verifiedPhone.phoneNumber,
        verificationStatus: normalizedRole === 'MECHANIC' ? 'PENDING' : 'APPROVED',
        documents: {
          cnicFront: null,
          cnicBack: null,
          workshopPics: [],
          policeCert: null,
          uploadedAt: null,
        },
        vehicles: [],
      });
      await user.save();
    }

    const session = this.createSession(user);
    return {
      status: emailUser ? 200 : 201,
      body: {
        message: emailUser ? 'Phone verified and account linked.' : 'Phone verified and account created.',
        ...session,
      },
    };
  }

  async firebaseRecoverPassword({ idToken, newPassword }) {
    if (!Validator.isValidPassword(newPassword, 6)) {
      throw new ValidationError('A new password of at least 6 characters is required.');
    }

    const verifiedPhone = await verifyFirebasePhoneIdToken(idToken);
    const phoneValues = Validator.getPhoneLookupValues(verifiedPhone.phoneNumber);
    const [uidUser, phoneUser] = await Promise.all([
      User.findOne({ firebaseUid: verifiedPhone.uid }),
      User.findOne({
        $or: [
          { firebasePhone: verifiedPhone.phoneNumber },
          { phone: { $in: phoneValues } },
        ],
      }),
    ]);
    const user = phoneUser;

    if (
      user
      && ['DRIVER', 'MECHANIC'].includes(user.role)
      && user.isActive !== false
      && Validator.normalizePhone(user.phone) === verifiedPhone.phoneNumber
      && (!user.firebaseUid || user.firebaseUid === verifiedPhone.uid)
      && (!uidUser || uidUser.id === user.id)
    ) {
      const salt = await bcrypt.genSalt(10);
      user.password = await bcrypt.hash(newPassword, salt);
      user.tokenVersion = Number(user.tokenVersion || 0) + 1;
      await user.save();
    }

    return {
      message: 'If the verification details are eligible, password recovery has been processed.',
    };
  }

  async changePassword(userId, currentPassword, newPassword) {
    if (typeof currentPassword !== 'string' || !Validator.isValidPassword(newPassword, 1)) {
      throw new ValidationError('Valid currentPassword and newPassword are required.');
    }
    if (newPassword.length < 6) {
      throw new ValidationError('New password must be at least 6 characters');
    }

    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      throw new ValidationError('Current password is incorrect');
    }

    const salt = await bcrypt.genSalt(10);
    user.password = await bcrypt.hash(newPassword, salt);
    user.tokenVersion = Number(user.tokenVersion || 0) + 1;
    await user.save();
    return { message: 'Password changed successfully' };
  }

  async logout(userId) {
    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    user.tokenVersion = Number(user.tokenVersion || 0) + 1;
    await user.save();
    return { message: 'Logged out and session revoked.' };
  }

  async getCurrentUser(userId) {
    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    return { user: this.sanitizeUser(user) };
  }

  async deactivateOwnAccount(userId, currentPassword) {
    if (typeof currentPassword !== 'string' || !currentPassword) {
      throw new ValidationError('Current password is required to deactivate your account.');
    }

    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    if (user.role === 'ADMIN') {
      throw new AuthorizationError('Admin accounts cannot be self-deactivated.');
    }

    const isMatch = await bcrypt.compare(currentPassword, user.password);
    if (!isMatch) {
      throw new ValidationError('Current password is incorrect.');
    }

    user.isActive = false;
    user.tokenVersion = Number(user.tokenVersion || 0) + 1;
    user.deletedAt = new Date().toISOString();
    await user.save();
    return { message: 'Account deactivated successfully.' };
  }

  async removeFiles(files = []) {
    await Promise.all(files.map(async (filePath) => {
      try {
        await fs.promises.unlink(filePath);
      } catch (error) {
        if (error.code !== 'ENOENT') this.logError('File cleanup failed', error);
      }
    }));
  }

  async verifyUploadedFileSignatures(uploadedFiles) {
    for (const file of uploadedFiles) {
      const handle = await fs.promises.open(file.path, 'r');
      try {
        const header = Buffer.alloc(12);
        const { bytesRead } = await handle.read(header, 0, 12, 0);
        if (!Validator.hasValidFileSignature(header.subarray(0, bytesRead), file.mimetype)) {
          throw new ValidationError('Uploaded file content does not match its declared file type.');
        }
      } finally {
        await handle.close();
      }
    }
  }

  async uploadMechanicDocuments(userId, files = {}) {
    const uploadedFiles = Object.values(files).flat();
    const uploadedPaths = uploadedFiles.map((file) => file.path);

    if (
      !files.cnicFront?.[0]
      || !files.cnicBack?.[0]
      || files.workshopPics?.length !== 5
      || !files.license?.[0] || !files.utilityBill?.[0] || !files.policeCert?.[0]
    ) {
      await this.removeFiles(uploadedPaths);
      throw new ValidationError('Upload a CNIC front and back, a driving licence, a utility bill, five workshop photos and a police certificate.');
    }

    try {
      await this.verifyUploadedFileSignatures(uploadedFiles);

      const user = await User.findOne({ id: userId });
      if (!user) {
        await this.removeFiles(uploadedPaths);
        throw new NotFoundError('User not found');
      }

      const previousDocuments = user.documents || {};
      const previousFiles = [
        previousDocuments.license, previousDocuments.utilityBill,
        previousDocuments.cnicFront,
        previousDocuments.cnicBack,
        ...(previousDocuments.workshopPics || []),
        previousDocuments.policeCert,
      ].filter((filename) => typeof filename === 'string' && DOCUMENT_FILENAME_RE.test(filename));

      user.documents = {
        license: files.license[0].filename, utilityBill: files.utilityBill[0].filename,
        cnicFront: files.cnicFront[0].filename,
        cnicBack: files.cnicBack[0].filename,
        workshopPics: files.workshopPics.map((file) => file.filename),
        policeCert: files.policeCert[0].filename,
        uploadedAt: new Date().toISOString(),
      };
      Object.assign(user, {
        verificationStatus: 'PENDING', verifiedAt: null,
        faceVerified: false, faceVerifiedAt: null, livenessScore: null,
        biometricMatchScore: null, biometricMatchStatus: null, biometricCheckedAt: null,
      });
      await user.save();

      await this.removeFiles(previousFiles.map((filename) => path.join(this.uploadDir, filename)));

      return {
        message: 'Verification documents uploaded successfully. Awaiting admin review.',
        documents: user.documents,
        user: this.sanitizeUser(user),
      };
    } catch (error) {
      await this.removeFiles(uploadedPaths);
      throw error;
    }
  }
}

module.exports = AuthService;
