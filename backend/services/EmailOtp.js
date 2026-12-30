const { randomInt, randomUUID, randomBytes, createHmac, timingSafeEqual } = require('node:crypto');
const nodemailer = require('nodemailer');
const Validator = require('../core/Validator');
const { AuthenticationError, ValidationError, TooManyRequestsError, ServiceUnavailableError } = require('../core/AppError');

const ttl = 300000;
const resendDelay = 60000;
const subjects = { signup: 'verify your email', login: 'sign in', recovery: 'reset your password' };
const invalid = () => new AuthenticationError('Incorrect or expired email code. Request a new code if needed.');
const unavailable = () => new ServiceUnavailableError('Email delivery is unavailable. Please try again later.');

class EmailOtp {
  constructor() {
    this.pending = new Map();
    this.secret = randomBytes(32);
  }

  normalize(email) {
    if (!Validator.isValidEmail(email) || /[<>,;:"\\\r\n]/.test(email)) throw new ValidationError('Enter one valid email address.');
    return email.trim().toLowerCase();
  }

  transport() {
    const { SMTP_HOST: host, SMTP_PORT, SMTP_USER: user, SMTP_PASS: pass, SMTP_FROM: from } = process.env;
    const port = Number(SMTP_PORT);
    if (!host || !user || !pass || !Validator.isValidEmail(from) || ![465, 587].includes(port)) throw unavailable();
    return nodemailer.createTransport({
      host, port, secure: port === 465, requireTLS: true, auth: { user, pass },
      tls: { minVersion: 'TLSv1.2', rejectUnauthorized: true },
      connectionTimeout: 7000, greetingTimeout: 5000, socketTimeout: 10000,
      disableFileAccess: true, disableUrlAccess: true,
    });
  }

  async deliver(email, purpose, code) {
    const mail = this.transport();
    const result = await mail.sendMail({
      from: { name: 'RoadRescue AI', address: process.env.SMTP_FROM },
      to: { address: email, name: '' },
      subject: 'RoadRescue AI verification code',
      text: 'Use ' + code + ' to ' + subjects[purpose] + ' on RoadRescue AI. It expires in 5 minutes. Never share this code. If you did not request it, ignore this email.',
    });
    if (!result.accepted?.length) throw unavailable();
  }

  digest(id, code) {
    return createHmac('sha256', this.secret).update(id + ':' + code).digest();
  }

  async issue(address, purpose, binding) {
    const email = this.normalize(address);
    if (!Object.hasOwn(subjects, purpose)) throw new ValidationError('Invalid email action.');
    const key = purpose + ':' + email;
    const previous = this.pending.get(key);
    if (previous && Date.now() < previous.created + resendDelay)
      throw new TooManyRequestsError('Wait one minute before requesting another email code.');
    if (this.pending.size >= 5000) throw unavailable();
    const id = randomUUID();
    const code = String(randomInt(1000000)).padStart(6, '0');
    const entry = { id, binding, created: Date.now(), attempts: 0, digest: this.digest(id,code) };
    this.pending.set(key, entry);
    const remove = () => { if (this.pending.get(key) === entry) this.pending.delete(key); };
    setTimeout(remove, ttl).unref();
    try {
      if (binding) await this.deliver(email, purpose, code);
    } catch {
      remove();
      throw unavailable();
    }
    return { emailChallengeId: id, expiresIn: ttl / 1000, resendAfter: resendDelay / 1000 };
  }

  consume(address, purpose, binding, { emailChallengeId, emailCode }) {
    const key = purpose + ':' + this.normalize(address);
    const entry = this.pending.get(key);
    if (!entry || entry.id !== emailChallengeId || entry.created + ttl <= Date.now()) throw invalid();
    entry.attempts++;
    if (!binding || entry.binding !== binding || typeof emailCode !== 'string' || !/^\d{6}$/.test(emailCode)
        || !timingSafeEqual(entry.digest, this.digest(entry.id, emailCode))) {
      if (entry.attempts >= 5) this.pending.delete(key);
      throw invalid();
    }
    this.pending.delete(key);
  }
}

module.exports = new EmailOtp();
