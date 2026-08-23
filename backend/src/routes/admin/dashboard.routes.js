// =====================================================================
// ADMIN DASHBOARD ROUTES — Base path: /api/admin/dashboard
// =====================================================================
const express = require('express');
const router = express.Router();
const { getMetrics } = require('../../controllers/admin/dashboard.controller');

router.get('/metrics', getMetrics); // GET /api/admin/dashboard/metrics

module.exports = router;
