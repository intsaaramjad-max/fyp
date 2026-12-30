const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const BaseService = require('../core/BaseService');
const Validator = require('../core/Validator');
const {
  ValidationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
} = require('../core/AppError');
const User = require('../models/User');
const Request = require('../models/Request');
const Feedback = require('../models/Feedback');

const AVATAR_FILENAME_RE = /^[A-Za-z0-9_-]+-avatar-\d+-[a-f0-9]{16}\.(jpg|png|webp)$/;
const AVATAR_EXTENSIONS = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

class ProfileService extends BaseService {
  constructor(uploadDir = path.join(__dirname, '..', 'uploads')) {
    super();
    this.uploadDir = uploadDir;
  }
  async getProfile(userId) {
    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    let stats = {};

    if (user.role === 'DRIVER') {
      const [myReqs, myFeedback] = await Promise.all([
        Request.find({ driverId: userId }),
        Feedback.find({ driverId: userId }),
      ]);
      const completed = myReqs.filter((r) => r.status === 'COMPLETED');
      const avgRating = myFeedback.length === 0
        ? null
        : parseFloat((myFeedback.reduce((sum, f) => sum + f.rating, 0) / myFeedback.length).toFixed(1));
      stats = {
        totalRescues: completed.length,
        totalVehicles: (user.vehicles || []).length,
        rating: avgRating,
        totalRequests: myReqs.length,
        memberSince: user.createdAt,
      };
    } else if (user.role === 'MECHANIC') {
      const [myJobs, myFeedback] = await Promise.all([
        Request.find({ mechanicId: userId, status: 'COMPLETED' }),
        Feedback.find({ mechanicId: userId }),
      ]);
      const avgRating = myFeedback.length === 0
        ? null
        : parseFloat((myFeedback.reduce((sum, f) => sum + f.rating, 0) / myFeedback.length).toFixed(1));
      stats = {
        completedJobs: myJobs.length,
        rating: avgRating,
        totalReviews: myFeedback.length,
        totalEarnings: myJobs.reduce((sum, r) => sum + (parseFloat(r.cost) || 0), 0).toFixed(2),
        memberSince: user.createdAt,
        verificationStatus: user.verificationStatus,
      };
    }

    return { user: this.sanitizeUser(user), stats };
  }

  async updateProfile(userId, payload = {}) {
    const {
      fullName,
      phone,
      city,
      workshopName,
      experience,
      specialization,
      cnicNumber,
      servicesOffered,
      privacySettings,
    } = payload;

    if (fullName !== undefined && !Validator.isStringWithin(fullName, 1, 120)) {
      throw new ValidationError('fullName must be a non-empty string of at most 120 characters.');
    }
    if (phone !== undefined && typeof phone !== 'string') {
      throw new ValidationError('phone must be a string.');
    }
    if (phone !== undefined && !Validator.normalizePhone(phone)) {
      throw new ValidationError('phone must be a valid international or Pakistani phone number.');
    }
    for (const [field, val, max] of [
      ['city', city, 80],
      ['workshopName', workshopName, 120],
      ['experience', experience, 60],
      ['specialization', specialization, 160],
      ['cnicNumber', cnicNumber, 20],
    ]) {
      if (val !== undefined && (typeof val !== 'string' || val.trim().length > max)) {
        throw new ValidationError(`${field} must be a string of at most ${max} characters.`);
      }
    }

    if (servicesOffered !== undefined) {
      if (!Array.isArray(servicesOffered) || servicesOffered.length > 20) {
        throw new ValidationError('servicesOffered must be an array of at most 20 services.');
      }
      for (const item of servicesOffered) {
        if (
          !item
          || typeof item !== 'object'
          || !Validator.isStringWithin(item.id, 1, 40)
          || !Validator.isStringWithin(item.title, 1, 80)
          || typeof item.enabled !== 'boolean'
        ) {
          throw new ValidationError('Each service must include valid id, title, and enabled boolean.');
        }
      }
    }

    if (privacySettings !== undefined) {
      if (!privacySettings || typeof privacySettings !== 'object' || Array.isArray(privacySettings)) {
        throw new ValidationError('privacySettings must be an object.');
      }
      for (const key of ['twoFactorEnabled', 'locationSharingEnabled', 'analyticsEnabled']) {
        if (privacySettings[key] !== undefined && typeof privacySettings[key] !== 'boolean') {
          throw new ValidationError(`${key} must be a boolean.`);
        }
      }
    }

    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    if (phone !== undefined && Validator.normalizePhone(phone) !== Validator.normalizePhone(user.phone)) {
      throw new ConflictError('Phone number changes require a separate phone-verification flow.');
    }

    if (fullName !== undefined) user.fullName = fullName.trim();
    if (city !== undefined) user.city = city.trim();
    if (workshopName !== undefined) user.workshopName = workshopName.trim();
    if (experience !== undefined) user.experience = experience.trim();
    if (specialization !== undefined) user.specialization = specialization.trim();
    if (cnicNumber !== undefined) user.cnicNumber = cnicNumber.trim();
    if (servicesOffered !== undefined) {
      user.servicesOffered = servicesOffered.map((item) => ({
        id: item.id.trim(),
        title: item.title.trim(),
        detail: typeof item.detail === 'string' ? item.detail.trim().slice(0, 200) : '',
        rate: typeof item.rate === 'string' ? item.rate.trim().slice(0, 60) : '',
        enabled: item.enabled,
      }));
    }
    if (privacySettings !== undefined) {
      if (privacySettings.twoFactorEnabled === true && (user.role === 'ADMIN' || !user.firebaseUid ||
          !user.firebasePhone || Validator.normalizePhone(user.phone) !== Validator.normalizePhone(user.firebasePhone))) {
        throw new ValidationError('Enable two-step login only with a verified driver or mechanic phone.');
      }
      user.privacySettings = {
        twoFactorEnabled: privacySettings.twoFactorEnabled ?? user.privacySettings?.twoFactorEnabled ?? false,
        locationSharingEnabled: privacySettings.locationSharingEnabled ?? user.privacySettings?.locationSharingEnabled ?? true,
        analyticsEnabled: privacySettings.analyticsEnabled ?? user.privacySettings?.analyticsEnabled ?? true,
      };
    }

    user.updatedAt = new Date().toISOString();
    await user.save();
    return { message: 'Profile updated', user: this.sanitizeUser(user) };
  }

