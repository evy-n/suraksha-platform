// Run with: node --test src/utils/__tests__/accountLockout.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { computeLockoutMs, FAILURE_THRESHOLD } = require('../lockoutPolicy');

test('no lockout below the failure threshold', () => {
  for (let i = 0; i < FAILURE_THRESHOLD; i++) {
    assert.equal(computeLockoutMs(i), 0, `failedCount=${i} should not lock out yet`);
  }
});

test('lockout begins exactly at the threshold and grows with each further failure', () => {
  const at = computeLockoutMs(FAILURE_THRESHOLD);
  const next = computeLockoutMs(FAILURE_THRESHOLD + 1);
  const next2 = computeLockoutMs(FAILURE_THRESHOLD + 2);
  assert.ok(at > 0, 'lockout should be nonzero at the threshold');
  assert.ok(next > at, 'lockout duration must increase with further failures');
  assert.ok(next2 > next, 'lockout duration must keep increasing (progressive backoff)');
});

test('lockout duration is capped and never grows unbounded (avoids a permanent-lock DoS vector)', () => {
  const veryManyFailures = computeLockoutMs(FAILURE_THRESHOLD + 50);
  const MAX_LOCKOUT_MS = 60 * 60 * 1000;
  assert.equal(veryManyFailures, MAX_LOCKOUT_MS, 'must be capped, not grow forever');
});

test('lockout is deterministic for the same input', () => {
  assert.equal(computeLockoutMs(FAILURE_THRESHOLD + 3), computeLockoutMs(FAILURE_THRESHOLD + 3));
});
