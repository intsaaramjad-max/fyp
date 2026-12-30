const { AppError } = require('../core/AppError');

const ALLOWED_STATUSES = new Set([400, 401, 403, 404, 409, 413, 422, 429, 501, 503]);

/**
 * Centralized Express error handler sanitizing unexpected internals
 * while preserving safe operational error messages.
 */
class ErrorHandler {
  static handle(err, _req, res, _next) {
    if (err?.name === 'MulterError') {
      const tooLarge = err.code === 'LIMIT_FILE_SIZE';
      return res.status(tooLarge ? 413 : 400).json({
        message: tooLarge ? 'Uploaded file is too large.' : 'Invalid upload fields.',
        code: err.code,
      });
    }
    if (err instanceof AppError && err.isOperational && ALLOWED_STATUSES.has(err.status)) {
      return res.status(err.status).json({
        message: err.message,
        code: err.code,
      });
    }

    const status = Number.isInteger(err?.status) && ALLOWED_STATUSES.has(err.status)
      ? err.status
      : 500;
    const code = status === 500
      ? 'INTERNAL_ERROR'
      : status === 413
        ? 'REQUEST_TOO_LARGE'
        : status === 400
          ? 'INVALID_REQUEST'
          : (typeof err?.code === 'string' ? err.code : `HTTP_${status}`);

    console.error('Unhandled API error:', err?.name || 'UnknownError', err?.code || code);
    return res.status(status).json({
      message: status === 413
        ? 'Request body is too large.'
        : status === 400
          ? 'Request body is malformed.'
          : 'Internal server error.',
      code,
    });
  }
}

module.exports = ErrorHandler.handle;
module.exports.ErrorHandler = ErrorHandler;
