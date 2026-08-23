// Run with: node --test src/utils/__tests__/razorpayErrors.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { RazorpayConfirmedError, RazorpayAmbiguousError } = require('../razorpay');

test('RazorpayConfirmedError marks confirmed = true (safe to assume the operation did not happen)', () => {
  const err = new RazorpayConfirmedError('Razorpay rejected the request.');
  assert.equal(err.confirmed, true);
  assert.equal(err.name, 'RazorpayConfirmedError');
  assert.ok(err instanceof Error);
});

test('RazorpayAmbiguousError marks confirmed = false (outcome unknown, must not assume failure)', () => {
  const err = new RazorpayAmbiguousError('Razorpay request timed out.');
  assert.equal(err.confirmed, false);
  assert.equal(err.name, 'RazorpayAmbiguousError');
  assert.ok(err instanceof Error);
});

test('the two error types are distinguishable purely by the .confirmed flag (what controllers branch on)', () => {
  const confirmed = new RazorpayConfirmedError('x');
  const ambiguous = new RazorpayAmbiguousError('x');
  assert.notEqual(confirmed.confirmed, ambiguous.confirmed);
});