  bankKey() {
    const secret = process.env.BANK_DETAILS_KEY;
    if (!/^[a-f0-9]{64}$/i.test(secret || '')) {
      throw new ValidationError('Bank storage must be configured by the server administrator.');
    }
    return Buffer.from(secret, 'hex');
  }

  async saveBank(userId, { bankName, holder, iban }) {
    const account = typeof iban === 'string' ? iban.replace(/\s/g,'').toUpperCase() : '';
    if (!Validator.isStringWithin(bankName,2,80) || !Validator.isStringWithin(holder,2,100) ||
        !/^PK\d{2}[A-Z]{4}[A-Z0-9]{16}$/.test(account)) {
      throw new ValidationError('Enter the bank, account title and a Pakistani IBAN.');
    }
    const digits = (account.slice(4) + account.slice(0,4)).replace(/[A-Z]/g, c => String(c.charCodeAt(0)-55));
    if (BigInt(digits) % 97n !== 1n) throw new ValidationError('Check the IBAN digits.');
    const iv = crypto.randomBytes(12);
    const cipher = crypto.createCipheriv('aes-256-gcm', this.bankKey(), iv);
    cipher.setAAD(Buffer.from(userId));
    const value = JSON.stringify({ bankName: bankName.trim(), holder: holder.trim(), iban: account });
    const encrypted = Buffer.concat([cipher.update(value,'utf8'), cipher.final()]);
    const bankDetails = Buffer.concat([iv, cipher.getAuthTag(), encrypted]).toString('base64');
    await User.updateOne({ id:userId }, { $set:{ bankDetails } });
    return this.getBank(userId);
  }

  async getBank(userId) {
    const user = this.requireFound(await User.findOne({ id:userId }).select('+bankDetails'));
    if (!user.bankDetails) return { bank:null };
    const raw = Buffer.from(user.bankDetails,'base64');
    const decipher = crypto.createDecipheriv('aes-256-gcm', this.bankKey(), raw.subarray(0,12));
    decipher.setAAD(Buffer.from(userId));
    decipher.setAuthTag(raw.subarray(12,28));
    const { bankName, holder, iban } = JSON.parse(Buffer.concat([decipher.update(raw.subarray(28)), decipher.final()]).toString());
    return { bank:{ bankName, holder, lastFour:iban.slice(-4) } };
  }

  async removeBank(userId) {
    await User.updateOne({ id:userId }, { $unset:{ bankDetails:1 } });
  }

