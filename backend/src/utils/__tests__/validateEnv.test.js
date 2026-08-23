// Run with: node --test src/utils/__tests__/validateEnv.test.js
const test = require('node:test');
const assert = require('node:assert/strict');
const { validateEnv } = require('../validateEnv');

function withEnv(overrides, fn) {
  const original = { ...process.env };
  Object.assign(process.env, overrides);
  try {
    return fn();
  } finally {
    process.env = original;
  }
}

test('does not exit or throw in development even if secrets are missing', () => {
  withEnv({ NODE_ENV: 'development', USER_JWT_SECRET: '', ADMIN_JWT_SECRET: '', DATABASE_URL: '' }, () => {
    assert.doesNotThrow(() => validateEnv());
  });
});

test('does not warn-exit when production secrets are all present and distinct', () => {
  withEnv({
    NODE_ENV: 'production',
    USER_JWT_SECRET: 'a-genuinely-long-random-user-secret-value',
    ADMIN_JWT_SECRET: 'a-different-genuinely-long-random-admin-secret',
    DATABASE_URL: 'postgresql://user:pass@host:5432/db',
  }, () => {
    // process.exit would kill the test runner, so we only assert this
    // configuration does NOT reach the exit path by checking exitCalled
    // stays false via a stubbed process.exit.
    let exitCalled = false;
    const originalExit = process.exit;
    process.exit = () => { exitCalled = true; };
    try {
      validateEnv();
    } finally {
      process.exit = originalExit;
    }
    assert.equal(exitCalled, false);
  });
});

test('refuses to start (calls process.exit) in production when a secret is the known placeholder', () => {
  withEnv({
    NODE_ENV: 'production',
    USER_JWT_SECRET: 'change_this_user_secret_before_production_use_a_long_random_string',
    ADMIN_JWT_SECRET: 'a-different-genuinely-long-random-admin-secret',
    DATABASE_URL: 'postgresql://user:pass@host:5432/db',
  }, () => {
    let exitCalled = false;
    const originalExit = process.exit;
    process.exit = () => { exitCalled = true; };
    try {
      validateEnv();
    } finally {
      process.exit = originalExit;
    }
    assert.equal(exitCalled, true);
  });
});

test('refuses to start in production when user and admin secrets are identical', () => {
  withEnv({
    NODE_ENV: 'production',
    USER_JWT_SECRET: 'same-secret-value-for-both',
    ADMIN_JWT_SECRET: 'same-secret-value-for-both',
    DATABASE_URL: 'postgresql://user:pass@host:5432/db',
  }, () => {
    let exitCalled = false;
    const originalExit = process.exit;
    process.exit = () => { exitCalled = true; };
    try {
      validateEnv();
    } finally {
      process.exit = originalExit;
    }
    assert.equal(exitCalled, true);
  });
});
