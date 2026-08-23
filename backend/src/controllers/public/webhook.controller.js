// =====================================================================
// RAZORPAY WEBHOOK HANDLER
// Previously, billing state ONLY changed via the frontend-initiated
// POST /api/user/billing/verify call. If a customer paid successfully
// at Razorpay but closed the tab (or the request failed) before that
// call completed, Razorpay would show the payment as captured while
// SuRaksha's own records stayed at CREATED forever. This endpoint
// closes that gap by letting Razorpay itself push the authoritative
// outcome to us server-to-server.
//
// It is unauthenticated (no user/admin JWT — Razorpay's servers call
// it directly), so trust comes ENTIRELY from the HMAC signature check
// below, never from who's calling.
//
// ---- IDEMPOTENCY STATE MACHINE (WebhookEvent.status) ----
// An earlier version of this handler inserted a WebhookEvent row FIRST
// and only THEN processed the event. That has a real bug: if
// processing failed AFTER the insert succeeded (e.g. a transient DB
// error), the row was left behind with no record of failure. Razorpay
// retries the same webhook on any non-2xx response — but the retry
// hit the unique constraint on `dedupeKey`, was treated as "already
// handled," got a 200, and the event was NEVER actually processed.
// Money could show captured at Razorpay while SuRaksha silently never
// reconciled it — permanently.
//
// The fix is a real state machine, not just a unique constraint:
//   PROCESSING → PROCESSED   (success — future retries are true no-ops)
//   PROCESSING → FAILED      (processing threw — future retries RECLAIM and retry)
//   PROCESSING (fresh, not stale) → left alone (genuinely in flight
//     right now, e.g. a concurrent retry mid-request) — the *next*
//     retry after it will see FAILED (if the in-flight one failed) or
//     PROCESSED (if it succeeded) and do the right thing.
//   PROCESSING (stale — stuck longer than STALE_PROCESSING_MS, meaning
//     the process almost certainly crashed before it could mark
//     FAILED) → reclaimable, same as FAILED.
// Only `status === 'PROCESSED'` is treated as "nothing to do here."
//
// REFUND RECONCILIATION: the admin-initiated refund flow
// (admin/billing.controller.js) marks a payment REFUND_PENDING before
// calling the real Razorpay refund API, and only reverts to PAID on a
// CONFIRMED rejection (see utils/razorpay.js's RazorpayConfirmedError
// vs RazorpayAmbiguousError) — an ambiguous outcome (timeout/network/
// 5xx) is left at REFUND_PENDING rather than guessed at, specifically
// so a retry can never double-refund a payment that actually already
// succeeded. This webhook's refund.processed handler is what resolves
// REFUND_PENDING → REFUNDED once Razorpay's own record is available.
//
// SETUP REQUIRED (see .env.example): create a webhook in the Razorpay
// dashboard pointing at POST {BACKEND_PUBLIC_URL}/api/public/billing/webhook,
// subscribed to at least "payment.captured", "payment.failed", and
// "refund.processed", and put its signing secret in
// RAZORPAY_WEBHOOK_SECRET. Until that secret is configured,
// verifyWebhookSignature() always returns false and every webhook call
// is rejected — this fails closed, not open.
// =====================================================================
const crypto = require('crypto');
const prisma = require('../../config/db');
const { verifyWebhookSignature } = require('../../utils/razorpay');
const { buildChainedAuditEntry } = require('../../utils/auditLog');

// If a PROCESSING row hasn't moved in this long, assume the process
// that claimed it crashed (or was killed) before it could mark
// PROCESSED/FAILED, and allow another request to reclaim it. Set well
// above this endpoint's realistic processing time (a couple of DB
// writes) so a merely-slow-but-still-running request is never
// double-claimed.
const STALE_PROCESSING_MS = 2 * 60 * 1000;

/**
 * Attempts to claim `dedupeKey` for processing. Returns
 * { claimed: true } if this call now owns processing it, or
 * { claimed: false, reason } if it's already done, already in
 * progress elsewhere, or was just reclaimed by a concurrent retry.
 */
async function claimWebhookEvent(dedupeKey, eventType) {
  try {
    await prisma.webhookEvent.create({
      data: { provider: 'razorpay', eventType: eventType || null, dedupeKey, status: 'PROCESSING' },
    });
    return { claimed: true };
  } catch (err) {
    if (err.code !== 'P2002') throw err; // not a dedupeKey conflict — a real error
  }

  const existing = await prisma.webhookEvent.findUnique({ where: { dedupeKey } });
  if (!existing) {
    // Vanishingly unlikely race (row deleted between the conflict and
    // this lookup) — safe to just try claiming again.
    return claimWebhookEvent(dedupeKey, eventType);
  }

  if (existing.status === 'PROCESSED') {
    return { claimed: false, reason: 'Duplicate event — already processed.' };
  }

  const isStaleProcessing = existing.status === 'PROCESSING' && (Date.now() - new Date(existing.updatedAt).getTime()) > STALE_PROCESSING_MS;

  if (existing.status === 'FAILED' || isStaleProcessing) {
    // Reclaim atomically: only succeeds if the status is STILL what we
    // just read (guards against two retries racing to reclaim the same
    // failed/stale row at once — only one `updateMany` can match and
    // update it, since the where-clause's status check and the write
    // happen together as one statement).
    const result = await prisma.webhookEvent.updateMany({
      where: { dedupeKey, status: existing.status },
      data: { status: 'PROCESSING' },
    });
    if (result.count === 1) return { claimed: true };
    return { claimed: false, reason: 'Reclaimed by a concurrent retry — skipping.' };
  }

  // status === 'PROCESSING' and not stale: genuinely being handled by
  // another in-flight request right now.
  return { claimed: false, reason: 'Currently being processed by another request.' };
}

