const Validator = require('../core/Validator');

/**
 * Sliding-window in-memory rate limiter for API and auth endpoints.
 */
class RateLimiter {
  /**
   * @param {{ windowMs?: number, maxRequests?: number, keyPrefix?: string }} options
   */
  constructor({ windowMs = 15 * 60 * 1000, maxRequests = 300, keyPrefix = 'api' } = {}) {
    this.windowMs = windowMs;
    this.maxRequests = maxRequests;
    this.keyPrefix = keyPrefix;
    this.buckets = new Map();
  }

  consume(identifier) {
    const now = Date.now();
    const key = `${this.keyPrefix}:${identifier || 'unknown'}`;
    const cutoff = now - this.windowMs;
    const recent = (this.buckets.get(key) || []).filter((ts) => ts > cutoff);

    if (recent.length >= this.maxRequests) {
      const oldest = recent[0];
      const retryAfterSeconds = Math.max(1, Math.ceil((oldest + this.windowMs - now) / 1000));
      this.buckets.set(key, recent);
      return { allowed: false, retryAfterSeconds, remaining: 0 };
    }

    recent.push(now);
    this.buckets.set(key, recent);

    if (this.buckets.size > 10000) {
      for (const [bucketKey, timestamps] of this.buckets.entries()) {
        if (timestamps.every((ts) => ts <= cutoff)) {
          this.buckets.delete(bucketKey);
        }
      }
    }

    return { allowed: true, retryAfterSeconds: 0, remaining: this.maxRequests - recent.length };
  }

  middleware() {
    return (req, res, next) => {
      const clientIp = req.ip || req.socket?.remoteAddress || 'unknown';
      const result = this.consume(clientIp);
      res.set('X-RateLimit-Limit', String(this.maxRequests));
      res.set('X-RateLimit-Remaining', String(result.remaining));
      if (!result.allowed) {
        res.set('Retry-After', String(result.retryAfterSeconds));
        return res.status(429).json({
          message: 'Too many requests. Please slow down and try again later.',
          code: 'RATE_LIMITED',
        });
      }
      return next();
    };
  }
}

/**
 * Centralized OOP security middleware providing OWASP headers,
 * NoSQL/prototype-pollution sanitization, and tiered rate limiting.
 */
class SecurityMiddleware {
  static securityHeaders() {
    return (req, res, next) => {
      res.set({
        'X-Content-Type-Options': 'nosniff',
        'X-Frame-Options': 'DENY',
        'X-XSS-Protection': '0',
        'Referrer-Policy': 'no-referrer',
        'Permissions-Policy': 'camera=(self), microphone=(self), geolocation=(self)',
        'Cross-Origin-Opener-Policy': 'same-origin',
        'Cross-Origin-Resource-Policy': 'cross-origin',
        'Content-Security-Policy': "default-src 'none'; frame-ancestors 'none'",
      });
      if (req.secure || req.get('x-forwarded-proto') === 'https') {
        res.set('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
      }
      return next();
    };
  }

  static sanitizeRequest() {
    return (req, _res, next) => {
      if (req.body && typeof req.body === 'object') {
        req.body = Validator.sanitizeInput(req.body);
      }
      if (req.query && typeof req.query === 'object') {
        const sanitizedQuery = Validator.sanitizeInput(req.query);
        Object.keys(req.query).forEach((key) => delete req.query[key]);
        Object.assign(req.query, sanitizedQuery);
      }
      if (req.params && typeof req.params === 'object') {
        req.params = Validator.sanitizeInput(req.params);
      }
      return next();
    };
  }

  static createAuthLimiter() {
    return new RateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 30, keyPrefix: 'auth' }).middleware();
  }

  static createApiLimiter() {
    return new RateLimiter({ windowMs: 15 * 60 * 1000, maxRequests: 400, keyPrefix: 'api' }).middleware();
  }
}

module.exports = {
  RateLimiter,
  SecurityMiddleware,
};
