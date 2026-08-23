// =====================================================================
// BILLING CONTROLLER
// "Billing & Subscription" screen ka backend. Flow:
//   1. Frontend "Upgrade" click karta hai → createOrder call hota hai
//   2. Backend Razorpay se real order banata hai, ek Payment row
//      (status: CREATED) save karta hai, order details frontend ko deta hai
//   3. Frontend Razorpay Checkout widget kholta hai (razorpay_order_id se)
//   4. User payment karta hai → Razorpay teen values deta hai
//      (order_id, payment_id, signature)
//   5. Frontend verifyPayment call karta hai un teen values ke saath
//   6. Backend signature verify karta hai → agar valid hai, Payment ko
//      PAID mark karta hai AUR Subscription ko upgrade karta hai
// =====================================================================
const prisma = require('../../config/db');
const { createOrder, verifySignature } = require('../../utils/razorpay');

// Plan prices in PAISE (Razorpay convention). Yeh humari pehle ki
// business-model discussion se hi liye gaye hain (₹999 / ₹30,000 / ₹1.5L)
const PLAN_PRICES = {
  STARTER: 99900,      // ₹999
  GROWTH: 3000000,     // ₹30,000
  FULL_MSSP: 15000000, // ₹1,50,000
};

// POST /api/user/billing/create-order — Body: { planType } — SIRF OWNER kar sakta hai
// Consistent with team invite/remove (team.controller.js): any action
// that commits the company to spend real money is OWNER-only, not
// available to every STAFF member. This was previously ungated — any
// authenticated staff account could initiate a paid plan upgrade order
// on the company's behalf.
async function createBillingOrder(req, res, next) {
  try {
    if (req.user.role !== 'OWNER') {
      return res.status(403).json({ error: 'Only the account owner can change the subscription plan.' });
    }

    const { planType } = req.body;
    if (!PLAN_PRICES[planType]) {
      return res.status(400).json({ error: `Invalid planType. Must be one of: ${Object.keys(PLAN_PRICES).join(', ')}` });
    }

    const amount = PLAN_PRICES[planType];
    const receipt = `suraksha_${req.user.companyId}_${Date.now()}`;

    const order = await createOrder(amount, receipt);

    await prisma.payment.create({
      data: {
        companyId: req.user.companyId,
        planType,
        amount,
        razorpayOrderId: order.id,
        status: 'CREATED',
      },
    });

    res.status(201).json({
      orderId: order.id,
      amount: order.amount,
      currency: order.currency,
      keyId: process.env.RAZORPAY_KEY_ID, // yeh PUBLIC key hai, frontend ko dena safe hai (secret nahi)
    });
  } catch (err) {
    next(err);
  }
}

// POST /api/user/billing/verify
// Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature }
async function verifyPayment(req, res, next) {
  try {
    const { razorpay_order_id, razorpay_payment_id, razorpay_signature } = req.body;

    if (!razorpay_order_id || !razorpay_payment_id || !razorpay_signature) {
      return res.status(400).json({ error: 'Missing Razorpay verification fields.' });
    }

    const isValid = verifySignature(razorpay_order_id, razorpay_payment_id, razorpay_signature);
    if (!isValid) {
      return res.status(400).json({ error: 'Payment signature verification failed. This payment cannot be trusted.' });
    }

    const payment = await prisma.payment.findUnique({ where: { razorpayOrderId: razorpay_order_id } });
    if (!payment || payment.companyId !== req.user.companyId) {
      return res.status(404).json({ error: 'Payment record not found.' });
    }

    // IDEMPOTENCY: this endpoint can legitimately be called more than
    // once for the same order (e.g. the frontend retries after a
    // network blip, or the user double-submits). If we've already
    // recorded this exact order as PAID, treat a repeat call as a
    // no-op success instead of re-running the subscription upsert —
    // this also means a stale/replayed verify call can never move an
    // already-PAID order backward or apply it a second time.
    if (payment.status === 'PAID') {
      return res.json({ message: 'Payment already verified.', planType: payment.planType });
    }
    if (payment.status !== 'CREATED') {
      // e.g. REFUNDED or FAILED — verifying a payment that's already
      // moved past CREATED in some other direction is not a valid
      // transition and should not silently re-activate a plan.
      return res.status(409).json({ error: `Payment is in status "${payment.status}" and cannot be verified.` });
    }

    const renewalDate = new Date();
    renewalDate.setMonth(renewalDate.getMonth() + 1);

    // Payment status update + subscription upgrade are one logical
    // event — wrap them in a transaction so a crash between the two
    // can never leave a payment marked PAID with the old plan still
    // active (or vice versa).
    await prisma.$transaction([
      prisma.payment.update({
        where: { id: payment.id },
        data: { status: 'PAID', razorpayPaymentId: razorpay_payment_id },
      }),
      prisma.subscription.upsert({
        where: { companyId: req.user.companyId },
        update: { planType: payment.planType, status: 'ACTIVE', renewalDate },
        create: { companyId: req.user.companyId, planType: payment.planType, status: 'ACTIVE', renewalDate },
      }),
    ]);

    res.json({ message: 'Payment verified and plan upgraded successfully.', planType: payment.planType });
  } catch (err) {
    next(err);
  }
}

// GET /api/user/billing/invoices
async function listInvoices(req, res, next) {
  try {
    const payments = await prisma.payment.findMany({
      where: { companyId: req.user.companyId },
      orderBy: { createdAt: 'desc' },
    });
    res.json({ payments });
  } catch (err) {
    next(err);
  }
}

module.exports = { createBillingOrder, verifyPayment, listInvoices, PLAN_PRICES };
