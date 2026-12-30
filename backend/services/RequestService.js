const BaseService = require('../core/BaseService');
const Validator = require('../core/Validator');
const {
  ValidationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
} = require('../core/AppError');
const Request = require('../models/Request');
const User = require('../models/User');

const VALID_STATUSES = new Set(['ACCEPTED', 'IN_PROGRESS', 'COMPLETED', 'CANCELLED']);

class RequestService extends BaseService {
  async setDispatch(id, { latitude, longitude, radiusKm, autoAccept }) {
    if (autoAccept === false && latitude === undefined && longitude === undefined) {
      await User.updateOne({ id }, { $set: { autoAccept: false }, $unset: { dispatchLocation: 1 } });
      return { autoAccept: false };
    }
    if (typeof autoAccept !== 'boolean' || !Validator.isValidCoordinates(latitude, longitude) ||
        !Number.isFinite(radiusKm) || radiusKm <= 0 || radiusKm > 200) {
      throw new ValidationError('Choose a valid dispatch position and radius.');
    }
    const dispatchLocation = { latitude, longitude, radiusKm, updatedAt: new Date() };
    const result = await User.updateOne({ id, isActive:true, verificationStatus:'APPROVED', isAvailable:true },
      { $set: { autoAccept, dispatchLocation } });
    if (!result.matchedCount) throw new ConflictError('Go online to update dispatch settings.');
    return { autoAccept };
  }

  async broadcast(job) {
    const { latitude, longitude } = job.location;
    if (!Validator.isValidCoordinates(latitude, longitude)) return job;
    const candidates = await User.find({ role:'MECHANIC', isActive:true, verificationStatus:'APPROVED',
      isAvailable:true, 'dispatchLocation.updatedAt': { $gt: new Date(Date.now() - 15 * 60000) } })
      .select('+dispatchLocation');
    const matches = candidates.map(user => ({ user, distance: RequestService.calculateDistanceKm(
      latitude, longitude, user.dispatchLocation.latitude, user.dispatchLocation.longitude) }))
      .filter(({user, distance}) => distance <= user.dispatchLocation.radiusKm &&
        (!user.servicesOffered?.length || user.servicesOffered.some(service => {
          const title = service.title.toLowerCase();
          const issue = job.serviceType.toLowerCase();
          return service.enabled && (title.includes(issue) || issue.includes(title));
        }))).sort((a,b)=>a.distance-b.distance);
    for (const { user } of matches) {
      if (!user.autoAccept) continue;
      const claimed = await User.updateOne({ id:user.id, autoAccept:true, isAvailable:true,
        'dispatchLocation.updatedAt':user.dispatchLocation.updatedAt }, { $set:{autoAccept:false} });
      if (!claimed.modifiedCount) continue;
      if (await Request.exists({ mechanicId:user.id, status:{ $in:['ACCEPTED','IN_PROGRESS'] } })) continue;
      try {
        const accepted = await this.updateStatus(job.id, user, { status:'ACCEPTED' });
        await this.notify(user.id, 'Job accepted', job.serviceType + ' was automatically assigned to you.');
        return accepted.request;
      } catch (error) {
        if (![403,409].includes(error.status)) throw error;
      }
    }
    await Promise.all(matches.map(({user,distance}) =>
      this.notify(user.id,'Nearby request',job.serviceType + ' within ' + distance + ' km. Open Jobs to respond.')));
    return job;
  }

  async decline(id, mechanicId) {
    const result = await Request.updateOne({ id, status:'PENDING', mechanicId:null },
      { $addToSet:{ declinedBy: mechanicId } });
    if (!result.matchedCount) throw new ConflictError('This request is no longer pending.');
    return { skipped:true };
  }

  async arrive(id, mechanicId) {
    const request = await Request.findOneAndUpdate({id, mechanicId, status:'ACCEPTED', arrivedAt:null},
      { $set:{ arrivedAt:new Date() } }, { returnDocument:'after' });
    if (!request) throw new ConflictError('Arrival is unavailable for this request.');
    await this.notify(request.driverId,'Mechanic arrived',request.mechanicName + ' has reported arrival.');
    return { request };
  }

