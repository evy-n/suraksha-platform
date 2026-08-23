// =====================================================================
// VENDOR QUESTIONNAIRE ROUTES — Base path: /api/user/vendor-questionnaire
// =====================================================================
const express = require('express');
const router = express.Router();
const { generateQuestionnaire, previewAnswers } = require('../../controllers/user/vendorQuestionnaire.controller');

router.get('/preview', previewAnswers);       // GET  /api/user/vendor-questionnaire/preview
router.post('/generate', generateQuestionnaire); // POST /api/user/vendor-questionnaire/generate

module.exports = router;
