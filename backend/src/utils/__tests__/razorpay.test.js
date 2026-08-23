// Run with: node --test src/utils/__tests__/razorpay.test.js
// utils/razorpay.js only depends on Node built-ins (https, crypto), so
// unlike jwt.js/supabaseAuth.js (which need the jsonwebtoken package),
// this one can be genuinely exercised end-to-end in this sandbox.
const test = require('node:test');
const assert = require('node:assert/strict');
const crypto = require('node:crypto');

test('verifySignature accepts a correctly-computed HMAC and rejects a forged one', () => {
  process.env.RAZORPAY_KEY_SECRET = 'test_key_secret_value';
  delete require.cache[require.resolve('../razorpay')];
  const { verifySignature } = require('../razorpay');

  const orderId = 'order_ABC123';
  const paymentId = 'pay_XYZ789';
  const validSignature = crypto
    .createHmac('sha256', 'test_key_secret_value')
    .update(`${orderId}|${paymentId}`)
    .digest('hex');

  assert.equal(verifySignature(orderId, paymentId, validSignature), true);
  assert.equal(verifySignature(orderId, paymentId, 'a'.repeat(64)), false);
  assert.equal(verifySignature(orderId, paymentId, 'not-even-hex'), false);
  // Tampering with the order id after the signature was computed must
  // also be caught — the signature is over BOTH fields.
  assert.equal(verifySignature('order_DIFFERENT', paymentId, validSignature), false);
});

test('verifySignature fails closed when RAZORPAY_KEY_SECRET is not configured', () => {
  delete process.env.RAZORPAY_KEY_SECRET;
  delete require.cache[require.resolve('../razorpay')];
  const { verifySignature } = require('../razorpay');
  assert.equal(verifySignature('order_1', 'pay_1', 'anything'), false);
});

test('verifyWebhookSignature accepts a correctly-computed HMAC over the raw body and rejects tampering', () => {
  process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret';
  delete require.cache[require.resolve('../razorpay')];
  const { verifyWebhookSignature } = require('../razorpay');

  const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1', order_id: 'order_1' } } } }));
  const validSignature = crypto.createHmac('sha256', 'test_webhook_secret').update(rawBody).digest('hex');

  assert.equal(verifyWebhookSignature(rawBody, validSignature), true);

  // Same body, wrong secret used to sign (simulates an attacker who
  // doesn't know RAZORPAY_WEBHOOK_SECRET trying to forge an event).
  const forgedSignature = crypto.createHmac('sha256', 'attacker-guessed-secret').update(rawBody).digest('hex');
  assert.equal(verifyWebhookSignature(rawBody, forgedSignature), false);

  // Body tampered with after signing (e.g. attacker changes the plan
  // or amount in transit) — signature no longer matches.
  const tamperedBody = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { id: 'pay_1', order_id: 'order_EVIL' } } } }));
  assert.equal(verifyWebhookSignature(tamperedBody, validSignature), false);
});

test('verifyWebhookSignature fails closed when RAZORPAY_WEBHOOK_SECRET is not configured', () => {
  delete process.env.RAZORPAY_WEBHOOK_SECRET;
  delete require.cache[require.resolve('../razorpay')];
  const { verifyWebhookSignature } = require('../razorpay');

  const rawBody = Buffer.from(JSON.stringify({ event: 'payment.captured' }));
  const someSignature = crypto.createHmac('sha256', 'whatever').update(rawBody).digest('hex');
  assert.equal(verifyWebhookSignature(rawBody, someSignature), false);
});

test('verifyWebhookSignature rejects missing signature or missing raw body', () => {
  process.env.RAZORPAY_WEBHOOK_SECRET = 'test_webhook_secret';
  delete require.cache[require.resolve('../razorpay')];
  const { verifyWebhookSignature } = require('../razorpay');

  const rawBody = Buffer.from('{}');
  assert.equal(verifyWebhookSignature(rawBody, undefined), false);
  assert.equal(verifyWebhookSignature(null, 'abcd'), false);
});
