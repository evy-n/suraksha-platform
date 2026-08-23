// =====================================================================
// AUDIT LOG UTILITY
// Ek simple helper function — jahan bhi koi security-sensitive action
// ho (admin login, refund, plan change, staff removal, breach status
// change), controllers isko call karke ek record chhod dete hain.
//
// Fire-and-forget rakha hai (await nahi karte calling code mein zaroori
// nahi) taaki audit logging kabhi bhi main request ko slow/fail na kare
// — with one exception: a handful of high-value actions (refunds, plan
// changes, webhook payment reconciliation) build their audit entry via
// buildChainedAuditEntry() below and write it INSIDE the same
// prisma.$transaction as the business-state change itself, specifically
// so the audit record can't silently be lost if the write fails. See
// controllers/admin/billing.controller.js and
// controllers/public/webhook.controller.js for those call sites.
// =====================================================================
const prisma = require('../config/db');
const { computeAuditHash } = require('./auditHash');

/**
 * Builds a fully-formed AuditLog `data` object — including the hash
 * chain fields — WITHOUT writing it. Callers that need the write to be
 * part of a larger prisma.$transaction (so it can't be silently lost)
 * should use this directly; logAudit() below is the simpler
 * fire-and-forget wrapper for everywhere else.
 */
async function buildChainedAuditEntry({ actorType, actorId, actorName, action, targetType, targetId, metadata }) {
  const latest = await prisma.auditLog.findFirst({ orderBy: { createdAt: 'desc' } });
  const createdAt = new Date();
  const metadataStr = metadata ? JSON.stringify(metadata) : null;
  const previousHash = latest?.hash || null;
  const hash = computeAuditHash({
    previousHash,
    actorType,
    actorId,
    action,
    targetType: targetType || null,
    targetId: targetId || null,
    metadata: metadataStr,
    createdAt: createdAt.toISOString(),
  });

  return {
    actorType,
    actorId,
    actorName,
    action,
    targetType: targetType || null,
    targetId: targetId || null,
    metadata: metadataStr,
    createdAt,
    previousHash,
    hash,
  };
}

async function logAudit(fields) {
  try {
    const data = await buildChainedAuditEntry(fields);
    await prisma.auditLog.create({ data });
  } catch (err) {
    // Audit logging kabhi bhi main feature ko todna nahi chahiye — sirf console mein warn karo
    console.error('[AuditLog] Failed to write audit log:', err.message);
  }
}

module.exports = { logAudit, buildChainedAuditEntry };
