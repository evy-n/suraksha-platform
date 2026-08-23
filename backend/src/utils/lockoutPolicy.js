// =====================================================================
// LOCKOUT POLICY (pure logic, no database dependency)
// Split out from accountLockout.js specifically so this calculation
// can be unit-tested in isolation without needing a live Prisma client
// (accountLockout.js requires config/db.js, which requires the
// @prisma/client package — not installed in this sandbox, so any test
// file that transitively requires it would fail to even load).
//
// PROGRESSIVE BACKOFF, NOT A PERMANENT LOCK — deliberately. A
// permanent lock-after-N-failures policy is itself a trivial DoS: an
// attacker who only knows a victim's email (no password needed) can
// permanently lock them out of their own account by submitting wrong
// passwords a few times. Instead, each lockout window roughly doubles
// (capped), giving real friction against brute force without becoming
// an attacker's tool against a legitimate user.
// =====================================================================

const MAX_LOCKOUT_MS = 60 * 60 * 1000; // never lock out longer than 1 hour at a stretch
const BASE_LOCKOUT_MS = 30 * 1000; // first lockout after threshold is just 30s
const FAILURE_THRESHOLD = 5; // no lockout at all until this many consecutive failures

function computeLockoutMs(failedCount) {
  if (failedCount < FAILURE_THRESHOLD) return 0;
  const overBy = failedCount - FAILURE_THRESHOLD;
  const ms = BASE_LOCKOUT_MS * Math.pow(2, overBy); // 30s, 60s, 120s, 240s, ... capped
  return Math.min(ms, MAX_LOCKOUT_MS);
}

module.exports = { computeLockoutMs, FAILURE_THRESHOLD, MAX_LOCKOUT_MS, BASE_LOCKOUT_MS };
