// =====================================================================
// ADMIN COMPANIES ROUTES — Base path: /api/admin/companies
// =====================================================================
const express = require('express');
const router = express.Router();
const { listCompanies, getCompanyDetail } = require('../../controllers/admin/companies.controller');
const { requireAdminRole } = require('../../middleware/adminAuth');

// The list view (name/plan/counts) is reasonable for every admin role
// to see (support triage, sales context). The detail view is not — it
// includes user emails, breach records, and data-rights requests,
// which SALES has no legitimate need to see. Restricted accordingly.
router.get('/', listCompanies);       // GET /api/admin/companies
router.get('/:id', requireAdminRole('SUPER_ADMIN', 'DPO', 'SUPPORT'), getCompanyDetail); // GET /api/admin/companies/:id

module.exports = router;
