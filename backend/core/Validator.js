const { ValidationError } = require('./AppError');

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Centralized validation, normalization, and sanitization utilities.
 */
class Validator {
  static isStringWithin(value, minLength, maxLength) {
    return (
      typeof value === 'string'
      && value.trim().length >= minLength
      && value.trim().length <= maxLength
    );
  }

  static isValidResourceId(value) {
    return (
      typeof value === 'string'
      && value.length >= 1
      && value.length <= 128
      && /^[A-Za-z0-9_-]+$/.test(value)
    );
  }

  static isValidEmail(value) {
    return typeof value === 'string' && value.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
  }

  static isValidPassword(value, minLength = 6) {
    return (
      typeof value === 'string'
      && value.length >= minLength
      && Buffer.byteLength(value, 'utf8') <= 72
    );
  }

  static normalizePhone(value) {
    const phone = String(value || '').trim().replace(/[\s()-]/g, '');
    if (/^\+[1-9]\d{7,14}$/.test(phone)) return phone;
    if (/^00[1-9]\d{7,14}$/.test(phone)) return `+${phone.slice(2)}`;
    if (/^03\d{9}$/.test(phone)) return `+92${phone.slice(1)}`;
    if (/^3\d{9}$/.test(phone)) return `+92${phone}`;
    if (/^92\d{10}$/.test(phone)) return `+${phone}`;
    return null;
  }

  static getPhoneLookupValues(phoneNumber) {
    const values = [phoneNumber];
    if (phoneNumber.startsWith('+92') && phoneNumber.length === 13) {
      values.push(`0${phoneNumber.slice(3)}`, phoneNumber.slice(1), phoneNumber.slice(3));
    }
    return [...new Set(values)];
  }

  static parsePagination(query = {}) {
    if (query.page === undefined && query.limit === undefined) return null;
    const page = query.page === undefined ? '1' : query.page;
    const limit = query.limit === undefined ? '50' : query.limit;
    if (
      typeof page !== 'string'
      || !/^[1-9]\d{0,5}$/.test(page)
      || typeof limit !== 'string'
      || !/^[1-9]\d{0,2}$/.test(limit)
      || Number(limit) > 100
    ) {
      throw new ValidationError('page must be a positive integer and limit must be between 1 and 100.');
    }
    const pageNumber = Number(page);
    const pageSize = Number(limit);
    return {
      page: pageNumber,
      limit: pageSize,
      skip: (pageNumber - 1) * pageSize,
    };
  }

  static isValidCoordinates(latitude, longitude) {
    return (
      typeof latitude === 'number'
      && Number.isFinite(latitude)
      && latitude >= -90
      && latitude <= 90
      && typeof longitude === 'number'
      && Number.isFinite(longitude)
      && longitude >= -180
      && longitude <= 180
    );
  }

  /**
   * Recursively removes prototype-pollution keys and MongoDB `$`-prefixed operator keys.
   * @param {unknown} value
   * @returns {unknown}
   */
  static sanitizeInput(value) {
    if (Array.isArray(value)) {
      return value.map((item) => Validator.sanitizeInput(item));
    }
    if (value && typeof value === 'object' && Object.getPrototypeOf(value) === Object.prototype) {
      const clean = {};
      for (const [key, entry] of Object.entries(value)) {
        if (DANGEROUS_KEYS.has(key) || key.startsWith('$')) continue;
        clean[key] = Validator.sanitizeInput(entry);
      }
      return clean;
    }
    return value;
  }

  /**
   * Validates uploaded binary buffer magic bytes against claimed MIME type.
   * @param {Buffer} buffer
   * @param {string} mimetype
   * @returns {boolean}
   */
  static hasValidFileSignature(buffer, mimetype) {
    if (!Buffer.isBuffer(buffer) || buffer.length < 4) return false;
    if (mimetype === 'image/jpeg') {
      return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
    }
    if (mimetype === 'image/png') {
      return buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
    }
    if (mimetype === 'image/webp') {
      return buffer.length >= 12
        && buffer.subarray(0, 4).toString('ascii') === 'RIFF'
        && buffer.subarray(8, 12).toString('ascii') === 'WEBP';
    }
    if (mimetype === 'application/pdf') {
      return buffer.subarray(0, 4).toString('ascii') === '%PDF';
    }
    return false;
  }
}

module.exports = Validator;