async function handleRazorpayWebhook(req, res, next) {
  try {
    const signature = req.headers['x-razorpay-signature'];

    // req.rawBody is populated by the express.json({ verify }) hook in
    // app.js — signature verification MUST use the exact raw bytes
    // Razorpay signed, not a re-serialized copy of the parsed JSON,
    // which can legitimately differ byte-for-byte (key ordering,
    // whitespace) and would make a valid signature fail to verify.
    if (!signature || !req.rawBody || !verifyWebhookSignature(req.rawBody, signature)) {
      return res.status(400).json({ error: 'Invalid or missing webhook signature.' });
    }

    const event = req.body || {};
    const dedupeKey = crypto.createHash('sha256').update(req.rawBody).digest('hex');

    const claim = await claimWebhookEvent(dedupeKey, event.event);
    if (!claim.claimed) {
      return res.status(200).json({ received: true, handled: false, note: claim.reason });
    }

    try {
      const paymentEntity = event.payload?.payment?.entity;
      const refundEntity = event.payload?.refund?.entity;

      if (event.event === 'payment.captured' && paymentEntity?.order_id) {
        await handlePaymentCaptured(paymentEntity);
      } else if (event.event === 'payment.failed' && paymentEntity?.order_id) {
        await handlePaymentFailed(paymentEntity);
      } else if (event.event === 'refund.processed' && refundEntity?.payment_id) {
        await handleRefundProcessed(refundEntity);
      }
      // Other event types: acknowledged (marked PROCESSED below) but
      // not acted on — the WebhookEvent row still records that we
      // received them, for later inspection if needed.

      await prisma.webhookEvent.update({ where: { dedupeKey }, data: { status: 'PROCESSED' } });
      res.status(200).json({ received: true, handled: true });
    } catch (processingErr) {
      // Mark FAILED so a Razorpay retry (triggered by the non-2xx
      // response below) can reclaim and actually retry this event,
      // instead of hitting the unique constraint and being silently
      // dropped as "already handled" — that was the original bug.
      await prisma.webhookEvent.update({ where: { dedupeKey }, data: { status: 'FAILED' } }).catch(() => {});
      throw processingErr; // → next(err) below → non-2xx → Razorpay retries
    }
  } catch (err) {
    next(err);
  }
}

async function handlePaymentCaptured(paymentEntity) {
  const payment = await prisma.payment.findUnique({ where: { razorpayOrderId: paymentEntity.order_id } });
  if (!payment || payment.status !== 'CREATED') return; // unknown order, or already past CREATED — nothing to do

  const renewalDate = new Date();
  renewalDate.setMonth(renewalDate.getMonth() + 1);

  const auditData = await buildChainedAuditEntry({
    actorType: 'SYSTEM',
    actorId: 'razorpay-webhook',
    actorName: 'Razorpay Webhook',
    action: 'PAYMENT_RECONCILED_VIA_WEBHOOK',
    targetType: 'Payment',
    targetId: payment.id,
    metadata: { companyId: payment.companyId, planType: payment.planType },
  });

  await prisma.$transaction([
    prisma.payment.update({
      where: { id: payment.id },
      data: { status: 'PAID', razorpayPaymentId: paymentEntity.id },
    }),
    prisma.subscription.upsert({
      where: { companyId: payment.companyId },
      update: { planType: payment.planType, status: 'ACTIVE', renewalDate },
      create: { companyId: payment.companyId, planType: payment.planType, status: 'ACTIVE', renewalDate },
    }),
    prisma.auditLog.create({ data: auditData }),
  ]);
}

async function handlePaymentFailed(paymentEntity) {
  const payment = await prisma.payment.findUnique({ where: { razorpayOrderId: paymentEntity.order_id } });
  if (!payment || payment.status !== 'CREATED') return;
  await prisma.payment.update({ where: { id: payment.id }, data: { status: 'FAILED' } });
}

async function handleRefundProcessed(refundEntity) {
  // Refunds are looked up by razorpayPaymentId (the refund entity
  // references the ORIGINAL payment, not our order id).
  const payment = await prisma.payment.findFirst({ where: { razorpayPaymentId: refundEntity.payment_id } });
  if (!payment) return;
  // Reconcile from either PAID (a refund initiated directly in the
  // Razorpay dashboard, outside SuRaksha) or REFUND_PENDING (the
  // admin-initiated flow — see billing.controller.js — whose direct
  // DB write may or may not have already landed; this is idempotent
  // either way, and is specifically what makes an AMBIGUOUS refund
  // outcome there eventually resolve correctly).
  if (payment.status !== 'PAID' && payment.status !== 'REFUND_PENDING') return;

  const auditData = await buildChainedAuditEntry({
    actorType: 'SYSTEM',
    actorId: 'razorpay-webhook',
    actorName: 'Razorpay Webhook',
    action: 'REFUND_RECONCILED_VIA_WEBHOOK',
    targetType: 'Payment',
    targetId: payment.id,
    metadata: { companyId: payment.companyId },
  });

  await prisma.$transaction([
    prisma.payment.update({ where: { id: payment.id }, data: { status: 'REFUNDED' } }),
    prisma.auditLog.create({ data: auditData }),
  ]);
}

module.exports = { handleRazorpayWebhook, claimWebhookEvent, STALE_PROCESSING_MS };
