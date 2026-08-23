// =====================================================================
// ADMIN BILLING CONTROLLER
// "Billing/Refund Management" screen — admin yahan se saari companies
// ke payments dekh sakta hai, real Razorpay refund issue kar sakta hai,
// aur manually kisi company ka plan change kar sakta hai (jaise agar
// phone pe deal hui ho, ya support case ke liye).
// =====================================================================
const prisma = require('../../config/db');
const { refundPayment } = require('../../utils/razorpay');
const { buildChainedAuditEntry } = require('../../utils/auditLog');

// GET /api/admin/billing/payments — saari companies ke payments (recent-first)
async function listAllPayments(req, res, next) {
  try {
    const payments = await prisma.payment.findMany({
      include: { company: { select: { id: true, name: true } } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    res.json({ payments });
  } catch (err) {
    next(err);
  }
}

// POST /api/admin/billing/:paymentId/refund
async function issueRefund(req, res, next) {
  try {
    const payment = await prisma.payment.findUnique({ where: { id: req.params.paymentId } });
    if (!payment) {
      return res.status(404).json({ error: 'Payment not found.' });
    }
    if (payment.status !== 'PAID') {
      // Also blocks double-refunding an already-REFUND_PENDING/REFUNDED
      // payment — this check is the idempotency guard for THIS route
      // (a separate, real admin clicking refund twice). It does not by
      // itself make the Razorpay call + local write atomic — see the
      // REFUND_PENDING step below and webhook.controller.js for why.
      return res.status(400).json({ error: 'Only PAID payments can be refunded.' });
    }
    if (!payment.razorpayPaymentId) {
      return res.status(400).json({ error: 'No Razorpay payment ID on record — cannot refund.' });
    }

    // Mark REFUND_PENDING *before* calling Razorpay. This is an honest
    // acknowledgment that a local DB transaction cannot make "Razorpay
    // confirms the refund" and "our DB records it" one atomic
    // operation — those are two different systems. What this DOES
    // guarantee: if the process crashes or the request fails ANYWHERE
    // after this point, the payment is left in a visibly
    // "not-yet-settled" state rather than silently still showing PAID,
    // and prevents a second concurrent refund attempt on it. The
    // Razorpay refund.processed webhook (webhook.controller.js) is the
    // actual reconciling source of truth that moves this to REFUNDED —
    // idempotently, and correctly even if the write below fails.
    await prisma.payment.update({ where: { id: payment.id }, data: { status: 'REFUND_PENDING' } });

    let refundResult;
    try {
      // Real Razorpay refund API call — bina real keys/payment ke yeh
      // fail hoga (expected, jaisa create-order aur verify ke saath bhi hai)
      refundResult = await refundPayment(payment.razorpayPaymentId, payment.amount);
    } catch (refundErr) {
      if (refundErr.confirmed) {
        // Razorpay explicitly rejected the request (or we never even
        // sent it — e.g. missing API keys) — this IS a confirmed
        // outcome: the refund definitely did not happen, so it's safe
        // to revert the local status.
        await prisma.payment.update({ where: { id: payment.id }, data: { status: 'PAID' } }).catch(() => {});
        return next(refundErr);
      }

      // AMBIGUOUS outcome (timeout / network error / Razorpay 5xx) —
      // we do NOT know whether the refund actually went through before
      // the connection dropped. Assuming failure here (an earlier
      // version of this code did exactly that) is unsafe: if the
      // refund actually succeeded and we revert to PAID, an admin
      // retrying "the failed refund" would double-refund the customer.
      // So: leave it at REFUND_PENDING and tell the admin plainly that
      // the outcome is unconfirmed. The Razorpay refund.processed
      // webhook (webhook.controller.js) will resolve this to REFUNDED
      // automatically if the refund did go through; if it never
      // arrives, that itself signals the refund genuinely didn't happen
      // and this can be safely retried later.
      const ambiguousErr = new Error(
        `Could not confirm the refund outcome with Razorpay (${refundErr.message}). ` +
        `This payment is now REFUND_PENDING, not reverted to PAID, because we cannot rule out that the refund ` +
        `actually succeeded. It will auto-resolve to REFUNDED via webhook if it did. Do not retry immediately — ` +
        `check this payment's status again in a few minutes first.`
      );
      ambiguousErr.statusCode = 502;
      return next(ambiguousErr);
    }

    // Best-effort immediate reconciliation: if this succeeds, the
    // admin sees REFUNDED right away instead of waiting for the
    // webhook. If it fails (DB hiccup right after a successful
    // Razorpay call), the payment stays at REFUND_PENDING — money HAS
    // moved at Razorpay, but that is not silently lost or
    // misrepresented locally: the pending webhook will still arrive
    // and finish the reconciliation (see handleRefundProcessed).
    //
    // The audit entry's hash-chain fields are computed BEFORE the
    // transaction (buildChainedAuditEntry reads the latest existing
    // row) — see auditHash.js's documented limitation on concurrent
    // writes; this keeps the write itself inside the transaction
    // (so it can't be silently lost) while being upfront that the
    // chain-linkage read has a small race window under concurrent
    // audit writes.
    const refundAuditData = await buildChainedAuditEntry({
      actorType: 'ADMIN',
      actorId: req.admin.adminId,
      actorName: 'Admin',
      action: 'REFUND_ISSUED',
      targetType: 'Payment',
      targetId: payment.id,
      metadata: { amount: payment.amount, companyId: payment.companyId },
    });
    const [updated] = await prisma.$transaction([
      prisma.payment.update({ where: { id: payment.id }, data: { status: 'REFUNDED' } }),
      prisma.auditLog.create({ data: refundAuditData }),
    ]);

    res.json({ message: 'Refund issued successfully.', payment: updated });
  } catch (err) {
    next(err);
  }
}

// POST /api/admin/billing/:companyId/change-plan — Body: { planType }
async function changePlan(req, res, next) {
  try {
    const { planType } = req.body;
    if (!['STARTER', 'GROWTH', 'FULL_MSSP'].includes(planType)) {
      return res.status(400).json({ error: 'Invalid planType.' });
    }

    const company = await prisma.company.findUnique({ where: { id: req.params.companyId } });
    if (!company) {
      return res.status(404).json({ error: 'Company not found.' });
    }

    // Same reasoning as the refund above: the plan change and its audit
    // record are one logical action, not two independent writes — if
    // the audit write failed silently (previously fire-and-forget),
    // an admin could change a paying customer's plan with no
    // accountability trail at all.
    const planAuditData = await buildChainedAuditEntry({
      actorType: 'ADMIN',
      actorId: req.admin.adminId,
      actorName: 'Admin',
      action: 'PLAN_CHANGED',
      targetType: 'Company',
      targetId: req.params.companyId,
      metadata: { newPlan: planType },
    });
    const [subscription] = await prisma.$transaction([
      prisma.subscription.upsert({
        where: { companyId: req.params.companyId },
        update: { planType, status: 'ACTIVE' },
        create: { companyId: req.params.companyId, planType, status: 'ACTIVE' },
      }),
      prisma.auditLog.create({ data: planAuditData }),
    ]);

    res.json({ message: `Plan changed to ${planType}.`, subscription });
  } catch (err) {
    next(err);
  }
}

module.exports = { listAllPayments, issueRefund, changePlan };
