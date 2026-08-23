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
// 
// ATOMIC REFUND CLAIM:
// This implements a true atomic transition from PAID -> REFUND_PENDING.
// Two concurrent requests cannot both succeed in calling Razorpay.
// Only the request that successfully changes the status may call Razorpay.
// If the UPDATE affects 0 rows, another request already claimed it.
async function issueRefund(req, res, next) {
  try {
    const payment = await prisma.payment.findUnique({ where: { id: req.params.paymentId } });
    if (!payment) {
      return res.status(404).json({ error: 'Payment not found.' });
    }
    if (payment.status !== 'PAID') {
      // Idempotent response for already-refunded/pending payments
      if (payment.status === 'REFUND_PENDING') {
        return res.status(200).json({ message: 'Refund is already being processed.', payment });
      }
      if (payment.status === 'REFUNDED') {
        return res.status(200).json({ message: 'Payment was already refunded.', payment });
      }
      return res.status(400).json({ error: 'Only PAID payments can be refunded. Current status: ' + payment.status });
    }
    if (!payment.razorpayPaymentId) {
      return res.status(400).json({ error: 'No Razorpay payment ID on record — cannot refund.' });
    }

    // ATOMIC CLAIM: Only one concurrent request can successfully execute this update.
    // Prisma's updateMany returns { count } telling us how many rows matched AND were updated.
    // If count === 0, another request already changed PAID -> something else.
    const claimResult = await prisma.payment.updateMany({
      where: {
        id: payment.id,
        status: 'PAID', // This is the critical guard — only PAID rows can be claimed
      },
      data: { status: 'REFUND_PENDING' },
    });

    if (claimResult.count === 0) {
      // Another request already claimed this payment (PAID -> REFUND_PENDING/REFUNDED)
      // Re-read to determine the appropriate idempotent response
      const currentPayment = await prisma.payment.findUnique({ where: { id: payment.id } });
      if (currentPayment.status === 'REFUND_PENDING') {
        return res.status(200).json({ message: 'Refund is already being processed.', payment: currentPayment });
      }
      if (currentPayment.status === 'REFUNDED') {
        return res.status(200).json({ message: 'Payment was already refunded.', payment: currentPayment });
      }
      return res.status(400).json({ error: 'Payment status changed before refund could be initiated. Current status: ' + currentPayment.status });
    }

    // THIS REQUEST WON THE RACE — we are the only ones who can call Razorpay
    let refundResult;
    try {
      // Real Razorpay refund API call
      refundResult = await refundPayment(payment.razorpayPaymentId, payment.amount);
    } catch (refundErr) {
      if (refundErr.confirmed) {
        // Razorpay explicitly rejected the request — confirmed outcome: refund did NOT happen.
        // Safe to revert to PAID so admin can retry after fixing the underlying issue.
        await prisma.payment.update({ where: { id: payment.id }, data: { status: 'PAID' } }).catch(() => {});
        return next(refundErr);
      }

      // AMBIGUOUS outcome (timeout / network error / Razorpay 5xx) —
      // we do NOT know whether the refund actually went through.
      // Leave at REFUND_PENDING — do NOT revert to PAID.
      // The webhook will resolve this when Razorpay sends refund.processed.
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
    // and finish the reconciliation.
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