  async createRequest(driverId, { serviceType, location, vehicleDetails, notes }) {
    if (
      !Validator.isStringWithin(serviceType, 1, 100)
      || !location
      || typeof location !== 'object'
      || Array.isArray(location)
      || (vehicleDetails !== undefined && typeof vehicleDetails !== 'string'
        && (typeof vehicleDetails !== 'object' || Array.isArray(vehicleDetails)))
      || (notes !== undefined && !Validator.isStringWithin(notes, 0, 1000))
    ) {
      throw new ValidationError('A valid serviceType, location, vehicleDetails, and notes are required.');
    }

    const latitude = location.latitude ?? location.lat;
    const longitude = location.longitude ?? location.lng;
    const hasPin = latitude !== undefined || longitude !== undefined;
    const address = typeof location.address === 'string' ? location.address.trim() : '';
    if (address.length > 500 || (!address && !hasPin)
      || (hasPin && !Validator.isValidCoordinates(latitude, longitude))) {
      throw new ValidationError('Provide a pickup address or valid latitude and longitude.');
    }

    const newRequest = new Request({
      driverId,
      serviceType: serviceType.trim(),
      location: { address, ...(hasPin ? { latitude, longitude } : {}) },
      vehicleDetails: vehicleDetails || '',
      notes: notes || '',
      status: 'PENDING',
      mechanicId: null,
      mechanicName: null,
      cost: null,
    });

    await newRequest.save();
    let request = newRequest;
    try { request = await this.broadcast(newRequest); }
    catch (error) { this.logError('Nearby dispatch failed',error); }
    return { message: 'Service request created', request };
  }

  async listDriverRequests(driverId, query = {}) {
    const pagination = Validator.parsePagination(query);
    let dbQuery = Request.find({ driverId }).sort({ createdAt: -1 });
    if (pagination && typeof dbQuery.skip === 'function') {
      dbQuery = dbQuery.skip(pagination.skip).limit(pagination.limit);
    }
    const requests = await dbQuery;
    if (pagination) {
      const total = typeof Request.countDocuments === 'function'
        ? await Request.countDocuments({ driverId })
        : requests.length;
      return { requests, total, page: pagination.page, limit: pagination.limit };
    }
    return { requests };
  }

  async listMechanicRequests(mechanicId, query = {}) {
    const pagination = Validator.parsePagination(query);
    let dbQuery = Request.find({ mechanicId }).sort({ createdAt: -1 });
    if (pagination && typeof dbQuery.skip === 'function') {
      dbQuery = dbQuery.skip(pagination.skip).limit(pagination.limit);
    }
    const requests = await dbQuery;
    if (pagination) {
      const total = typeof Request.countDocuments === 'function'
        ? await Request.countDocuments({ mechanicId })
        : requests.length;
      return { requests, total, page: pagination.page, limit: pagination.limit };
    }
    return { requests };
  }

