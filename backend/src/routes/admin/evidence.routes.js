// =====================================================================
// EVIDENCE REVIEW ROUTES (Admin side) — Base path: /api/admin/evidence
// =====================================================================
const express = require('express');
const router = express.Router();
const { reviewEvidence } = require('../../controllers/admin/evidence.controller');
const { requireAdminRole } = require('../../middleware/adminAuth');

// Same reasoning as DPO chat / billing: not every admin role should
// see or act on customer compliance evidence. SALES is excluded.
const evidenceReviewers = requireAdminRole('SUPER_ADMIN', 'DPO', 'SUPPORT');

router.post('/:evidenceId/review', evidenceReviewers, reviewEvidence);

module.exports = router;
