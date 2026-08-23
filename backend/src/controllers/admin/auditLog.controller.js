// =====================================================================
// AUDIT LOGS CONTROLLER (Admin side)
// "Audit Logs" screen — saare sensitive actions (admin login, refunds,
// plan changes, breach status changes) ek jagah dikhte hain.
// =====================================================================
const prisma = require('../../config/db');

// GET /api/admin/audit-logs
async function listAuditLogs(req, res, next) {
  try {
    const logs = await prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' },
      take: 300,
    });
    res.json({ logs });
  } catch (err) {
    next(err);
  }
}

module.exports = { listAuditLogs };
