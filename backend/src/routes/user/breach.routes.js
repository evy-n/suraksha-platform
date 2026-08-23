// =====================================================================
// BREACH REPORT ROUTES — Base path: /api/user/breach
// =====================================================================
const express = require('express');
const router = express.Router();
const { createReport, listReports, getReport, updateReport } = require('../../controllers/user/breach.controller');

router.post('/', createReport);      // POST  /api/user/breach
router.get('/', listReports);        // GET   /api/user/breach
router.get('/:id', getReport);       // GET   /api/user/breach/:id
router.patch('/:id', updateReport);  // PATCH /api/user/breach/:id

module.exports = router;
