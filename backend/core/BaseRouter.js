const express = require('express');
const Validator = require('./Validator');
const { AppError, ValidationError, AuthorizationError } = require('./AppError');

/**
 * Base Express router wrapper enforcing consistent async error handling,
 * path ID validation, and role-based access control.
 */
class BaseRouter {
  constructor() {
    this.router = express.Router();
  }

  handle(handler) {
    return (req, res, next) => {
      Promise.resolve(handler(req, res, next)).catch((error) => {
        if (error instanceof AppError && error.isOperational) {
          return res.status(error.status).json({
            message: error.message,
            code: error.code,
          });
        }
        return next(error);
      });
    };
  }

  validateId(parameter) {
    return (req, res, next) => {
      if (!Validator.isValidResourceId(req.params[parameter])) {
        const err = new ValidationError(`Invalid ${parameter}.`, 'INVALID_RESOURCE_ID');
        return res.status(err.status).json({ message: err.message, code: err.code });
      }
      return next();
    };
  }

  requireRole(...roles) {
    const allowed = new Set(roles);
    return (req, res, next) => {
      if (!req.user || !allowed.has(req.user.role)) {
        const err = new AuthorizationError('You are not authorized for this action.');
        return res.status(err.status).json({ message: err.message, code: err.code });
      }
      return next();
    };
  }
}

module.exports = BaseRouter;
