const Safepay = require('@sfpy/node-core');
const Request = require('../models/Request');
const { ConflictError, NotFoundError, ServiceUnavailableError } = require('../core/AppError');

const host = 'https://sandbox.api.getsafepay.com';
const unavailable = () => new ServiceUnavailableError('Safepay sandbox is unavailable. Try again later.');

function available() {
  const { SAFEPAY_SANDBOX_SECRET_KEY, SAFEPAY_SANDBOX_MERCHANT_KEY, SAFEPAY_RETURN_URL } = process.env;
  if (process.env.NODE_ENV === 'production' || !SAFEPAY_SANDBOX_SECRET_KEY || !SAFEPAY_SANDBOX_MERCHANT_KEY) return false;
  try {
    const url = new URL(SAFEPAY_RETURN_URL);
    return !url.username && !url.password && (url.protocol === 'https:' ||
      (url.protocol === 'http:' && ['localhost', '127.0.0.1'].includes(url.hostname)));
  } catch { return false; }
}

function client() {
  return new Safepay(process.env.SAFEPAY_SANDBOX_SECRET_KEY, { authType: 'secret', host, timeout: 10000 });
}

async function load(driverId, id) {
  if (!available()) throw unavailable();
  const filter = { driverId, id, status: 'COMPLETED', paymentStatus: 'UNPAID' };
  const job = await Request.findOne(filter).select('+sandboxTracker');
  if (!job) throw new NotFoundError('No eligible unpaid job found.');
  const amount = Math.round(job.totalAmount * 100);
  if (!Number.isSafeInteger(amount) || amount < 1) throw new ConflictError('Invalid bill.');
  return { job, amount, filter: { ...filter, totalAmount: job.totalAmount,
    sandboxTracker: job.sandboxTracker ?? null, sandboxVerified: { $ne: true } } };
}

async function checkout(driverId, id) {
  const { job, amount, filter } = await load(driverId, id);
  if (job.sandboxVerified) throw new ConflictError('Sandbox test already completed.');
  const back = new URL('/service/details', process.env.SAFEPAY_RETURN_URL);
  back.searchParams.set('id', id);
  let tracker, url;
  try {
    const sdk = client();
    const result = await sdk.payments.session.setup({
      merchant_api_key: process.env.SAFEPAY_SANDBOX_MERCHANT_KEY,
      mode: 'payment', intent: 'CYBERSOURCE', currency: 'PKR', amount, order_id: id,
    });
    tracker = result.data.tracker.token;
    const { data: tbt } = await sdk.client.passport.create();
    if (typeof tracker !== 'string' || !tracker || typeof tbt !== 'string' || !tbt) throw unavailable();
    url = sdk.checkout.createCheckoutUrl({ env: 'sandbox', source: 'hosted', tracker, tbt,
      order_id: id, redirect_url: back.href, cancel_url: back.href });
  } catch { throw unavailable(); }
  const saved = await Request.updateOne(filter, { $set: { sandboxTracker: tracker } });
  if (!saved.matchedCount) throw new ConflictError('Job changed. Refresh and try again.');
  return { url };
}

async function verify(driverId, id) {
  const { job, amount, filter } = await load(driverId, id);
  if (job.sandboxVerified) return { verified: true };
  if (!job.sandboxTracker) throw new ConflictError('Start a sandbox checkout first.');
  let data;
  try {
    ({ data } = await client().reporter.payments.fetch(job.sandboxTracker));
  } catch { throw unavailable(); }
  const tracker = data?.tracker || data;
  const quote = tracker?.purchase_totals?.quote_amount;
  if (tracker?.token !== job.sandboxTracker || quote?.currency !== 'PKR' ||
      Number(quote.amount) !== amount || (tracker.environment && tracker.environment !== 'sandbox')) {
    throw new ConflictError('Sandbox payment does not match this bill.');
  }
  if (tracker.state !== 'TRACKER_ENDED') return { verified: false };
  // A sandbox result must never settle a cash bill or affect real earnings.
  const saved = await Request.updateOne(filter, { $set: { sandboxVerified: true } });
  if (!saved.matchedCount) throw new ConflictError('Job changed. Refresh and try again.');
  return { verified: true };
}

module.exports = { checkout, verify, available };
