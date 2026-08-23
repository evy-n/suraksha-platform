// =====================================================================
// ACCOUNT LOCKOUT (Phase 16)
// The in-memory rate limiter (middleware/rateLimit.js) mitigates brute
// force but resets on every process restart/deploy and doesn't share
// state across multiple instances. This is the durable backstop: a DB
// row per (scope, identifier) tracking failed attempts and a lockout
// window. See lockoutPolicy.js for the (unit-tested, dependency-free)
// backoff calculation this module wraps with actual DB reads/writes.
// =====================================================================
const prisma = require('../config/db');
const { computeLockoutMs } = require('./lockoutPolicy');

/**
 * Call BEFORE attempting to verify a password. Returns
 * { locked: true, retryAfterSeconds } if this account is currently
 * locked out, or { locked: false } if the attempt may proceed.
 */
async function checkLockout(scope, rawIdentifier) {
  const identifier = String(rawIdentifier || '').toLowerCase().trim();
  if (!identifier) return { locked: false };

  const record = await prisma.accountLockout.findUnique({ where: { scope_identifier: { scope, identifier } } });
  if (!record || !record.lockedUntil) return { locked: false };

  const now = new Date();
  if (record.lockedUntil > now) {
    return { locked: true, retryAfterSeconds: Math.ceil((record.lockedUntil.getTime() - now.getTime()) / 1000) };
  }
  return { locked: false };
}

/**
 * Call after a FAILED password check. Increments the failure count and
 * sets a new lockedUntil if the threshold is crossed.
 */
async function recordFailedAttempt(scope, rawIdentifier) {
  const identifier = String(rawIdentifier || '').toLowerCase().trim();
  if (!identifier) return;

  const now = new Date();
  const existing = await prisma.accountLockout.findUnique({ where: { scope_identifier: { scope, identifier } } });
  const newFailedCount = (existing?.failedCount || 0) + 1;
  const lockoutMs = computeLockoutMs(newFailedCount);
  const lockedUntil = lockoutMs > 0 ? new Date(now.getTime() + lockoutMs) : null;

  await prisma.accountLockout.upsert({
    where: { scope_identifier: { scope, identifier } },
    update: { failedCount: newFailedCount, lockedUntil, lastFailedAt: now },
    create: { scope, identifier, failedCount: newFailedCount, lockedUntil, lastFailedAt: now },
  });
}

/**
 * Call after a SUCCESSFUL login — clears the failure count so a
 * legitimate user who mistyped their password a couple of times
 * doesn't stay flagged forever.
 */
async function clearLockout(scope, rawIdentifier) {
  const identifier = String(rawIdentifier || '').toLowerCase().trim();
  if (!identifier) return;
  await prisma.accountLockout.deleteMany({ where: { scope, identifier } });
}

module.exports = { checkLockout, recordFailedAttempt, clearLockout };
