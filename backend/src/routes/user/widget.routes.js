// =====================================================================
// WIDGET ROUTES — Base path: /api/user/widget
// =====================================================================
const express = require('express');
const router = express.Router();
const { generateWidget, listWidgets, updateWidget, getConsentLogs } = require('../../controllers/user/widget.controller');

router.post('/generate', generateWidget);        // POST /api/user/widget/generate
router.get('/', listWidgets);                      // GET  /api/user/widget
router.patch('/:widgetId', updateWidget);          // PATCH /api/user/widget/:widgetId
router.get('/:widgetId/logs', getConsentLogs);    // GET  /api/user/widget/:widgetId/logs

module.exports = router;