  async listContacts(userId) {
    const user = this.requireFound(await User.findOne({ id: userId }).select('+emergencyContacts'));
    return { contacts: user.emergencyContacts || [] };
  }

  async addContact(userId, { name, relation = 'Contact', phone }) {
    const number = typeof phone === 'string' && Validator.normalizePhone(phone);
    if (!number || typeof name !== 'string' || name.trim().length < 2 || name.trim().length > 80 ||
        typeof relation !== 'string' || !relation.trim() || relation.trim().length > 40) {
      throw new ValidationError('Enter a valid contact name, relationship and phone number.');
    }
    const contact = { id: crypto.randomUUID(), name: name.trim(), relation: relation.trim(), phone: number };
    const saved = await User.updateOne({
      id: userId, 'emergencyContacts.phone': { $ne: number }, 'emergencyContacts.19': { $exists: false },
    }, { $push: { emergencyContacts: contact } });
    if (!saved.modifiedCount) throw new ConflictError('Number already saved or 20-contact limit reached.');
    return { contact };
  }

  async removeContact(userId, id) {
    const removed = await User.updateOne({ id: userId, 'emergencyContacts.id': id },
      { $pull: { emergencyContacts: { id } } });
    if (!removed.modifiedCount) throw new NotFoundError('Contact not found.');
    return { message: 'Contact removed.' };
  }

  async listVehicles(userId) {
    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    return { vehicles: user.vehicles || [] };
  }

  async addVehicle(userId, { make, model, year, color, plateNumber, vehicleType, fuel, transmission }) {
    if (
      !Validator.isStringWithin(make, 1, 80)
      || !Validator.isStringWithin(model, 1, 80)
      || !Validator.isStringWithin(plateNumber, 1, 32)
      || (year !== undefined && year !== '' && !/^\d{4}$/.test(String(year)))
      || (color !== undefined && !Validator.isStringWithin(color, 0, 40))
      || (fuel !== undefined && !['Diesel', 'Petrol', 'Hybrid', 'Electric'].includes(fuel))
      || (transmission !== undefined && !['Manual', 'Automatic'].includes(transmission))
      || (vehicleType !== undefined && !Validator.isStringWithin(vehicleType, 1, 40))
    ) {
      throw new ValidationError('Valid make, model, plateNumber, year, color, and vehicleType are required.');
    }

    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    if (!user.vehicles) user.vehicles = [];
    if (user.vehicles.length >= 5) {
      throw new ValidationError('Maximum 5 vehicles allowed');
    }
    if (user.vehicles.find((v) => v.plateNumber.toLowerCase() === plateNumber.trim().toLowerCase())) {
      throw new ValidationError('Vehicle with this plate number already exists');
    }

    const vehicle = {
      make: make.trim(),
      model: model.trim(),
      year: year ? String(year) : '',
      color: color ? color.trim() : '',
      plateNumber: plateNumber.trim().toUpperCase(),
      fuel, transmission,
      vehicleType: vehicleType || 'Car',
      isPrimary: user.vehicles.length === 0,
      addedAt: new Date().toISOString(),
    };

    user.vehicles.push(vehicle);
    await user.save();
    return { message: 'Vehicle added successfully', vehicle: user.vehicles[user.vehicles.length - 1] };
  }

  async updateVehicle(userId, vehicleId, { make, model, year, color, plateNumber, vehicleType, fuel, transmission }) {
    if (
      (make !== undefined && !Validator.isStringWithin(make, 1, 80))
      || (model !== undefined && !Validator.isStringWithin(model, 1, 80))
      || (year !== undefined && year !== '' && !/^\d{4}$/.test(String(year)))
      || (color !== undefined && !Validator.isStringWithin(color, 0, 40))
      || (plateNumber !== undefined && !Validator.isStringWithin(plateNumber, 1, 32))
      || (fuel !== undefined && !['Diesel', 'Petrol', 'Hybrid', 'Electric'].includes(fuel))
      || (transmission !== undefined && !['Manual', 'Automatic'].includes(transmission))
      || (vehicleType !== undefined && !Validator.isStringWithin(vehicleType, 1, 40))
    ) {
      throw new ValidationError('Vehicle fields are invalid.');
    }

    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    const vehicle = user.vehicles.id(vehicleId) || user.vehicles.find((v) => v.id === vehicleId);
    this.requireFound(vehicle, 'Vehicle not found');

    if (make) vehicle.make = make.trim();
    if (model) vehicle.model = model.trim();
    if (year !== undefined) vehicle.year = String(year);
    if (color !== undefined) vehicle.color = color.trim();
    if (plateNumber && user.vehicles.some(v => v.id !== vehicle.id
      && v.plateNumber.toLowerCase() === plateNumber.trim().toLowerCase())) {
      throw new ValidationError('Vehicle with this plate number already exists');
    }
    if (plateNumber) vehicle.plateNumber = plateNumber.trim().toUpperCase();
    if (fuel) vehicle.fuel = fuel;
    if (transmission) vehicle.transmission = transmission;
    if (vehicleType) vehicle.vehicleType = vehicleType;

    await user.save();
    return { message: 'Vehicle updated', vehicle };
  }

