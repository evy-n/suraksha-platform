// =====================================================================
// DISTRIBUTED SCHEDULER LOCK (Phase 13)
// The existing scheduler (jobs/scheduler.js) uses plain setInterval —
// safe for exactly one running instance. Behind a load balancer with
// multiple replicas, each instance would run its OWN setInterval and
// ALL of them would fire the same scheduled job at the same time —
// duplicate scans, duplicate alert emails, duplicate reports.
//
// This is NOT a full job queue (no retries, backoff, dead-letter
// handling, or worker pool) — it only prevents duplicate CONCURRENT
// execution of a named recurring job across replicas, using the same
// atomic-insert-first pattern as the webhook dedup fix
// (claimWebhookEvent in webhook.controller.js): a unique constraint on
// SchedulerLock.jobName means only one instance's INSERT can succeed.
// A real queue (BullMQ/Redis, Temporal, a cloud scheduler) is the
// documented next step if you need retries/backoff/observability
// beyond "don't run this twice."
// =====================================================================
const os = require('os');
const crypto = require('crypto');
const prisma = require('../config/db');

// Identifies which process instance currently holds a given lock —
// useful for debugging ("who's actually running this job right now?"),
// not itself a security boundary.
const INSTANCE_ID = `${os.hostname()}:${process.pid}:${crypto.randomBytes(4).toString('hex')}`;

/**
 * Runs `fn()` only if this instance successfully claims `jobName`'s
 * lock. `leaseMs` should be roughly the job's own interval — if an
 * instance crashes mid-job (never reaching the `finally` release),
 * the lease naturally expires and another instance can reclaim it
 * after `leaseMs`, rather than the job being stuck locked forever.
 * Returns { ran: boolean } — false means another instance currently
 * holds (or recently held, within its lease) this job's lock.
 */
async function withDistributedLock(jobName, leaseMs, fn) {
  const now = new Date();
  const expiresAt = new Date(now.getTime() + leaseMs);

  let claimed = false;
  try {
    await prisma.schedulerLock.create({ data: { jobName, lockedBy: INSTANCE_ID, lockedAt: now, expiresAt } });
    claimed = true;
  } catch (err) {
    if (err.code !== 'P2002') throw err; // not a "lock already exists" conflict — a real error
    // Someone holds this lock already — reclaim ONLY if their lease has
    // expired. The where-clause's expiresAt check and the write happen
    // as one atomic statement, so two instances racing to reclaim the
    // same expired lock can't both succeed.
    const result = await prisma.schedulerLock.updateMany({
      where: { jobName, expiresAt: { lt: now } },
      data: { lockedBy: INSTANCE_ID, lockedAt: now, expiresAt },
    });
    claimed = result.count === 1;
  }

  if (!claimed) {
    return { ran: false };
  }

  try {
    await fn();
    return { ran: true };
  } finally {
    // Release only the row we actually still hold — if our lease
    // expired mid-run and another instance already reclaimed it, this
    // deleteMany matches zero rows (lockedBy no longer equals us) and
    // correctly does nothing, rather than deleting the OTHER
    // instance's now-active lock.
    await prisma.schedulerLock.deleteMany({ where: { jobName, lockedBy: INSTANCE_ID } }).catch(() => {});
  }
}

module.exports = { withDistributedLock, INSTANCE_ID };
