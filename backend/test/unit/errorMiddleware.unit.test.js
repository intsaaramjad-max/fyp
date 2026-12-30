const assert = require('node:assert/strict');
const { test } = require('node:test');
const errorHandler = require('../../middleware/errorMiddleware');

const makeResponse = () => ({
  statusCode: 200,
  body: null,
  status(code) {
    this.statusCode = code;
    return this;
  },
  json(body) {
    this.body = body;
    return this;
  },
});

test('malformed JSON error returns 400 with a safe code', () => {
  const error = Object.assign(new SyntaxError('Unexpected token'), { status: 400 });
  const res = makeResponse();

  errorHandler(error, {}, res, () => {});

  assert.equal(res.statusCode, 400);
  assert.equal(res.body.code, 'INVALID_REQUEST');
  assert.equal(res.body.message, 'Request body is malformed.');
});

test('generic server error returns 500 without exposing internals', () => {
  const res = makeResponse();
  const error = new Error('/private/server/path: database password');

  errorHandler(error, {}, res, () => {});

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.code, 'INTERNAL_ERROR');
  assert.equal(Object.hasOwn(res.body, 'stack'), false);
  assert.doesNotMatch(JSON.stringify(res.body), /database password|private\/server/);
});

test('safe error response preserves a supported status and code', () => {
  const res = makeResponse();
  errorHandler({ status: 409, code: 'RESOURCE_CONFLICT' }, {}, res, () => {});

  assert.equal(res.statusCode, 409);
  assert.equal(res.body.code, 'RESOURCE_CONFLICT');
});

test('unsupported error statuses fail closed as 500', () => {
  const res = makeResponse();
  errorHandler({ status: 418, code: 'TEAPOT' }, {}, res, () => {});

  assert.equal(res.statusCode, 500);
  assert.equal(res.body.code, 'INTERNAL_ERROR');
});