  async deleteVehicle(userId, vehicleId) {
    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    const before = (user.vehicles || []).length;
    user.vehicles = (user.vehicles || []).filter((v) => v.id !== vehicleId);
    if (user.vehicles.length === before) {
      throw new NotFoundError('Vehicle not found');
    }

    if (user.vehicles.length > 0 && !user.vehicles.some((v) => v.isPrimary)) {
      user.vehicles[0].isPrimary = true;
    }

    await user.save();
    return { message: 'Vehicle deleted', vehicles: user.vehicles };
  }

  async setPrimaryVehicle(userId, vehicleId) {
    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    if (!(user.vehicles || []).some((vehicle) => vehicle.id === vehicleId)) {
      throw new NotFoundError('Vehicle not found');
    }

    user.vehicles = (user.vehicles || []).map((v) => {
      v.isPrimary = v.id === vehicleId;
      return v;
    });
    await user.save();
    return { message: 'Primary vehicle updated', vehicles: user.vehicles };
  }

  async setAvailability(userId, isAvailable) {
    if (typeof isAvailable !== 'boolean') {
      throw new ValidationError('isAvailable must be a boolean');
    }

    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    if (user.isActive === false || user.verificationStatus !== 'APPROVED') {
      throw new AuthorizationError('Admin approval is required to change mechanic availability.');
    }

    user.isAvailable = isAvailable;
    if (!isAvailable) {
      user.autoAccept = false;
      await User.updateOne({ id:userId }, { $unset:{dispatchLocation:1} });
    }
    await user.save();
    return { message: `You are now ${isAvailable ? 'Online' : 'Offline'}`, user: this.sanitizeUser(user) };
  }

  async uploadAvatar(userId, file) {
    if (!file || !Buffer.isBuffer(file.buffer) || file.buffer.length === 0) {
      throw new ValidationError('A valid JPEG, PNG, or WebP image file is required.');
    }
    const ext = AVATAR_EXTENSIONS[file.mimetype];
    if (!ext || !Validator.hasValidFileSignature(file.buffer, file.mimetype)) {
      throw new ValidationError('Uploaded avatar must be a valid JPEG, PNG, or WebP image.');
    }

    const user = this.requireFound(await User.findOne({ id: userId }), 'User not found');
    await fs.promises.mkdir(this.uploadDir, { recursive: true });
    const safeUserId = String(userId).replace(/[^A-Za-z0-9_-]/g, '_');
    const filename = `${safeUserId}-avatar-${Date.now()}-${crypto.randomBytes(8).toString('hex')}${ext}`;
    const targetPath = path.join(this.uploadDir, filename);
    await fs.promises.writeFile(targetPath, file.buffer);

    const previousAvatar = user.avatarFilename;
    user.profileImage = `/api/profile/avatar/${encodeURIComponent(user.id)}?v=${Date.now()}`;
    user.avatarFilename = filename;
    user.updatedAt = new Date().toISOString();
    await user.save();

    if (typeof previousAvatar === 'string' && AVATAR_FILENAME_RE.test(previousAvatar)) {
      await fs.promises.unlink(path.join(this.uploadDir, previousAvatar)).catch(() => {});
    }
    return { message: 'Profile avatar updated', profileImage: user.profileImage, user: this.sanitizeUser(user) };
  }

  async getAvatarPath(userId) {
    const user = await User.findOne({ id: userId }).select('id avatarFilename');
    const filename = user?.avatarFilename;
    if (!filename || path.basename(filename) !== filename || !AVATAR_FILENAME_RE.test(filename)) {
      throw new NotFoundError('Avatar not found.');
    }
    const filePath = path.join(this.uploadDir, filename);
    if (!fs.existsSync(filePath)) {
      throw new NotFoundError('Avatar file is unavailable.');
    }
    return filePath;
  }
}

module.exports = ProfileService;
