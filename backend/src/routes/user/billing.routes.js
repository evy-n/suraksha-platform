// =====================================================================
// BILLING ROUTES — Base path: /api/user/billing
// =====================================================================
const express = require('express');
const router = express.Router();
const { createBillingOrder, verifyPayment, listInvoices } = require('../../controllers/user/billing.controller');

router.post('/create-order', createBillingOrder); // POST /api/user/billing/create-order
router.post('/verify', verifyPayment);             // POST /api/user/billing/verify
router.get('/invoices', listInvoices);             // GET  /api/user/billing/invoices

module.exports = router;