  static calculateDistanceKm(lat1, lon1, lat2, lon2) {
    const toRad = (deg) => (deg * Math.PI) / 180;
    const earthKm = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLon = toRad(lon2 - lon1);
    const a = (Math.sin(dLat / 2) ** 2)
      + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * (Math.sin(dLon / 2) ** 2);
    return Number((earthKm * (2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)))).toFixed(2));
  }

  async listPendingRequests({ unassignedOnly = false, statusQuery, query = {}, mechanicId = null } = {}) {
    if (statusQuery !== undefined && statusQuery !== 'PENDING') {
      throw new ValidationError('Only pending requests can be listed for matching.');
    }
    const filter = unassignedOnly ? { status: 'PENDING', mechanicId: null } : { status: 'PENDING' };
    if (mechanicId) filter.declinedBy = { $ne:mechanicId };
    let requests = await Request.find(filter).sort({ createdAt: -1 });

    const lat = query.lat !== undefined ? Number(query.lat) : null;
    const lng = query.lng !== undefined ? Number(query.lng) : null;
    const radiusKm = query.radiusKm !== undefined ? Number(query.radiusKm) : null;
    const hasOrigin = Validator.isValidCoordinates(lat, lng);

    if (((query.lat !== undefined || query.lng !== undefined) && !hasOrigin)
      || (radiusKm !== null && (!hasOrigin || !Number.isFinite(radiusKm) || radiusKm <= 0))) {
      throw new ValidationError('Provide a valid origin and positive search radius.');
    }

    let enabledServiceTitles = null;
    if (mechanicId) {
      const mechanic = await User.findOne({ id: mechanicId }).select('servicesOffered');
      if (Array.isArray(mechanic?.servicesOffered) && mechanic.servicesOffered.length > 0) {
        enabledServiceTitles = mechanic.servicesOffered
          .filter((svc) => svc.enabled !== false && svc.title)
          .map((svc) => svc.title.toLowerCase());
      }
    }

    if (hasOrigin || enabledServiceTitles) {
      requests = requests
        .map((reqDoc) => {
          const item = typeof reqDoc.toJSON === 'function' ? reqDoc.toJSON() : { ...reqDoc };
          const reqLat = Number(item.location?.latitude ?? item.location?.lat);
          const reqLng = Number(item.location?.longitude ?? item.location?.lng);
          if (hasOrigin && Validator.isValidCoordinates(reqLat, reqLng)) {
            item.distanceKm = RequestService.calculateDistanceKm(lat, lng, reqLat, reqLng);
          }
          if (enabledServiceTitles) {
            const st = String(item.serviceType || '').toLowerCase();
            item.skillMatch = enabledServiceTitles.some((title) => title.includes(st) || st.includes(title));
          }
          return item;
        })
        .filter((item) => {
          if (item.skillMatch === false) return false;
          if (hasOrigin && Number.isFinite(radiusKm) && radiusKm > 0) {
            return item.distanceKm <= radiusKm;
          }
          return true;
        });

      if (hasOrigin) {
        requests.sort((a, b) => (a.distanceKm ?? Number.MAX_SAFE_INTEGER) - (b.distanceKm ?? Number.MAX_SAFE_INTEGER));
      }
    }

    return { requests };
  }

  async getRequestById(requestId, actor) {
    const request = await Request.findOne({ id: requestId });
    // Pending jobs have the same visibility as the matching list, without contact details.
    if (actor.role === 'MECHANIC' && request?.status === 'PENDING' && !request.mechanicId) {
      const mechanic = await User.findOne({ id: actor.id }).select('isActive verificationStatus');
      if (mechanic?.isActive && mechanic.verificationStatus === 'APPROVED') return { request };
    }
    if (!request || !this.isRequestParticipant(request, actor)) {
      throw new NotFoundError('Request not found');
    }

    const driver = await User.findOne({ id: request.driverId }).select('fullName phone');
    const requestData = typeof request.toJSON === 'function' ? request.toJSON() : { ...request };
    requestData.driverName = driver?.fullName || null;
    requestData.driverPhone = driver?.phone || null;
    if (request.mechanicId && actor.id === request.driverId) {
      const mechanic = await User.findOne({id:request.mechanicId}).select('phone isActive');
      if (mechanic?.isActive) requestData.mechanicPhone = mechanic.phone;
    }
    return { request: requestData };
  }

  async updateMechanicLocation(requestId, mechanicId, { latitude, longitude }, io) {
    if (!Validator.isValidCoordinates(latitude, longitude)) {
      throw new ValidationError('Valid latitude and longitude coordinates are required.');
    }

    const updatedAt = new Date();
    const request = await Request.findOneAndUpdate(
      {
        id: requestId,
        mechanicId,
        status: { $in: ['ACCEPTED', 'IN_PROGRESS'] },
      },
      { $set: { mechanicLocation: { latitude, longitude, updatedAt } } },
      { returnDocument: 'after', runValidators: true },
    );

    if (!request) {
      const existing = await Request.findOne({ id: requestId });
      if (!existing) throw new NotFoundError('Request not found.');
      if (existing.mechanicId !== mechanicId) {
        throw new AuthorizationError('Only the assigned mechanic can share this request location.');
      }
      throw new ConflictError('Location sharing is available only for accepted or in-progress requests.');
    }

    if (io) {
      const payload = {
        requestId: request.id,
        mechanicId,
        mechanicLocation: request.mechanicLocation,
      };
      io.to(`request_${request.id}`).emit('mechanic:location', payload);
      io.to(`user_${request.driverId}`).emit('mechanic:location', payload);
    }

    return { request };
  }

  async confirmCashPayment(requestId, driverId) {
    const request = await Request.findOne({ id: requestId, driverId });
    if (!request) throw new NotFoundError('Request not found.');
    if (request.status !== 'COMPLETED') {
      throw new ConflictError('Payment can only be confirmed for a completed request.');
    }
    if (request.paymentStatus === 'PAID') {
      return { success: true, request };
    }

    const updatedRequest = await Request.findOneAndUpdate(
      { id: requestId, driverId, status: 'COMPLETED' },
      { $set: { driverPaidAt: new Date(), updatedAt: new Date().toISOString() } },
      { returnDocument: 'after', runValidators: true },
    );
    if (!updatedRequest) {
      throw new ConflictError('The request changed before payment could be confirmed.');
    }

    return { success: true, request: updatedRequest };
  }

  async receiveCash(id, mechanicId) {
    const request = await Request.findOneAndUpdate({ id, mechanicId, status:'COMPLETED', paymentStatus:'UNPAID' },
      { $set:{ receivedAt:new Date(), paymentStatus:'PAID' } }, { returnDocument:'after' });
    if (!request) throw new ConflictError('Only the assigned mechanic may confirm an unpaid completed job.');
    await this.notify(request.driverId, 'Payment received', 'Your mechanic confirmed cash for ' + request.serviceType + '.');
    return { request };
  }

  async updateStatus(requestId, actor, { status, cost, distanceCharge = 0, repairSummary = '' }) {
    if (!VALID_STATUSES.has(status)) {
      throw new ValidationError('Invalid status');
    }

    if (status === 'CANCELLED' && actor.role !== 'DRIVER') {
      throw new AuthorizationError('Only the requesting driver can cancel a request.');
    }
    if (status !== 'CANCELLED' && actor.role !== 'MECHANIC') {
      throw new AuthorizationError('Only mechanics can update this status');
    }

    const now = new Date().toISOString();
    const filter = { id: requestId };
    const changes = { status, updatedAt: now };

    if (status === 'CANCELLED') {
      filter.driverId = actor.id;
      filter.status = { $in: ['PENDING', 'ACCEPTED'] };
    } else {
      const mechanic = await User.findOne({ id: actor.id })
        .select('verificationStatus isActive isAvailable fullName');
      if (!mechanic || mechanic.isActive === false || mechanic.verificationStatus !== 'APPROVED') {
        throw new AuthorizationError('Admin approval is required before managing service requests.');
      }

      if (status === 'ACCEPTED') {
        if (mechanic.isAvailable === false) {
          throw new ConflictError('Set your availability to online before accepting requests.');
        }
        filter.status = 'PENDING';
        filter.mechanicId = null;
        filter.declinedBy = { $ne:actor.id };
        changes.mechanicId = actor.id;
        changes.mechanicName = mechanic.fullName;
      } else {
        filter.status = status === 'IN_PROGRESS' ? 'ACCEPTED' : 'IN_PROGRESS';
        filter.mechanicId = actor.id;
      }

      if (status === 'COMPLETED') {
        const numericCost = typeof cost === 'number' || typeof cost === 'string' ? Number(cost) : NaN;
        if (!Number.isFinite(numericCost) || numericCost <= 0 || numericCost > 10000000) {
          throw new ValidationError('A valid service cost is required to complete the request.');
        }
        if (!Number.isFinite(distanceCharge) || distanceCharge < 0 || distanceCharge > 1000000 ||
            typeof repairSummary !== 'string' || repairSummary.length > 1000) {
          throw new ValidationError('Invalid distance charge or repair summary.');
        }
        changes.repairCharge = Number(numericCost.toFixed(2));
        if (changes.repairCharge <= 0) throw new ValidationError('Service cost must be positive.');
        changes.distanceCharge = Number(distanceCharge.toFixed(2));
        changes.repairSummary = repairSummary.trim();
        const subtotal = Number((changes.repairCharge + changes.distanceCharge).toFixed(2));
        changes.cost = String(subtotal);
        changes.securityFee = Math.round(subtotal * 0.1);
        changes.totalAmount = Number((subtotal + changes.securityFee).toFixed(2));
        changes.paymentStatus = 'UNPAID';
        changes.completedAt = now;
      }
    }

    const request = await Request.findOneAndUpdate(
      filter,
      { $set: changes },
      { returnDocument: 'after', runValidators: true },
    );

    if (!request) {
      const existing = await Request.findOne({ id: requestId });
      if (!existing) throw new NotFoundError('Request not found');
      throw new ConflictError('The request has already changed or you cannot update it.');
    }

    if (status === 'ACCEPTED') {
      await this.notify(
        request.driverId,
        '🔧 Mechanic On The Way!',
        `A mechanic has accepted your ${request.serviceType} request.`,
        'success',
      );
    } else if (status === 'COMPLETED') {
      await this.notify(
        request.driverId,
        '✅ Service Completed',
        `Your ${request.serviceType} has been completed. Please rate the mechanic.`,
        'success',
      );
    } else if (status === 'CANCELLED' && request.mechanicId) {
      await this.notify(
        request.mechanicId,
        '❌ Request Cancelled',
        `Driver cancelled the ${request.serviceType} request.`,
        'warning',
      );
    }

    return { message: 'Status updated', request };
  }
}

module.exports = RequestService;
