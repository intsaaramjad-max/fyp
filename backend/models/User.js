const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');

const vehicleSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
    default: () => 'VH-' + Date.now() + Math.random().toString(36).slice(2, 5)
  },
  make: { type: String, required: true },
  model: { type: String, required: true },
  year: { type: String, default: '' },
  color: { type: String, default: '' },
  plateNumber: { type: String, required: true },
  fuel: { type: String, default: '' },
  transmission: { type: String, default: '' },
  vehicleType: { type: String, default: 'Car' },
  isPrimary: { type: Boolean, default: false },
  addedAt: { type: String, default: () => new Date().toISOString() }
});

const userSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
    unique: true,
    default: randomUUID
  },
  fullName: { type: String, required: true },
  email: { type: String, required: true, unique: true, lowercase: true, trim: true },
  phone: { type: String, required: true },
  emailVerified: { type: Boolean, default: false },
  firebaseUid: { type: String, unique: true, sparse: true, default: undefined },
  firebasePhone: { type: String, unique: true, sparse: true, default: undefined },
  password: { type: String, required: true },
  role: { type: String, required: true, enum: ['DRIVER', 'MECHANIC', 'ADMIN'] },
  createdAt: { type: String, default: () => new Date().toISOString() },
  verificationStatus: { type: String, enum: ['PENDING', 'APPROVED', 'REJECTED'], default() { return this.role === 'MECHANIC' ? 'PENDING' : 'APPROVED'; } },
  documents: {
    license: String,
    utilityBill: String,
    cnicFront: { type: String, default: null },
    cnicBack: { type: String, default: null },
    workshopPics: [{ type: String }],
    policeCert: { type: String, default: null },
    uploadedAt: { type: String, default: null }
  },
  faceVerified: { type: Boolean, default: false },
  livenessScore: { type: Number, default: null },
  faceVerifiedAt: { type: String, default: null },
  biometricMatchScore: { type: Number, default: null },
  biometricMatchStatus: { type: String, enum: ['MATCH', 'NO_MATCH'], default: null },
  biometricCheckedAt: { type: String, default: null },
  vehicles: [vehicleSchema],
  bankDetails: { type: String, select: false },
  autoAccept: { type: Boolean, default: false },
  dispatchLocation: { type: mongoose.Schema.Types.Mixed, select: false },
  emergencyContacts: {
    type: [new mongoose.Schema({ id: String, name: String, relation: String, phone: String }, { _id: false })],
    default: undefined,
    select: false,
  },
  city: { type: String, default: '' },
  workshopName: { type: String, default: '' },
  experience: { type: String, default: '' },
  specialization: { type: String, default: '' },
  cnicNumber: { type: String, default: '' },
  servicesOffered: [{
    id: { type: String, required: true },
    title: { type: String, required: true },
    detail: { type: String, default: '' },
    rate: { type: String, default: '' },
    enabled: { type: Boolean, default: true },
  }],
  privacySettings: {
    twoFactorEnabled: { type: Boolean, default: false },
    locationSharingEnabled: { type: Boolean, default: true },
    analyticsEnabled: { type: Boolean, default: true },
  },
  profileImage: { type: String, default: null },
  avatarFilename: { type: String, default: null },
  tokenVersion: { type: Number, default: 0 },
  isAvailable: { type: Boolean, default: true },
  walletBalance: { type: Number, default: 0 },
  isActive: { type: Boolean, default: true },
  verifiedAt: { type: String, default: null },
  updatedAt: { type: String, default: null },
  deletedAt: { type: String, default: null },
}, {
  timestamps: true
});

userSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret._id;
    delete ret.__v;
    delete ret.bankDetails;
    delete ret.dispatchLocation;
    delete ret.emergencyContacts;
    delete ret.password;
    delete ret.firebaseUid;
    delete ret.firebasePhone;
    delete ret.avatarFilename;
    delete ret.tokenVersion;
    return ret;
  }
});

const User = mongoose.model('User', userSchema);
module.exports = User;