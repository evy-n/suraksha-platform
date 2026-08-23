// =====================================================================
// AUDIT LOGS ROUTES (Admin side) — Base path: /api/admin/audit-logs
// =====================================================================
const express = require('express');
const router = express.Router();
const { listAuditLogs } = require('../../controllers/admin/auditLog.controller');
const { requireAdminRole } = require('../../middleware/adminAuth');

// Audit logs are themselves a sensitive record — refunds, plan
// changes, staff removals, breach status changes, etc. Only
// SUPER_ADMIN should be able to read the full history; SALES/SUPPORT
// have no legitimate need for it.
router.get('/', requireAdminRole('SUPER_ADMIN'), listAuditLogs); // GET /api/admin/audit-logs

module.exports = router;
