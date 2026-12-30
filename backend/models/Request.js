const { randomUUID } = require('node:crypto');
const mongoose = require('mongoose');

const requestSchema = new mongoose.Schema({
  id: {
    type: String,
    required: true,
    unique: true,
    default: () => 'SR-' + randomUUID()
  },
  driverId: { type: String, required: true },
  serviceType: { type: String, required: true },
  location: { type: mongoose.Schema.Types.Mixed, required: true },
  vehicleDetails: { type: mongoose.Schema.Types.Mixed, default: '' },
  notes: { type: String, default: '' },
  status: {
    type: String,
    enum: ['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'],
    default: 'PENDING'
  },
  mechanicId: { type: String, default: null },
  mechanicName: { type: String, default: null },
  mechanicLocation: {
    latitude: { type: Number, min: -90, max: 90 },
    longitude: { type: Number, min: -180, max: 180 },
    updatedAt: { type: Date },
  },
  cost: { type: String, default: null },
  repairCharge: Number,
  distanceCharge: Number,
  repairSummary: String,
  driverPaidAt: Date,
  receivedAt: Date,
  arrivedAt: Date,
  declinedBy: { type: [String], select: false, default: undefined },
  securityFee: { type: Number, default: 0 },
  totalAmount: { type: Number, default: 0 },
  sandboxTracker: { type: String, select: false },
  sandboxVerified: { type: Boolean, default: false },
  paymentStatus: { type: String, enum: ['UNPAID', 'PAID'], default: 'UNPAID' },
  createdAt: { type: String, default: () => new Date().toISOString() },
  updatedAt: { type: String, default: () => new Date().toISOString() },
  completedAt: { type: String, default: null }
}, {
  timestamps: true
});

requestSchema.set('toJSON', {
  transform: (doc, ret) => {
    delete ret.declinedBy;
    delete ret.sandboxTracker;
    delete ret._id;
    delete ret.__v;
    return ret;
  }
});

const Request = mongoose.model('Request', requestSchema);
module.exports = Request;