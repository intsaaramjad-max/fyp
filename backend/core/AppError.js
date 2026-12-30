/**
 * Operational error hierarchy for RoadRescue AI backend services.
 */
class AppError extends Error {
  /**
   * @param {string} message Safe client-facing error message.
   * @param {number} status HTTP status code.
   * @param {string} code Machine-readable error code.
   */
  constructor(message, status = 500, code = 'INTERNAL_ERROR') {
    super(message);
    this.name = this.constructor.name;
    this.status = status;
    this.code = code;
    this.isOperational = true;
    Error.captureStackTrace?.(this, this.constructor);
  }
}

class ValidationError extends AppError {
  constructor(message, code = 'VALIDATION_ERROR') {
    super(message, 400, code);
  }
}

class AuthenticationError extends AppError {
  constructor(message = 'Not authorized.', code = 'AUTH_ERROR') {
    super(message, 401, code);
  }
}

class AuthorizationError extends AppError {
  constructor(message = 'Forbidden.', code = 'FORBIDDEN') {
    super(message, 403, code);
  }
}

class NotFoundError extends AppError {
  constructor(message = 'Resource not found.', code = 'NOT_FOUND') {
    super(message, 404, code);
  }
}

class ConflictError extends AppError {
  constructor(message = 'Resource conflict.', code = 'CONFLICT') {
    super(message, 409, code);
  }
}

class TooManyRequestsError extends AppError {
  constructor(message = 'Too many requests. Please try again later.', code = 'RATE_LIMITED') {
    super(message, 429, code);
  }
}

class NotImplementedError extends AppError {
  constructor(message = 'Feature unavailable.', code = 'NOT_IMPLEMENTED') {
    super(message, 501, code);
  }
}

class ServiceUnavailableError extends AppError {
  constructor(message = 'Service temporarily unavailable.', code = 'SERVICE_UNAVAILABLE') {
    super(message, 503, code);
  }
}

module.exports = {
  AppError,
  ValidationError,
  AuthenticationError,
  AuthorizationError,
  NotFoundError,
  ConflictError,
  TooManyRequestsError,
  NotImplementedError,
  ServiceUnavailableError,
};
