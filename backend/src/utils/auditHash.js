// =====================================================================
// AUDIT HASH CHAIN (pure logic — only Node's built-in crypto)
// Split out from auditLog.js so this can be unit-tested without a live
// Prisma client (same reasoning as lockoutPolicy.js).
//
// See the schema.prisma comment on AuditLog.hash/previousHash for the
// honest scope of what this chain does and doesn't guarantee — in
// short: detects accidental corruption and casual tampering, does NOT
// defend against a fully-trusted DB administrator who can rewrite the
// whole chain consistently.
//
// KNOWN LIMITATION — concurrent writes: computing a row's hash
// requires reading the previous row's hash first. Two audit writes
// happening concurrently (e.g. two refunds processed at the same
// moment) can both read the same "latest" row before either commits,
// producing two entries that both claim the same previousHash — a
// fork, not a clean line. verifyChain() below detects this (reports
// it as a fork/break) rather than silently treating it as valid; this
// is intentionally an early-warning/audit tool, not a guarantee the
// chain is always perfectly linear.
// =====================================================================
const crypto = require('crypto');

function computeAuditHash({ previousHash, actorType, actorId, action, targetType, targetId, metadata, createdAt }) {
  const payload = [previousHash || '', actorType, actorId, action, targetType || '', targetId || '', metadata || '', createdAt].join('|');
  return crypto.createHash('sha256').update(payload).digest('hex');
}

/**
 * Walks a list of audit log rows (already sorted oldest-first) and
 * verifies each row's hash matches what computeAuditHash() would
 * produce from its own fields + the previous row's hash. Returns
 * { valid: true } or { valid: false, brokenAtIndex, reason }.
 */
function verifyChain(rows) {
  let expectedPrevious = null;
  for (let i = 0; i < rows.length; i++) {
    const row = rows[i];
    if (row.previousHash !== expectedPrevious) {
      return { valid: false, brokenAtIndex: i, reason: 'previousHash does not match the prior row\u2019s hash (possible fork, reorder, or deletion).' };
    }
    const recomputed = computeAuditHash({
      previousHash: row.previousHash,
      actorType: row.actorType,
      actorId: row.actorId,
      action: row.action,
      targetType: row.targetType,
      targetId: row.targetId,
      metadata: row.metadata,
      createdAt: row.createdAt instanceof Date ? row.createdAt.toISOString() : row.createdAt,
    });
    if (recomputed !== row.hash) {
      return { valid: false, brokenAtIndex: i, reason: 'stored hash does not match recomputed hash (row content was likely altered after being written).' };
    }
    expectedPrevious = row.hash;
  }
  return { valid: true };
}

module.exports = { computeAuditHash, verifyChain };
