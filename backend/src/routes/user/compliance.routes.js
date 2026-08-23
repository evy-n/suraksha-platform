// =====================================================================
// COMPLIANCE ROUTES — Base path: /api/user/compliance
// Sab routes yahan userAuth se protected hain (app.js mein mount hote
// waqt middleware lagega — dekho app.js)
// =====================================================================
const express = require('express');
const router = express.Router();
const { getChecklist, updateChecklistItem, getScore } = require('../../controllers/user/compliance.controller');

router.get('/checklist', getChecklist);                    // GET /api/user/compliance/checklist
router.patch('/checklist/:itemId', updateChecklistItem);   // PATCH /api/user/compliance/checklist/:itemId
router.get('/score', getScore);                             // GET /api/user/compliance/score

module.exports = router;
