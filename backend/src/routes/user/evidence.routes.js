// =====================================================================
// EVIDENCE ROUTES — Base path: /api/user/evidence
// =====================================================================
const express = require('express');
const router = express.Router();
const { createControl, listControls, createEvidence, downloadEvidenceVersion, listFindings } = require('../../controllers/user/evidence.controller');
const { rateLimit } = require('../../middleware/rateLimit');

// Evidence uploads involve real file I/O (decode base64, validate,
// write to disk) — rate-limited the same way the security scanner is,
// so this can't be used to fill disk/exhaust resources.
const uploadLimiter = rateLimit({ windowMs: 10 * 60 * 1000, max: 30, message: 'Too many evidence uploads. Please wait a few minutes.' });

router.post('/controls', createControl);
router.get('/controls', listControls);
router.post('/controls/:controlId/evidence', uploadLimiter, createEvidence);
router.get('/versions/:evidenceVersionId/download', downloadEvidenceVersion);
router.get('/findings', listFindings);

module.exports = router;
