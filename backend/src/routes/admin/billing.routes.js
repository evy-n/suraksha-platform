// =====================================================================
// ADMIN BILLING ROUTES — Base path: /api/admin/billing
// =====================================================================
const express = require('express');
const router = express.Router();
const { listAllPayments, issueRefund, changePlan } = require('../../controllers/admin/billing.controller');
const { requireAdminRole } = require('../../middleware/adminAuth');

// Billing is a high-risk surface — refunds move real money via
// Razorpay, and plan changes directly alter what a paying customer is
// entitled to. Neither should be reachable by every authenticated
// admin role (e.g. SALES/SUPPORT); restrict to SUPER_ADMIN only.
const billingAdminOnly = requireAdminRole('SUPER_ADMIN');

router.get('/payments', billingAdminOnly, listAllPayments);                    // GET  /api/admin/billing/payments
router.post('/:paymentId/refund', billingAdminOnly, issueRefund);               // POST /api/admin/billing/:paymentId/refund
router.post('/:companyId/change-plan', billingAdminOnly, changePlan);           // POST /api/admin/billing/:companyId/change-plan

module.exports = router;
