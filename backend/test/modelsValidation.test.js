const assert = require('node:assert/strict');
const { test, describe } = require('node:test');

const User = require('../models/User');
const Request = require('../models/Request');
const Feedback = require('../models/Feedback');
const SupportTicket = require('../models/SupportTicket');

const validateDoc = async (doc) => {
  try {
    await doc.validate();
    return null;
  } catch (err) {
    return err;
  }
};

describe('User Model Schema Validation', () => {
  test('valid driver passes schema validation', async () => {
    const user = new User({
      fullName: 'Ahmad Khan',
      email: 'ahmad.khan@example.com',
      phone: '+923001234567',
      password: 'hashed_password_123',
      role: 'DRIVER',
    });
    const err = await validateDoc(user);
    assert.equal(err, null);
    assert.equal(user.role, 'DRIVER');
    assert.equal(user.verificationStatus, 'APPROVED'); // Driver defaults to APPROVED
    assert.equal(user.isActive, true);
  });

  test('valid mechanic defaults verificationStatus to PENDING in model schema', async () => {
    const mechanic = new User({
      fullName: 'Mechanic Tariq',
      email: 'tariq@example.com',
      phone: '+923007654321',
      password: 'hashed_password_123',
      role: 'MECHANIC',
    });
    const err = await validateDoc(mechanic);
    assert.equal(err, null);
    assert.equal(mechanic.role, 'MECHANIC');
    assert.equal(mechanic.verificationStatus, 'PENDING');
  });

  test('missing required fields (fullName, email, password, phone, role) fails validation', async () => {
    const emptyUser = new User({});
    const err = await validateDoc(emptyUser);
    assert.ok(err, 'Expected validation error for empty user');
    assert.ok(err.errors.fullName, 'Expected error for missing fullName');
    assert.ok(err.errors.email, 'Expected error for missing email');
    assert.ok(err.errors.password, 'Expected error for missing password');
    assert.ok(err.errors.phone, 'Expected error for missing phone');
    assert.ok(err.errors.role, 'Expected error for missing role');
  });

  test('invalid role is rejected by enum validation', async () => {
    const invalidRoleUser = new User({
      fullName: 'Hacker User',
      email: 'hacker@example.com',
      phone: '+923000000000',
      password: 'password123',
      role: 'SUPERADMIN', // Not in ['DRIVER', 'MECHANIC', 'ADMIN']
    });
    const err = await validateDoc(invalidRoleUser);
    assert.ok(err, 'Expected validation error for invalid role');
    assert.ok(err.errors.role);
  });

  test('email is normalized to lowercase', () => {
    const user = new User({
      fullName: 'Mixed Case Email',
      email: 'UsEr.NaMe@DoMaIn.CoM',
      phone: '+923001112233',
      password: 'password123',
      role: 'DRIVER',
    });
    assert.equal(user.email, 'user.name@domain.com');
  });

  test('toJSON strips sensitive and internal fields (_id, __v, firebaseUid, firebasePhone)', () => {
    const user = new User({
      id: 'USR-12345',
      fullName: 'Privacy Test',
      email: 'privacy@example.com',
      phone: '+923001234567',
      password: 'secret_hash',
      role: 'DRIVER',
      firebaseUid: 'fb-uid-999',
      firebasePhone: '+923001234567',
    });
    const json = user.toJSON();
    assert.equal(json.id, 'USR-12345');
    assert.equal(json.fullName, 'Privacy Test');
    assert.equal(json._id, undefined, 'Internal _id should be deleted');
    assert.equal(json.__v, undefined, 'Internal __v should be deleted');
    assert.equal(json.firebaseUid, undefined, 'firebaseUid should be suppressed');
    assert.equal(json.firebasePhone, undefined, 'firebasePhone should be suppressed');
  });

  test('vehicle subdocument enforces required make, model, plateNumber', async () => {
    const user = new User({
      fullName: 'Vehicle Owner',
      email: 'vehicle@example.com',
      phone: '+923005556677',
      password: 'password123',
      role: 'DRIVER',
      vehicles: [
        {
          make: 'Toyota',
          model: 'Corolla',
          plateNumber: 'LEA-1234',
          isPrimary: true,
        },
      ],
    });
    const err = await validateDoc(user);
    assert.equal(err, null);
    assert.equal(user.vehicles.length, 1);
    assert.equal(user.vehicles[0].plateNumber, 'LEA-1234');
    assert.equal(user.vehicles[0].isPrimary, true);
  });
});

describe('Request Model Schema Validation', () => {
  test('valid service request passes schema validation with default PENDING status', async () => {
    const req = new Request({
      driverId: 'USR-DRIVER-1',
      serviceType: 'Flat Tire',
      location: { latitude: 31.5204, longitude: 74.3587, address: 'Lahore, Pakistan' },
    });
    const err = await validateDoc(req);
    assert.equal(err, null);
    assert.equal(req.status, 'PENDING');
    assert.ok(req.id.startsWith('SR-'));
  });

  test('missing required fields (driverId, serviceType, location) fails validation', async () => {
    const emptyReq = new Request({});
    const err = await validateDoc(emptyReq);
    assert.ok(err);
    assert.ok(err.errors.driverId);
    assert.ok(err.errors.serviceType);
    assert.ok(err.errors.location);
  });

  test('valid lifecycle statuses pass validation', async () => {
    const validStatuses = ['PENDING', 'ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED'];
    for (const status of validStatuses) {
      const req = new Request({
        driverId: 'USR-1',
        serviceType: 'Battery Jumpstart',
        location: { lat: 31.5, lng: 74.3 },
        status,
      });
      const err = await validateDoc(req);
      assert.equal(err, null, `Status ${status} should be valid`);
    }
  });

  test('invalid status is rejected by enum validation', async () => {
    const invalidReq = new Request({
      driverId: 'USR-1',
      serviceType: 'Towing',
      location: { lat: 31.5, lng: 74.3 },
      status: 'UNDER_REVIEW', // Not a valid status
    });
    const err = await validateDoc(invalidReq);
    assert.ok(err);
    assert.ok(err.errors.status);
  });

  test('toJSON strips _id and __v', () => {
    const req = new Request({
      driverId: 'USR-1',
      serviceType: 'Fuel Delivery',
      location: { lat: 31.5, lng: 74.3 },
    });
    const json = req.toJSON();
    assert.equal(json._id, undefined);
    assert.equal(json.__v, undefined);
    assert.ok(json.id);
  });
});

describe('Feedback Model Schema Validation', () => {
  test('valid feedback within 1-5 rating range passes validation', async () => {
    const fb = new Feedback({
      requestId: 'SR-100',
      mechanicId: 'MEC-1',
      driverId: 'DRV-1',
      rating: 5,
      comment: 'Excellent roadside assistance!',
      serviceType: 'Tire Change',
    });
    const err = await validateDoc(fb);
    assert.equal(err, null);
    assert.ok(fb.id.startsWith('FB-'));
  });

  test('rating below 1 is rejected', async () => {
    const fb = new Feedback({
      requestId: 'SR-100',
      mechanicId: 'MEC-1',
      driverId: 'DRV-1',
      rating: 0,
      serviceType: 'Tire Change',
    });
    const err = await validateDoc(fb);
    assert.ok(err);
    assert.ok(err.errors.rating);
  });

  test('rating above 5 is rejected', async () => {
    const fb = new Feedback({
      requestId: 'SR-100',
      mechanicId: 'MEC-1',
      driverId: 'DRV-1',
      rating: 6,
      serviceType: 'Tire Change',
    });
    const err = await validateDoc(fb);
    assert.ok(err);
    assert.ok(err.errors.rating);
  });
});

describe('SupportTicket Model Schema Validation', () => {
  test('valid support ticket passes schema validation with default OPEN status', async () => {
    const ticket = new SupportTicket({
      userId: 'USR-1',
      message: 'Need help with receipt for request SR-101',
    });
    const err = await validateDoc(ticket);
    assert.equal(err, null);
    assert.equal(ticket.status, 'OPEN');
    assert.ok(ticket.id.startsWith('TKT-'));
  });

  test('missing message fails validation', async () => {
    const ticket = new SupportTicket({
      userId: 'USR-1',
    });
    const err = await validateDoc(ticket);
    assert.ok(err);
    assert.ok(err.errors.message);
  });
});
